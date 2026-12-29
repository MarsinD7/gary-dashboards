# Embedded into the Studio release zip by build-studio-release.py.
# All files in the isolated build directory have already been checksum-verified.
import os
import re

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
  assert.deepEqual(info.studio.sort(),JSON.parse(process.env.EXPECTED_ROOMS).sort());
  const records=JSON.parse(process.env.EXPECTED_PROBES);
  for(const [method,path] of records){
    const res=await fetch(base+path,{method,redirect:'error',body:method==='PUT'?'{}':undefined});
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
                    '--tag',image,str(source)],env=env,check=True)
    print('[2/4] Checking the container without cloud credentials or external networking',flush=True)
    subprocess.run(['docker','run','--rm','--network=none','--platform=linux/amd64','-i',
                    '-e','PORT=8080','-e','BUILD_COMMIT='+BUILD,'-e','STUDIO_VERIFY_KEY='+VERIFY_KEY,
                    '-e','EXPECTED_ROOMS='+json.dumps(ROOMS),'-e','EXPECTED_PROBES='+json.dumps(list(probes(True))),
                    image,'node','--input-type=module','-'],input=IMAGE_CHECK,text=True,timeout=75,check=True)


def upload_image(source):
    check(shutil.which('docker-credential-gcloud'), 'The Google Docker credential helper is missing. Use Google Cloud Shell.')
    image=REPOSITORY+':studio-'+BUILD.split('-')[0]+'-'+secrets.token_hex(4)
    build_and_test(source,image)
    print('[3/4] Pushing only the checked image to '+REPOSITORY,flush=True)
    # A temporary credential-helper mapping. No login token is read or stored by this script.
    with tempfile.TemporaryDirectory(prefix='studio-registry-') as folder:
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
