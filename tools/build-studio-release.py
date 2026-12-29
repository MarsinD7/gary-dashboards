#!/usr/bin/env python3
"""Build or check the Studio overlay against the last published sync archive.

The existing archive is only read. No gcloud command is run by this builder.
"""
import argparse
from hashlib import sha256
import io
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'shared/deploy/studio'
BASE_ZIP = OUT.parent / 'gary-sync-release.zip'
BASE_SHA = 'd396791f6ee23870a416488754e58bdbd7cc490b31defb3824514ab4d2c593ba'
URL = 'https://marsind7.github.io/gary-dashboards/shared/deploy/'
NAME = 'studio-sync.zip'
ROOMS = ['guitar', 'reading', 'museum', 'hifi', 'running']


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def sha(content):
    return sha256(content).hexdigest()


def replace_once(source, before, after):
    require(source.count(before) == 1, 'Unexpected baseline or source: ' + before[:50])
    return source.replace(before, after, 1)


def merge_server(base):
    # Lift only the integration points. HEAD has a separate flashcard feature
    # and must never be used as the complete production router.
    old = base.decode()
    current = (ROOT / 'cloud-sync/server.mjs').read_text()
    for line, anchor, before in [
        ('import {verifyStudioRequest} from "./studio-bridge.mjs";','import http from "node:http";', True),
        ('import {studioRoutes, studioService} from "./studio.mjs";', 'import http from "node:http";', True),
        ('const studio = studioService(notionRequest, () => admin.firestore());',
         'const server = http.createServer(async (req, res) => {', True),
        ('    res.setHeader("X-Robots-Tag","noindex, nofollow, noarchive");',
         '    const pathname = url.pathname.replace(/\\/+$/, "") || "/";', True),
        ('        studio: studioRoutes,', '        trainingSync: true,', True),
        ('        studioSync: process.env.STUDIO_VERIFY_KEY ? 2 : 1,', '        trainingSync: true,', True),
    ]:
        require(line in current, 'Missing integration line ' + line)
        old = replace_once(old, anchor, line + '\n' + anchor if before else anchor + '\n' + line)
    auth = '    const user = await authenticateRequest(req);'
    addition = current.split('    // BEGIN Studio owner API',1)[1].split('    // END Studio owner API',1)[0]
    require('verifyStudioRequest(' in addition and 'studio.save(' in addition and 'flashcard' not in addition, 'Review Studio HTTP router changes')
    old = replace_once(old, auth, addition + auth)
    # The baseline retries all POSTs. Studio disables retries on record creation.
    fn = 'async function notionRequest('
    orig = fn + old.split(fn, 1)[1].split('\n}', 1)[0] + '\n}'
    updated = orig.replace('body = undefined)', 'body = undefined, attempts = MAX_RETRIES)')
    updated = updated.replace('attempt <= MAX_RETRIES', 'attempt <= attempts').replace('attempt < MAX_RETRIES', 'attempt < attempts')
    require(updated in current, 'Review Notion request retry changes')
    old = replace_once(old, orig, updated)
    require('flashcard' not in old.lower(), 'Unrelated features in release')
    return old.encode()


# Only these reads and empty, unauthenticated PUT probes run against a candidate.
PROBES = '''
def probes(studio):
    for key in ('cosmic', 'music'):
        yield 'GET', '/api/state/' + key
    if studio:
        for room in ROOMS:
            path = '/api/studio/' + room
            yield 'GET', path
            yield 'PUT', path
            if room in ('guitar', 'reading', 'museum'):
                yield 'GET', path + '/file/' + '0'*32 + '/0'

def verify(url, build):
    for attempt in range(10):
        try:
            check(health(url)==build, 'Unexpected build on '+url)
            for method, path in probes(build == BUILD):
                target = url + path
                req = Request(target, method=method, data=b'{}' if method=='PUT' else None,
                              headers={'Content-Type':'application/json'})
                try:
                    with urlopen(req, timeout=12):
                        raise ValueError('Missing access protection: '+path)
                except HTTPError as e:
                    check(e.code==401 and e.geturl()==target, 'Expected direct 401: '+method+' '+path)
            return
        except (RuntimeError, URLError, TimeoutError):
            if attempt==9: raise
            time.sleep(3)

'''

UNPACK = '''
def unpack(source, base_zip):
    if base_zip:
        raw = Path(base_zip).read_bytes()
    else:
        with urlopen(BASE_URL, timeout=30) as response:
            check(response.geturl()==BASE_URL, 'Unexpected archive redirect')
            raw = response.read(2**20)
    check(hashlib.sha256(raw).hexdigest()==BASE_SHA, 'Baseline archive SHA-256 mismatch')
    with zipfile.ZipFile(io.BytesIO(raw)) as base, zipfile.ZipFile(sys.argv[0]) as patch:
        manifest = json.loads(patch.read('sha256.json'))
        check(set(manifest)==set(FILES), 'Unexpected file set')
        for name in FILES:
            archive = patch if name.startswith('studio') or name in ('server.mjs','Dockerfile') else base
            data = archive.read('cloud-sync/'+name)
            check(hashlib.sha256(data).hexdigest()==manifest[name], 'Invalid file: '+name)
            (source/name).write_bytes(data)

'''


def launcher(original, build):
    src = original.decode()
    public_key = (ROOT/'cloud-sync/studio-public.key').read_text().strip()
    require(re.fullmatch(r'[A-Za-z0-9_-]{59}',public_key), 'Invalid public key format')
    src = replace_once(src, "'--update-env-vars=BUILD_COMMIT='+BUILD", "'--update-env-vars=BUILD_COMMIT='+BUILD+',STUDIO_VERIFY_KEY='+VERIFY_KEY")
    constants = (f"BASE = '12ef600-sync'\nBUILD = '{build}'\nROOMS = {ROOMS!r}\n"
                 f"VERIFY_KEY = {public_key!r}\n"
                 f"BASE_SHA = '{BASE_SHA}'\nBASE_URL = '{URL}{BASE_ZIP.name}'")
    src = replace_once(src, "BASE = '0fc7f8d'\nBUILD = '12ef600-sync'", constants)
    src = replace_once(src, 'import argparse', 'import argparse\nimport io\nfrom urllib.request import Request')
    src = replace_once(src, "FILES = ['server.mjs'", "FILES = ['Dockerfile','studio.mjs','studio-originals.mjs','studio-bridge.mjs','server.mjs'")
    src = replace_once(src, "    return data['commit']", """    if data['commit']==BUILD:
        check(data.get('studioSync')==2 and sorted(data.get('studio',[]))==sorted(ROOMS),'Unexpected Studio services')
    return data['commit']""")
    src = src[:src.index('def verify(')] + PROBES + src[src.index('def serving('):]
    src = src[:src.index('def unpack(')] + UNPACK + src[src.index("if __name__=="):]
    src = replace_once(src, '    args=parser.parse_args()', """    parser.add_argument('--base-zip', help='Verified local baseline instead of downloading it')
    args=parser.parse_args()""")
    src = replace_once(src, '        unpack(source)', '        unpack(source, args.base_zip)')
    anchor = 'def deploy(source, explicit=None):'
    src = replace_once(src, anchor, (ROOT/'tools/studio-docker.py').read_text()+'\n\n'+anchor)
    src = replace_once(src, '    name=find_service(explicit)', """    name=find_service(explicit)
    check(name==SERVICE, 'Unexpected Cloud Run service. No changes made.')""")
    src = replace_once(src, "run('deploy',name,'--source='+str(source),", "run('deploy',name,'--image='+image,")
    src = replace_once(src, 'except subprocess.CalledProcessError as err:', '''except subprocess.TimeoutExpired:
                sys.exit('The local container check timed out. Nothing was deployed.')
            except FileNotFoundError as err:
                sys.exit('Missing command or file: '+str(err.filename))
            except subprocess.CalledProcessError as err:''')
    src = replace_once(src, 'Check the Google Cloud CLI message above.', 'Check the Docker or Google Cloud CLI message above.')
    # Only promote the revision we just verified, even when the old service
    # happened to be following latest. Do not accidentally promote a concurrent build.
    src = src.replace("    latest=any(t.get('latestRevision') and t.get('percent')==100 for t in info['traffic'])\n", '')
    src = replace_once(src, "target='--to-latest' if latest else ", 'target=')
    src = replace_once(src, '    candidate=None', """    print('This update connects the private Studio site to the Notion journal, reading checkboxes and guitar progress.')
    print('Build in Cloud Shell, check offline and push to',REPOSITORY)
    print('Artifact Registry storage and Cloud Run charges may apply. No IAM changes.')
    check(sys.stdin.isatty() and input('Type DEPLOY to continue: ').strip()=='DEPLOY',
          'Cancelled. No remote changes.')
    image=upload_image(source)
    again=describe(name)
    check(serving(again)==old and again['latestCreatedRevisionName']==again['latestReadyRevisionName']==old
          and health(PUBLIC)==BASE, 'Service changed during image build. Stopping before deployment.')
    print('[4/4] Staging and checking the verified image before switching traffic',flush=True)
    candidate=None""")
    compile(src, '__main__.py', 'exec')
    return src.encode()


def build_release():
    require(sha(BASE_ZIP.read_bytes())==BASE_SHA, 'Baseline archive changed')
    with ZipFile(BASE_ZIP) as base:
        manifest = json.loads(base.read('sha256.json'))
        files = {k:base.read('cloud-sync/'+k) for k in manifest}
        require(all(sha(files[k])==v for k,v in manifest.items()), 'Baseline file digests failed')
        files['server.mjs'] = merge_server(files['server.mjs'])
        files['Dockerfile'] = (ROOT/'tools/studio.Dockerfile').read_bytes()
        for filename in ['studio.mjs','studio-originals.mjs','studio-bridge.mjs']:
            files[filename] = (ROOT/'cloud-sync'/filename).read_bytes()
        digests = json.dumps({k:sha(v) for k,v in files.items()}, sort_keys=True, indent=2).encode()
        build = sha(digests + (ROOT/'tools/studio-docker.py').read_bytes()
                    + (ROOT/'cloud-sync/studio-public.key').read_bytes())[:12] + '-studio'
        main = launcher(base.read('__main__.py'),build)
    blob = io.BytesIO()
    with ZipFile(blob,'w') as archive:
        for k,data in [('__main__.py',main),('sha256.json',digests),('cloud-sync/Dockerfile',files['Dockerfile']),
                       ('cloud-sync/server.mjs',files['server.mjs']),*[(f'cloud-sync/{k}',v) for k,v in files.items() if k.startswith('studio')]]:
            require(not re.search(rb'([a-z0-9_.+-]+@[a-z0-9.-]+\.[a-z]{2,}|-----BEGIN .*PRIVATE KEY|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})',data,re.I),
                    'Inspect private identifiers in '+k)
            archive.writestr(ZipInfo(k),data,compress_type=ZIP_DEFLATED,compresslevel=9)
    return blob.getvalue(),build,files


def smoke(files,build):
    with tempfile.TemporaryDirectory(dir=OUT,prefix='.check-') as tmp:
        path=Path(tmp)
        for name,data in files.items():
            (path/name).write_bytes(data)
        (path/'node_modules').symlink_to(ROOT/'cloud-sync/node_modules',target_is_directory=True)
        with socket.socket() as sock:
            sock.bind(('127.0.0.1',0))
            port=sock.getsockname()[1]
        # Exercise the release itself using only local loopback and no credentials.
        server=subprocess.Popen(['node','server.mjs'],cwd=path,env={
            'PATH':os.environ['PATH'],'PORT':str(port),'BUILD_COMMIT':build,'STUDIO_VERIFY_KEY':(ROOT/'cloud-sync/studio-public.key').read_text().strip()
        },stdout=subprocess.DEVNULL)
        try:
            namespace={'ROOMS':ROOMS}
            exec(PROBES,namespace)
            prefix=f'http://127.0.0.1:{port}'
            for _ in range(100):
                try:
                    with urlopen(prefix+'/health', timeout=3) as r:
                        payload=json.load(r)
                        require(r.headers.get('X-Robots-Tag','').startswith('noindex'), 'Missing noindex')
                    break
                except URLError:
                    require(server.poll() is None, 'Install cloud-sync dependencies before --check')
                    time.sleep(.1)
            else:
                raise RuntimeError('Service failed to start')
            require(payload.get('commit')==build and sorted(payload['studio'])==sorted(ROOMS)
                    and payload['trainingSync'] and payload['trainingNotionLog'] and payload['studioSync']==2 and
                    'flashcardReview' not in payload, 'Invalid health response')
            probes=list(namespace['probes'](True))
            for method,route in probes:
                try:
                    with urlopen(Request(prefix+route,data=b'{}' if method=='PUT' else None,method=method),timeout=5):
                        raise RuntimeError('Unexpected unauthenticated access')
                except HTTPError as e:
                    require(e.code==401,'Expected 401: '+method+' '+route)
            print('Local health OK, anonymous 401 probes:',len(probes))
        finally:
            server.terminate()
            server.wait(timeout=8)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--check',action='store_true',help='Check committed artifacts and test locally')
    args=parser.parse_args()
    blob,build,files=build_release()
    signature=sha(blob)
    html=(OUT/'page.template').read_text().replace('@BUILD@',build).replace('@SHA@',signature).replace('@FILE@',NAME).replace('@URL@',URL+'studio/'+NAME+'?build='+build)
    artifacts={NAME:blob,'SHA256SUMS':f'{signature}  {NAME}\n'.encode(),'index.html':html.encode()}
    for filename,data in artifacts.items():
        path=OUT/filename
        if args.check:
            require(path.read_bytes()==data, 'Outdated: '+filename)
        else:
            path.write_bytes(data)
    print(build,signature,flush=True)
    if args.check:
        subprocess.run([sys.executable,str(OUT/NAME),'--base-zip',str(BASE_ZIP)],check=True)
        smoke(files,build)
