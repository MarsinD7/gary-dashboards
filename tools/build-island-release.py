#!/usr/bin/env python3
"""Make a minimal overlay for the existing Cloud Run service. Never deploy from this builder."""
import hashlib
import io
import json
from pathlib import Path
import runpy
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
DEPLOY = ROOT/'shared/deploy'
BASE = 'gary-sync-release.zip'
STUDIO = 'studio/studio-sync.zip'
BASE_SHA = 'd396791f6ee23870a416488754e58bdbd7cc490b31defb3824514ab4d2c593ba'
STUDIO_SHA = '209dd869c79eebc7b49290833939a4c66eff557efa15c2e8a42cb5b22c517b95'
OUT = DEPLOY/'island'
NAME = 'island-cloud.zip'
URL = 'https://marsind7.github.io/gary-dashboards/shared/deploy/'
FILES = ['server.mjs', 'Dockerfile', 'owner-access.mjs', 'island-catalog.mjs', 'island-save.mjs', 'expedition-save.mjs']


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def once(src, key, value):
    if src.count(key) != 1:
        raise ValueError('Review integration point: ' + key[:70])
    return src.replace(key, value)


def overlay(router):
    # Only add the game routes, an authentication timestamp and the health flag.
    # Other changes in main (including the independent Notion review migration) stay out.
    src = (ROOT/'cloud-sync/server.mjs').read_text()
    server = router.decode()
    for line, anchor in [
        ('import { manageIsland, joinIsland, playIsland, playExpedition } from "./island-save.mjs";', 'import admin'),
        ('        islandSave: ALLOWED_EMAIL ? 1 : 0,', '        trainingSync: true,'),
    ]:
        if line not in src:
            raise ValueError('Review game API integration')
        server = once(server, anchor, line + '\n' + anchor)
    auth = '  return { uid: decoded.uid, email, authTime: decoded.auth_time, provider: decoded.firebase?.sign_in_provider };'
    if auth not in src:
        raise ValueError('Review owner verification')
    server = once(server, '  return { uid: decoded.uid, email };', auth)
    owner = '    const user = await authenticateRequest(req);'
    section = src[src.index('    // A family device'):src.index(owner)]
    if 'await manageIsland(' not in section or 'await authenticateRequest(req)' not in section:
        raise ValueError('Missing parent authorization')
    return once(server, owner, section+owner).encode()


def build():
    for name, expected in [(BASE, BASE_SHA), (STUDIO, STUDIO_SHA)]:
        if sha((DEPLOY/name).read_bytes()) != expected:
            raise ValueError('Unexpected release base: '+name)
    with ZipFile(DEPLOY/BASE) as base, ZipFile(DEPLOY/STUDIO) as studio:
        manifest = json.loads(studio.read('sha256.json'))
        sources = {}
        for name, expected in manifest.items():
            path = 'cloud-sync/'+name
            data = (studio if path in studio.namelist() else base).read(path)
            if sha(data) != expected:
                raise ValueError('Invalid release file: '+path)
            sources[name] = data
    # Preserve the optional login policy without generating or publishing any owner data.
    auth_only = runpy.run_path(str(ROOT/'tools/build-owner-release.py'))['auth_only']
    sources['server.mjs'] = overlay(auth_only(sources['server.mjs']))
    for key in ['owner-access.mjs', 'island-catalog.mjs', 'island-save.mjs', 'expedition-save.mjs']:
        sources[key] = (ROOT/'cloud-sync'/key).read_bytes()
    sources['Dockerfile'] = once(sources['Dockerfile'].decode(), 'RUN npm ci',
        'RUN --mount=type=secret,id=ca_bundle if [ -f /run/secrets/ca_bundle ]; then '
        'export NODE_EXTRA_CA_CERTS=/run/secrets/ca_bundle; fi; npm ci').encode()
    checks = json.dumps({name:sha(v) for name,v in sources.items()}, sort_keys=True).encode()
    label = sha(checks)[:12]+'-island'
    launcher = (ROOT/'tools/island-deploy.py').read_text().replace('@BUILD@',label)
    compile(launcher,'__main__.py','exec')
    contents = {'__main__.py':launcher.encode(), 'sha256.json':checks,
                **{'cloud-sync/'+k:sources[k] for k in FILES}}
    buf = io.BytesIO()
    with ZipFile(buf, 'w') as archive:
        for name, data in contents.items():
            archive.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED, compresslevel=9)
    return buf.getvalue(), label


if __name__ == '__main__':
    raw, label = build()
    digest = sha(raw)
    OUT.mkdir(exist_ok=True)
    (OUT/NAME).write_bytes(raw)
    (OUT/'SHA256SUMS').write_text(digest+'  '+NAME+'\n')
    page = (ROOT/'tools/island-setup.html').read_text()
    (OUT/'index.html').write_text(page.replace('@BUILD@',label).replace('@SHA@',digest).replace('@URL@',URL+'island/'+NAME))
    print(label, digest, len(raw))
