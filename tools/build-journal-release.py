#!/usr/bin/env python3
"""Build a private ZIP for local reading and optional owner-run deployment.

The output contains personal data. Always save it outside this public checkout.
The Cloud Shell runner generates a new encryption key outside the Docker build
context. The web app never receives that key, a storage URL, or a signed link.
"""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import re
import struct
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED, ZIP_STORED

ROOT = Path(__file__).resolve().parents[1]
BASE = "875b63584add-owners"
BASE_SHA = "e432bf9add2f4fb0dc0833791b3766a6011211340e52d1d4c1996099995cbd9c"


def check(ok, message):
    if not ok:
        raise ValueError(message)


def digest(blob):
    return hashlib.sha256(blob).hexdigest()


def once(text, old, new):
    check(text.count(old) == 1, "Unexpected deployment baseline")
    return text.replace(old, new, 1)


def collection(folder):
    data = json.loads((folder / "data.json").read_bytes())
    check(all(isinstance(data[k], list) and data[k] for k in ("artworks", "stories", "ideas")), "Invalid journal")
    blobs = []
    for art in data["artworks"]:
        for key in ("src", "thumb"):
            path = (folder / art.pop(key)).resolve()
            check(path.parent == (folder / "img").resolve() and path.suffix == ".webp", "Unexpected asset")
            image = path.read_bytes()
            check(image[:4] == b"RIFF" and image[8:12] == b"WEBP" and 12 < len(image) <= 12e6, "Invalid artwork")
            blobs.append(image)
    meta = json.dumps(dict(format="journal-1",data=data,sizes=list(map(len,blobs))),
                      ensure_ascii=False,separators=(",",":")).encode()
    check(len(meta) <= 2e6 and len(blobs) <= 10000, "Oversized collection")
    return struct.pack("<I", len(meta)) + meta + b"".join(blobs)


def server(raw):
    text = raw.decode()
    current = (ROOT / "cloud-sync/server.mjs").read_text()
    for line in ['import { loadJournal } from "./journal.mjs";',
                 'const journal = await loadJournal();', '        journal: Boolean(journal),']:
        before = current.split(line + "\n")[0].splitlines()[-1]
        text = once(text, before + "\n", before + "\n" + line + "\n")
    anchor = "    const user = await authenticateRequest(req);\n"
    block = current.split(anchor)[1].split("    // END authenticated family archive")[0]
    check(block.startswith("    // BEGIN authenticated family archive") and "flashcard" not in block, "Check route placement")
    text = once(text, anchor, anchor + block + "    // END authenticated family archive\n")
    return text.encode()


SEAL = r"""
def read_archive():
    with zipfile.ZipFile(sys.argv[0]) as z:
        raw = z.read('journal.bin')
    check(hashlib.sha256(raw).hexdigest() == JOURNAL_SHA, 'Private archive checksum mismatch')
    return raw

def seal(source):
    # Node crypto uses a new 256-bit key and IV on every build. Only ciphertext
    # enters Docker and Artifact Registry. No key in an argument or log.
    check(shutil.which('node'), 'Open Google Cloud Shell with Node.js installed.')
    code = '''
    const {randomBytes, createCipheriv}=require('node:crypto');
    const fs=require('node:fs');
    const key=randomBytes(32), iv=randomBytes(12);
    const enc=createCipheriv('aes-256-gcm',key,iv);
    const encrypted=Buffer.concat([enc.update(fs.readFileSync(0)),enc.final()]);
    fs.writeFileSync('journal.enc',Buffer.concat([iv,enc.getAuthTag(),encrypted]),{mode:0o600,flag:'wx'});
    process.stdout.write(key.toString('hex'));
    '''
    key = subprocess.run(['node','-e',code],cwd=source,input=read_archive(),stdout=subprocess.PIPE,
                         timeout=60,check=True).stdout.decode()
    check(re.fullmatch('[0-9a-f]{64}',key), 'Failed to prepare archive')
    with (source.parent/'offline.env').open('x') as output:
        output.write('JOURNAL_CONTENT_KEY='+key+'\n')
    with (source.parent/'deploy.json').open('x') as output:
        json.dump({'--update-env-vars':{'BUILD_COMMIT':BUILD,'JOURNAL_CONTENT_KEY':key}},output)
"""


def launcher(old, build, manifest, payload):
    src = old.decode()
    src = once(src, "BASE = 'a78bbd074af2-studio'", f"BASE = '{BASE}'")
    src = once(src, f"BUILD = '{BASE}'", f"BUILD = '{build}'")
    src = src[:src.index("MANIFEST_SHA = ")] + (
        f"MANIFEST_SHA = '{digest(manifest)}'\nJOURNAL_SHA = '{digest(payload)}'\n"
    ) + src[src.index("GCP_FLAGS = "):]
    src = once(src, "FILES = ['owner-access.mjs'", "FILES = ['journal.mjs','owner-access.mjs'")
    src = once(src, "if data['commit']==BUILD:",
               """if data['commit']==BUILD:
        check(data.get('journal') is True, 'Private archive not loaded. Stopping before cutover.')""")
    src = once(src, "def probes(studio):", """def probes(studio):
    yield 'GET', '/api/maoku/journal'
    yield 'GET', '/api/maoku/art/0'""")
    src = once(src, "assert.equal(info.ownerAccess,2);", "assert.equal(info.ownerAccess,2);\n  assert.equal(info.journal,true);")
    src = once(src, "'-e','PORT=8080'", "'--env-file',str(source.parent/'offline.env'),'-e','PORT=8080'")
    src = once(src, "Enable two verified Google logins. Keep the primary owner and existing Notion connection.",
               "Deploy the private family journal and PDF block reader. Preserve all current logins and Notion settings.")
    src = once(src, "    image=upload_image(source)", "    seal(source)\n    image=upload_image(source)")
    src = once(src, "'--update-env-vars=BUILD_COMMIT='+BUILD+',BACKUP_OWNER_HASHES='+BACKUPS",
               "'--flags-file='+str(source.parent/'deploy.json')")
    src = once(src, "def unpack(source):", SEAL + "\ndef unpack(source):")
    src = once(src, "        source=Path(tmp)\n        unpack(source)", """        os.umask(0o077)
        source=Path(tmp)/'context'
        source.mkdir()
        unpack(source)
        read_archive()""")
    check('BACKUPS' not in src and 'BACKUP_OWNER_HASHES=v1:' in src, "Unexpected backup policy")
    compile(src,"__main__.py","exec")
    return src.encode()


def build(previous, folder):
    raw = previous.read_bytes()
    check(digest(raw) == BASE_SHA, "Expected the approved owner release")
    with ZipFile(io.BytesIO(raw)) as old:
        hashes = json.loads(old.read("sha256.json"))
        files = {name:old.read("cloud-sync/"+name) for name in hashes}
        check(all(digest(files[k])==v for k,v in hashes.items()), "Invalid base release")
        original = old.read("__main__.py")
    files['server.mjs'] = server(files['server.mjs'])
    files['journal.mjs'] = (ROOT / "cloud-sync/journal.mjs").read_bytes()
    files['studio.mjs'] = (ROOT / "cloud-sync/studio.mjs").read_bytes()
    files['Dockerfile'] = once(files['Dockerfile'].decode(), 'catalog-index.json *.mjs',
                               'catalog-index.json journal.enc *.mjs').encode()
    payload = collection(folder)
    manifest = json.dumps({name:digest(blob) for name,blob in files.items()},sort_keys=True).encode()
    version = digest(manifest + payload)[:12] + "-journal"
    main = launcher(original,version,manifest,payload)
    result=io.BytesIO()
    with ZipFile(result,"w") as z:
        # First record has a fixed 41-byte local header for the in-browser reader.
        z.writestr(ZipInfo("journal.bin"),payload,compress_type=ZIP_STORED)
        for path, data in [("__main__.py",main),("sha256.json",manifest),
                           *(("cloud-sync/"+name,blob) for name,blob in files.items())]:
            z.writestr(ZipInfo(path),data,compress_type=ZIP_DEFLATED,compresslevel=9)
    check(result.tell() < 128*1024*1024 and result.getvalue()[41:41+len(payload)]==payload, "Unexpected file layout")
    return result.getvalue(), version


if __name__=="__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("previous",type=Path)
    parser.add_argument("folder",type=Path)
    parser.add_argument("output",type=Path)
    args=parser.parse_args()
    dest=args.output.resolve()
    check(ROOT not in dest.parents and ROOT not in args.folder.resolve().parents, "Keep private data outside Git")
    content,version=build(args.previous,args.folder)
    with os.fdopen(os.open(dest,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),"wb") as f:
        f.write(content)
    print(version, digest(content),dest.name)
