"""One-shot Cloud Run deployment of the isolated, tested Gary sync release."""
import argparse
import io
import os
import re
from urllib.request import Request
import hashlib
import json
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError, URLError
from urllib.request import urlopen
from urllib.parse import urlsplit
import zipfile

REGION = 'us-east1'
PROJECT = 'bright-insight-0skhn'
PUBLIC = 'https://garykoo-sync.cloud.run'
BASE = 'a78bbd074af2-studio'
BUILD = '@BUILD@'
ROOMS = ['guitar', 'reading', 'museum', 'hifi', 'running']
VERIFY_KEY = 'MCowBQYDK2VwAyEAomf2g1-6sFz0mL_hf7-zhNxnQ9RDTYOvG2aj44firCk'
GCP_FLAGS = ['--region='+REGION, '--project='+PROJECT, '--platform=managed', '--quiet']
ARCHIVES = {
    'gary-sync-release.zip':'d396791f6ee23870a416488754e58bdbd7cc490b31defb3824514ab4d2c593ba',
    'studio/studio-sync.zip':'209dd869c79eebc7b49290833939a4c66eff557efa15c2e8a42cb5b22c517b95',
}
DEPLOY_URL = 'https://marsind7.github.io/gary-dashboards/shared/deploy/'

def check(ok, message):
    if not ok:
        raise RuntimeError(message)

def run(*args, read=False):
    result = subprocess.run(['gcloud','run',*args,*GCP_FLAGS],check=True,text=True,
                            stdout=subprocess.PIPE if read else None)
    if read:
        return json.loads(result.stdout)

def describe(name):
    return run('services','describe',name,'--format=json(status,metadata.name)',read=True)['status']

def health(url):
    parts=urlsplit(url)
    check(parts.scheme=='https' and (url==PUBLIC or parts.netloc.endswith(('.run.app','.cloud.run'))),
          'Unexpected service URL, stopping.')
    with urlopen(url+'/health',timeout=12) as response:
        check(response.geturl()==url+'/health','Unexpected redirect')
        data=json.load(response)
    check(data.get('service')=='gary-dashboards-sync' and data.get('ok') is True
          and data.get('trainingSync') is True and data.get('trainingNotionLog') is True
          and {'books','cosmic','music','series','steam','business-english'}.issubset(data['dashboards']),
          'Unexpected service or incomplete health response')
    if data['commit']==BUILD:
        check(data.get('islandSave')==1, 'Cloud save API not active')
        check(data.get('ownerAccess') in (1,2), 'Owner policy missing')
        check(data.get('studioSync')==2 and sorted(data.get('studio',[]))==sorted(ROOMS),'Unexpected Studio services')
    return data['commit']


def probes(studio):
    for key in ('cosmic', 'music'):
        yield 'GET', '/api/state/' + key
    if studio:
        for route in ('island/parent','island/play','island/join'):
            yield 'POST','/api/'+route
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
                req = Request(target, method=method, data=b'{}' if method in ('PUT','POST') else None,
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

def serving(info):
    active=[x for x in info.get('traffic',[]) if x.get('percent',0)>0]
    check(len(active)==1 and active[0]['percent']==100,'Split traffic detected. No automatic change.')
    return active[0]['revisionName']

# Isolated build and staged release for the existing sync service.
# All files in the isolated build directory have already been checksum-verified.
SERVICE = 'gary-dashboards-sync'
REGISTRY = REGION + '-docker.pkg.dev'
REPOSITORY = REGISTRY + '/' + PROJECT + '/cloud-run-source-deploy/' + SERVICE

IMAGE_CHECK = r"""
import admin from "firebase-admin";
import {createPublicKey} from "node:crypto";
import assert from "node:assert/strict";
await import('./server.mjs');
try {
  assert.equal(typeof admin.firestore().runTransaction,'function');
  const key=createPublicKey({key:Buffer.from(process.env.STUDIO_VERIFY_KEY,'base64url'),type:'spki',format:'der'});
  assert.equal(key.asymmetricKeyType,'ed25519');
  const base='http://127.0.0.1:'+process.env.PORT;
  const health=await fetch(base+'/health');
  assert.equal(health.status,200);
  assert.ok(health.headers.get('x-robots-tag')?.startsWith('noindex'));
  const info=await health.json();
  assert.equal(info.commit,process.env.BUILD_COMMIT);
  assert.equal(info.service,'gary-dashboards-sync');
  assert.equal(info.studioSync,2);
  assert.equal(info.islandSave,1);
  assert.equal(info.ownerAccess,1);
  const preflight=await fetch(base+'/api/island/play',{method:'OPTIONS',headers:{Origin:'https://marsind7.github.io'}});
  assert.equal(preflight.headers.get('access-control-allow-origin'),'https://marsind7.github.io');
  assert.deepEqual(info.studio.sort(),JSON.parse(process.env.EXPECTED_ROOMS).sort());
  const records=JSON.parse(process.env.EXPECTED_PROBES);
  for(const [method,path] of records){
    const res=await fetch(base+path,{method,redirect:'error',body:method!=='GET'?'{}':undefined});
    assert.equal(res.status,401,method+' '+path);
  }
  console.log('Image verified locally:',process.version,info.studio.length,'rooms,',records.length,'anonymous checks');
  process.exit(0);
} catch(err) {
  console.error(err.message);
  process.exit(1);
}
"""


def build_and_test(source, image):
    check(shutil.which('docker'), 'Docker is not installed. Open Google Cloud Shell and try again.')
    subprocess.run(['docker','version','--format','Docker server {{.Server.Version}}'], check=True)
    print('[1/4] Building in Cloud Shell with Docker (no remote Cloud Build)',flush=True)
    env={**os.environ,'BUILDX_NO_DEFAULT_ATTESTATIONS':'1'}
    subprocess.run(['docker','build','--platform=linux/amd64','--progress=plain',
                    '--tag',image,*(['--secret=id=ca_bundle,src='+os.environ['NODE_EXTRA_CA_CERTS']] if os.environ.get('NODE_EXTRA_CA_CERTS') and Path(os.environ['NODE_EXTRA_CA_CERTS']).is_file() else []),str(source)],env=env,check=True)
    print('[2/4] Checking the container without cloud credentials or external networking',flush=True)
    subprocess.run(['docker','run','--rm','--network=none','--platform=linux/amd64','-i',
                    '-e','PORT=8080','-e','ALLOWED_EMAIL=test@example.invalid','-e','BUILD_COMMIT='+BUILD,'-e','STUDIO_VERIFY_KEY='+VERIFY_KEY,
                    '-e','EXPECTED_ROOMS='+json.dumps(ROOMS),'-e','EXPECTED_PROBES='+json.dumps(list(probes(True))),
                    image,'node','--input-type=module','-'],input=IMAGE_CHECK,text=True,timeout=75,check=True)


def upload_image(source):
    check(shutil.which('docker-credential-gcloud'), 'The Google Docker credential helper is missing. Use Google Cloud Shell.')
    image=REPOSITORY+':island-'+BUILD.split('-')[0]+'-'+secrets.token_hex(4)
    build_and_test(source,image)
    print('[3/4] Pushing only the checked image to '+REPOSITORY,flush=True)
    # A temporary credential-helper mapping. No login token is read or stored by this script.
    with tempfile.TemporaryDirectory(prefix='island-registry-') as folder:
        (Path(folder)/'config.json').write_text(json.dumps({'credHelpers':{REGISTRY:'gcloud'}}))
        cmd=['docker','--config',folder,'push',image]
        with subprocess.Popen(cmd,text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT) as child:
            digest=None
            for line in child.stdout:
                print(line,end='',flush=True)
                hit=re.search(r'\bdigest:\s*(sha256:[0-9a-f]{64})\b',line)
                if hit:digest=hit.group(1)
            if child.wait()!=0:
                raise RuntimeError('Artifact Registry upload failed. Check write access to the existing cloud-run-source-deploy repository. Traffic unchanged.')
    check(digest,'No immutable image digest returned. No deployment attempted.')
    return REPOSITORY+'@'+digest


def deploy(source):
    check(shutil.which('gcloud'), 'Run in a terminal with the Google Cloud CLI available.')
    name=SERVICE
    info=describe(name)
    current=health(PUBLIC)
    check(health(info['url'])==current,'Cloud Run and public endpoint versions differ.')
    if current==BUILD:
        verify(PUBLIC,BUILD)
        print('Already deployed and verified:',BUILD)
        return
    check(current==BASE,'Production changed since packaging. Review the newer release first.')
    # Check the owner and Studio flags in the staged health response without reading secrets.
    old=serving(info)
    check(info['latestReadyRevisionName']==info['latestCreatedRevisionName']==old,
          'An unpromoted revision already exists. Check it before deploying.')
    tag='check-'+secrets.token_hex(4)
    print('Service:',name,'Project:',PROJECT,'Region:',REGION,'Current revision:',old,flush=True)
    print('Rollback command: gcloud run services update-traffic',name,'--to-revisions='+old+'=100',*GCP_FLAGS,flush=True)
    print('本次更新启用积木岛云存档和家庭授权，保留原有看板与家长配置。')
    print('Build in Cloud Shell, check offline and push to',REPOSITORY)
    print('Artifact Registry storage and Cloud Run charges may apply. No IAM changes.')
    check(sys.stdin.isatty() and input('Type DEPLOY to continue: ').strip()=='DEPLOY',
          'Cancelled. No remote changes.')
    image=upload_image(source)
    again=describe(name)
    check(serving(again)==old and again['latestCreatedRevisionName']==again['latestReadyRevisionName']==old
          and health(PUBLIC)==BASE, 'Service changed during image build. Stopping before deployment.')
    print('[4/4] Staging and checking the verified image before switching traffic',flush=True)
    candidate=None
    try:
        run('deploy',name,'--image='+image,'--no-traffic','--tag='+tag,
            '--update-env-vars=BUILD_COMMIT='+BUILD)
        staged=describe(name)
        traffic=next(t for t in staged['traffic'] if t.get('tag')==tag)
        candidate=traffic['revisionName']
        check(candidate!=old and serving(staged)==old and staged['latestReadyRevisionName']==candidate,
              'Unexpected staged revision or traffic')
        verify(traffic['url'],BUILD)
        fresh=describe(name)
        check(serving(fresh)==old and fresh['latestCreatedRevisionName']==candidate and
              fresh['latestReadyRevisionName']==candidate and health(PUBLIC)==BASE,
              'Concurrent deployment or traffic change detected')
        target='--to-revisions='+candidate+'=100'
        run('services','update-traffic',name,target,'--remove-tags='+tag)
        check(serving(describe(name))==candidate,'Cutover not confirmed')
        verify(PUBLIC,BUILD)
        print('Verified production health and authentication:',BUILD,candidate,flush=True)
    except (Exception,KeyboardInterrupt):
        # Never replace traffic from a concurrent operator or a different release.
        status=describe(name)
        if candidate and serving(status)==candidate:
            run('services','update-traffic',name,'--to-revisions='+old+'=100')
            verify(PUBLIC,BASE)
            print('Rolled back to',old,flush=True)
        if any(t.get('tag')==tag for t in status['traffic']):
            run('services','update-traffic',name,'--remove-tags='+tag)
        raise


def unpack(source, local=None):
    data = {}
    for path, expected in ARCHIVES.items():
        if local:
            raw = (local/path).read_bytes()
        else:
            with urlopen(DEPLOY_URL+path, timeout=30) as result:
                check(result.geturl()==DEPLOY_URL+path, 'Unexpected URL')
                raw = result.read(2**20)
        check(hashlib.sha256(raw).hexdigest()==expected, 'Release base mismatch')
        with zipfile.ZipFile(io.BytesIO(raw)) as base:
            for filename in base.namelist():
                if filename.startswith('cloud-sync/'):
                    data[filename] = base.read(filename)
    with zipfile.ZipFile(sys.argv[0]) as archive:
        manifest = json.loads(archive.read('sha256.json'))
        for name, digest in manifest.items():
            check(re.fullmatch(r'[a-zA-Z0-9_.-]+',name) and name not in ('.','..'), 'Invalid filename')
            path = 'cloud-sync/'+name
            content = archive.read(path) if path in archive.namelist() else data[path]
            check(hashlib.sha256(content).hexdigest()==digest, 'Invalid file: '+name)
            (source/name).write_bytes(content)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Gary sync '+BUILD+' for existing us-east1 service')
    parser.add_argument('--deploy',action='store_true',help='Stage, check and promote the release')
    parser.add_argument('--test',action='store_true',help='Only build and test locally with Docker')
    parser.add_argument('--bases',type=Path,help='Local folder with both verified base archives')
    args=parser.parse_args()
    with tempfile.TemporaryDirectory(prefix='gary-release-') as tmp:
        source=Path(tmp)
        unpack(source,args.bases)
        print('Verified package:',BUILD,'/ baseline:',BASE,flush=True)
        if args.test:
            build_and_test(source,'island-test:'+BUILD)
        elif not args.deploy:
            print('No remote changes. Use --deploy in Google Cloud Shell.')
        else:
            try:
                deploy(source)
            except subprocess.TimeoutExpired:
                sys.exit('The local container check timed out. No deployment.')
            except FileNotFoundError as err:
                sys.exit('Missing command or file: '+str(err.filename))
            except subprocess.CalledProcessError as err:
                sys.exit('Deployment stopped. Check Docker or Cloud CLI. Exit code: '+str(err.returncode))
            except (RuntimeError,URLError,TimeoutError,ValueError,KeyError,StopIteration) as err:
                sys.exit('Deployment stopped. Verify the active revision and service health. '+str(err))
