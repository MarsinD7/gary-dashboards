#!/usr/bin/env python3
"""Make a private, offline Cloud Shell zipapp from the exact current Studio release.

Run locally and save outside the checkout. The package includes salted address
fingerprints, not email addresses, credentials or IAM grants. Never publish it.
"""
import argparse
import getpass
import hashlib
import io
import json
import os
from pathlib import Path
import re
import secrets
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
PUBLISHED = ROOT / "shared/deploy"
PREVIOUS = "a78bbd074af2-studio"
STUDIO_SHA = "209dd869c79eebc7b49290833939a4c66eff557efa15c2e8a42cb5b22c517b95"
BASE_SHA = "d396791f6ee23870a416488754e58bdbd7cc490b31defb3824514ab4d2c593ba"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def require(ok, message):
    if not ok:
        raise ValueError(message)


def once(text, before, after):
    require(text.count(before) == 1, "Review drift in the previous deployment package")
    return text.replace(before, after, 1)


def owner_configuration(addresses):
    normalized = [s.strip().lower() for s in addresses]
    require(len(normalized) == len(set(normalized)) == 2, "Two distinct addresses required")
    require(all(s.isascii() and re.fullmatch(r"[\w.+-]+@[\w.-]+\.[a-z]{2,}", s)
                for s in normalized), "Invalid address")
    salt = secrets.token_hex(16)
    return ":".join(["v1", salt, *[digest((salt + ":" + s).encode()) for s in normalized]])


def auth_only(data):
    """Keep the live router including its existing Notion schema and signature checks."""
    server = data.decode()
    source = (ROOT / "cloud-sync/server.mjs").read_text()
    for anchor, line in [
        ('import {verifyStudioRequest} from "./studio-bridge.mjs";',
         'import { ownerAccess } from "./owner-access.mjs";'),
        ('const ALLOWED_EMAIL = (process.env.ALLOWED_EMAIL || "").trim().toLowerCase();',
         'const ownerPolicy = ownerAccess(ALLOWED_EMAIL, process.env.BACKUP_OWNER_HASHES);'),
        ('        studioSync: process.env.STUDIO_VERIFY_KEY ? 2 : 1,',
         '        ownerAccess: ownerPolicy.configured ? 2 : 1,'),
    ]:
        require(anchor + "\n" + line in source, "Review server integration")
        server = once(server, anchor, anchor + "\n" + line)
    condition = "if (!ownerPolicy.accepts(decoded)) {"
    require(source.count(condition) == 1, "Check the current authentication guard")
    server = once(server, "if (!decoded.email_verified || email !== ALLOWED_EMAIL) {", condition)
    return server.encode()


EXTRACT = '''
def unpack(source):
    with zipfile.ZipFile(sys.argv[0]) as archive:
        raw = archive.read("sha256.json")
        check(hashlib.sha256(raw).hexdigest() == MANIFEST_SHA, "Invalid manifest")
        manifest = json.loads(raw)
        check(set(manifest) == set(FILES), "Unexpected files")
        for name in FILES:
            data = archive.read("cloud-sync/" + name)
            check(hashlib.sha256(data).hexdigest() == manifest[name], "Invalid file: " + name)
            (source / name).write_bytes(data)

'''


def launcher(old, build, config, manifest_sha):
    text = old.decode()
    text = once(text, "BASE = '12ef600-sync'", f"BASE = '{PREVIOUS}'")
    text = once(text, f"BUILD = '{PREVIOUS}'", f"BUILD = '{build}'")
    text = text[:text.index('BASE_SHA = ')] + (
        f"MANIFEST_SHA = '{manifest_sha}'\nBACKUPS = '{config}'\n"
    ) + text[text.index("GCP_FLAGS = "):]
    text = once(text, "FILES = ['Dockerfile'", "FILES = ['owner-access.mjs','Dockerfile'")
    text = once(text, "if data['commit']==BUILD:", """if data['commit']==BUILD:
        check(data.get('ownerAccess')==2, 'Backup policy was not configured. No cutover.')
    if data['commit'] in (BASE,BUILD):""")
    text = once(text, "in probes(build == BUILD)", "in probes(True)")
    text = once(text, "assert.equal(info.studioSync,2);", """assert.equal(info.studioSync,2);
  assert.equal(info.ownerAccess,2);""")
    text = once(text, "'-e','PORT=8080'", """'-e','PORT=8080','-e','ALLOWED_EMAIL=local-test',
                    '-e','BACKUP_OWNER_HASHES=v1:'+'a'*32+':'+'b'*64""")
    # Leave the existing primary login, Studio public key, Notion secrets and IAM alone.
    text = once(text, "'--update-env-vars=BUILD_COMMIT='+BUILD+',STUDIO_VERIFY_KEY='+VERIFY_KEY",
                "'--update-env-vars=BUILD_COMMIT='+BUILD+',BACKUP_OWNER_HASHES='+BACKUPS")
    text = once(text, "This update connects the private Studio site to the Notion journal, reading checkboxes and guitar progress.",
                "Enable two verified Google logins. Keep the primary owner and existing Notion connection.")
    text = text[:text.index("def unpack(")] + EXTRACT + text[text.index("if __name__=="):]
    text = "\n".join(line for line in text.splitlines() if "parser.add_argument('--base-zip'" not in line)
    text = once(text, "unpack(source, args.base_zip)", "unpack(source)")
    compile(text, "__main__.py", "exec")
    return text.encode()


def make_release(addresses):
    config = owner_configuration(addresses)
    raw = (PUBLISHED / "studio/studio-sync.zip").read_bytes()
    baseline = (PUBLISHED / "gary-sync-release.zip").read_bytes()
    require(digest(raw) == STUDIO_SHA and digest(baseline) == BASE_SHA, "Unrecognized release")
    with ZipFile(io.BytesIO(raw)) as patch, ZipFile(io.BytesIO(baseline)) as base:
        old = patch.read("__main__.py")
        files = {}
        for name, sha in json.loads(patch.read("sha256.json")).items():
            path = "cloud-sync/" + name
            data = (patch if path in patch.namelist() else base).read(path)
            require(digest(data) == sha, "Previous manifest failed")
            files[name] = data
    files["server.mjs"] = auth_only(files["server.mjs"])
    files["owner-access.mjs"] = (ROOT / "cloud-sync/owner-access.mjs").read_bytes()
    manifest = json.dumps({k:digest(v) for k,v in files.items()}, sort_keys=True).encode()
    build = digest(manifest + config.encode())[:12] + "-owners"
    app = launcher(old, build, config, digest(manifest))
    result = io.BytesIO()
    entries = {"__main__.py":app, "sha256.json":manifest}
    entries.update({"cloud-sync/"+k:v for k,v in files.items()})
    with ZipFile(result, "w") as archive:
        for name, data in entries.items():
            require(not any(addr.lower().strip().encode() in data.lower() for addr in addresses),
                    "Address present in a package file")
            archive.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED, compresslevel=9)
    return result.getvalue(), build


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    dest = parser.parse_args().output.resolve()
    require(ROOT not in dest.parents and not dest.exists(), "Use a new private file outside the repository")
    emails = [getpass.getpass(f"Backup {i} (hidden): ") for i in (1,2)]
    blob, release = make_release(emails)
    with os.fdopen(os.open(dest, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as output:
        output.write(blob)
    print(release, digest(blob), dest.name)
