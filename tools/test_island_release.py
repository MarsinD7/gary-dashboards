"""Offline checks of the published launcher. No Docker or Google Cloud session required."""
import contextlib
import io
import json
from pathlib import Path
import unittest
from unittest.mock import Mock, patch
import zipfile

ROOT = Path(__file__).resolve().parents[1]
BUNDLE = ROOT / 'shared/deploy/island/island-cloud.zip'
DIGEST = 'sha256:' + 'a' * 64


class IslandDeployTests(unittest.TestCase):
    def setUp(self):
        ns = self.ns = {'__name__': 'island_launcher'}
        with zipfile.ZipFile(BUNDLE) as z:
            exec(z.read('__main__.py'), ns)
        self.steps = []
        self.old = {'url': 'https://live.run.app', 'traffic': [{'percent': 100, 'revisionName': 'old'}],
                    'latestReadyRevisionName': 'old', 'latestCreatedRevisionName': 'old'}
        self.staged = {**self.old, 'latestReadyRevisionName': 'new', 'latestCreatedRevisionName': 'new',
                       'traffic': [*self.old['traffic'], {'revisionName': 'new', 'tag': 'check-12345678',
                                                        'url': 'https://test.run.app'}]}
        self.live = {**self.staged, 'traffic': [{'revisionName': 'new', 'percent': 100}]}
        self.image = ns['REPOSITORY'] + '@' + DIGEST
        ns['health'] = Mock(return_value=ns['BASE'])
        ns['verify'] = lambda url, build: self.steps.append(('check', url, build))
        ns['run'] = lambda *args: self.steps.append(args)
        ns['describe'] = Mock(side_effect=[self.old, self.old, self.staged, self.staged, self.live, self.live])
        ns['build_and_test'] = Mock()
        self.push = ns['upload_image']
        ns['upload_image'] = Mock(return_value=self.image)
        stack = contextlib.ExitStack()
        self.addCleanup(stack.close)
        stack.enter_context(contextlib.redirect_stdout(io.StringIO()))
        stack.enter_context(patch('shutil.which', return_value='present'))
        stack.enter_context(patch('sys.stdin.isatty', return_value=True))
        stack.enter_context(patch('secrets.token_hex', return_value='12345678'))
        self.answer = stack.enter_context(patch('builtins.input', return_value='DEPLOY'))

    def deploy(self):
        self.ns['deploy'](Path('.'))

    def test_release_contains_current_game_and_owner_guards(self):
        with zipfile.ZipFile(BUNDLE) as z:
            for name in ['island-catalog.mjs', 'island-save.mjs', 'owner-access.mjs']:
                path = 'cloud-sync/' + name
                self.assertEqual(z.read(path), (ROOT / path).read_bytes())
            router = z.read('cloud-sync/server.mjs').decode()
            self.assertIn('if (!ownerPolicy.accepts(decoded))', router)
            self.assertIn('pathname==="/api/island/parent" ? await authenticateRequest(req)', router)
            self.assertNotIn('BACKUP_OWNER_HASHES=', z.read('__main__.py').decode())

    def test_pinned_image_and_staging_order(self):
        self.deploy()
        stage, probe, cutover, recheck = self.steps
        self.assertIn('--image=' + self.image, stage)
        self.assertIn('--no-traffic', stage)
        self.assertFalse(any(a.startswith('--source') for a in stage))
        self.assertEqual(stage[-1], '--update-env-vars=BUILD_COMMIT=' + self.ns['BUILD'])
        self.assertEqual(probe, ('check', 'https://test.run.app', self.ns['BUILD']))
        self.assertIn('--to-revisions=new=100', cutover)
        self.assertEqual(recheck, ('check', self.ns['PUBLIC'], self.ns['BUILD']))

    def test_upload_uses_ephemeral_registry_helper_and_reads_digest(self):
        def docker(cmd, **kwargs):
            self.assertEqual(cmd[:2], ['docker', '--config'])
            self.assertEqual(cmd[3], 'push')
            self.assertTrue(cmd[4].startswith(self.ns['REPOSITORY'] + ':island-'))
            self.folder = Path(cmd[2])
            self.assertEqual(json.loads((self.folder / 'config.json').read_text()),
                             {'credHelpers': {self.ns['REGISTRY']: 'gcloud'}})
            return contextlib.nullcontext(Mock(stdout=['tag: digest: ' + DIGEST + ' size: 100\n'],
                                               wait=Mock(return_value=0)))
        with patch('subprocess.Popen', docker):
            self.assertEqual(self.push(Path('.')), self.image)
        self.assertFalse(self.folder.exists())
        self.ns['build_and_test'].assert_called_once()

    def test_missing_digest_stops(self):
        process = Mock(stdout=['push complete\n'], wait=Mock(return_value=0))
        with patch('subprocess.Popen', return_value=contextlib.nullcontext(process)):
            with self.assertRaisesRegex(RuntimeError, 'No immutable image digest'):
                self.push(Path('.'))

    def test_cancel_before_build(self):
        self.answer.return_value = ''
        with self.assertRaisesRegex(RuntimeError, 'Cancelled'):
            self.deploy()
        self.ns['upload_image'].assert_not_called()
        self.assertFalse(self.steps)

    def test_no_service_change_if_upload_fails(self):
        self.ns['upload_image'].side_effect = RuntimeError('upload failed')
        with self.assertRaisesRegex(RuntimeError, 'upload failed'):
            self.deploy()
        self.assertFalse(self.steps)

    def test_no_service_change_if_someone_deploys_during_build(self):
        self.ns['describe'].side_effect = [self.old, self.staged]
        with self.assertRaisesRegex(RuntimeError, 'changed during image build'):
            self.deploy()
        self.assertFalse(self.steps)

    def test_bad_candidate_only_removes_temporary_tag(self):
        self.ns['verify'] = Mock(side_effect=RuntimeError('candidate failed'))
        with self.assertRaisesRegex(RuntimeError, 'candidate failed'):
            self.deploy()
        self.assertEqual(self.steps[1:], [('services', 'update-traffic', self.ns['SERVICE'],
                                           '--remove-tags=check-12345678')])

    def test_failed_recheck_restores_old_revision(self):
        self.ns['verify'] = Mock(side_effect=[None, RuntimeError('post-check'), None])
        with self.assertRaisesRegex(RuntimeError, 'post-check'):
            self.deploy()
        self.assertIn('--to-revisions=old=100', self.steps[-1])
        self.ns['verify'].assert_called_with(self.ns['PUBLIC'], self.ns['BASE'])

    def test_failed_recheck_leaves_another_operators_traffic_alone(self):
        other = {**self.live, 'traffic': [{'revisionName': 'other', 'percent': 100}]}
        self.ns['describe'].side_effect = [self.old, self.old, self.staged, self.staged, self.live, other]
        self.ns['verify'] = Mock(side_effect=[None, RuntimeError('post-check')])
        with self.assertRaisesRegex(RuntimeError, 'post-check'):
            self.deploy()
        self.assertEqual(len(self.steps), 2)
        self.assertIn('--to-revisions=new=100', self.steps[-1])

    def test_repeating_after_success_is_read_only(self):
        self.ns['health'].return_value = self.ns['BUILD']
        self.deploy()
        self.ns['upload_image'].assert_not_called()
        self.assertEqual(self.steps, [('check', self.ns['PUBLIC'], self.ns['BUILD'])])


if __name__ == '__main__':
    unittest.main()
