"""Exercise the private release without accessing accounts, Docker or Google Cloud."""
import importlib.util
import io
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

import test_studio_release as studio

spec = importlib.util.spec_from_file_location("build_owner", Path(__file__).with_name("build-owner-release.py"))
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)
EMAILS = ["first@example.test", "second@example.test"]


class OwnerReleaseTests(studio.StudioDeployTests):
    @classmethod
    def setUpClass(cls):
        cls.folder_for_zip = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.folder_for_zip.cleanup)
        cls.package = Path(cls.folder_for_zip.name) / "private.zip"
        blob, cls.build = builder.make_release(EMAILS)
        cls.package.write_bytes(blob)

    def setUp(self):
        with patch.object(studio, "BUNDLE", self.package):
            super().setUp()

    def test_pinned_image_and_staging_order(self):
        self.deploy()
        stage, probe, cutover, recheck = self.steps
        self.assertIn('--image=' + self.image, stage)
        self.assertIn('--no-traffic', stage)
        self.assertEqual(stage[-1], '--update-env-vars=BUILD_COMMIT=' + self.build +
                         ',BACKUP_OWNER_HASHES=' + self.ns['BACKUPS'])
        self.assertEqual(probe, ('check', 'https://test.run.app', self.build))
        self.assertIn('--to-revisions=new=100', cutover)
        self.assertEqual(recheck, ('check', self.ns['PUBLIC'], self.build))

    def test_self_contained_and_no_raw_addresses(self):
        with ZipFile(self.package) as z:
            for k in z.namelist():
                for email in EMAILS:
                    self.assertNotIn(email.encode(), z.read(k))
        with tempfile.TemporaryDirectory() as tmp, patch.object(sys, "argv", [str(self.package)]):
            self.ns['unpack'](Path(tmp))
            self.assertEqual({f.name for f in Path(tmp).iterdir()}, set(self.ns["FILES"]))
            with ZipFile(studio.BUNDLE) as old:
                for filename in ('studio.mjs','studio-bridge.mjs','studio-originals.mjs','Dockerfile'):
                    self.assertEqual((Path(tmp)/filename).read_bytes(),old.read('cloud-sync/'+filename))

    def test_refuses_blank_or_duplicate_addresses(self):
        for addresses in [EMAILS[:1], [EMAILS[0], EMAILS[0].upper()], ['',EMAILS[1]], ['*', EMAILS[1]]]:
            with self.assertRaises(ValueError):
                builder.owner_configuration(addresses)

    def test_rejects_unexpected_production_version(self):
        self.ns["health"].return_value = "another-build"
        with self.assertRaisesRegex(RuntimeError, "Production changed"):
            self.deploy()
        self.ns["upload_image"].assert_not_called()
        self.assertFalse(self.steps)

    def test_health_requires_new_policy_and_studio_when_staged(self):
        scope = {"__name__":"unmocked"}
        with ZipFile(self.package) as z:
            exec(z.read("__main__.py"), scope)
        data = dict(service=scope["SERVICE"], commit=self.build, ok=True, trainingSync=True,
                    trainingNotionLog=True, dashboards=["books","cosmic","music","series","steam","business-english"],
                    studioSync=2, studio=scope["ROOMS"])
        import json
        def check():
            stream = io.BytesIO(json.dumps(data).encode())
            stream.geturl = lambda: scope["PUBLIC"] + "/health"
            scope["urlopen"] = lambda *a,**kw: stream
            return scope["health"](scope["PUBLIC"])
        with self.assertRaisesRegex(RuntimeError, "Backup policy"):
            check()
        data["ownerAccess"] = 2
        self.assertEqual(check(),self.build)
        data['studioSync'] = 1
        with self.assertRaisesRegex(RuntimeError, "Studio"):
            check()


if __name__ == "__main__":
    unittest.main()
