import contextlib
import io
import json
import tempfile
import types
import unittest
from hashlib import sha256
from pathlib import Path
from unittest.mock import patch

from veto_research.gateway_replay_cli import main, run_report


class ReplayCLITests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.path = self.root / 'manifest.json'
        self.path.write_bytes(b'[]')
        self.digest = sha256(b'[]').hexdigest()

    def test_empty_archive_holds(self):
        result = run_report(self.path, self.digest, object())
        self.assertEqual(result['state'], 'HOLD')
        self.assertEqual(result['total'], 0)
        self.assertTrue(result['manifest_integrity_verified'])
        self.assertFalse(result['provenance_verified'])

    def test_missing_digest_denied(self):
        with self.assertRaises(ValueError):
            run_report(self.path, None, object())

    def test_modified_manifest_denied_before_audit(self):
        self.path.write_bytes(b'[{}]')
        with patch('veto_research.gateway_replay_cli.audit') as audit:
            with self.assertRaises(ValueError):
                run_report(self.path, self.digest, object())
            audit.assert_not_called()

    def test_nonfinite_manifest_denied(self):
        raw = b'[NaN]'
        self.path.write_bytes(raw)
        with self.assertRaises(ValueError):
            run_report(self.path, sha256(raw).hexdigest(), object())

    def test_success_still_no_release(self):
        with patch('veto_research.gateway_replay_cli.audit', return_value={
                'state': 'ALL_DECLARED_CASES_REPLAYED', 'total': 1, 'verified': 1}):
            result = run_report(self.path, self.digest, object())
        self.assertFalse(result['production_release_authorized'])
        self.assertFalse(result['provider_execution_authorized'])

    def cli(self, root, digest):
        fake = types.ModuleType('veto_research.objects')
        fake.FilesystemObjects = lambda path: object()
        output = io.StringIO()
        with patch.dict('sys.modules', {'veto_research.objects': fake}), contextlib.redirect_stdout(output):
            code = main(['--manifest', str(self.path), '--sha256', digest, '--objects', str(root)])
        return code, json.loads(output.getvalue())

    def test_cli_hold(self):
        code, report = self.cli(self.root, self.digest)
        self.assertEqual((code, report['state']), (2, 'HOLD'))

    def test_cli_bad_archive(self):
        code, report = self.cli(self.root / 'missing', self.digest)
        self.assertEqual((code, report['state']), (3, 'HOLD'))
        self.assertFalse(report['production_release_authorized'])

    def test_cli_checksum_failure(self):
        code, report = self.cli(self.root, '0' * 64)
        self.assertEqual((code, report['state']), (3, 'HOLD'))


if __name__ == '__main__':
    unittest.main()
