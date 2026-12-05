"""Local runner preflight must fail before any subprocess starts."""
import contextlib
import io
from pathlib import Path
import unittest
from unittest.mock import patch

import run_isolated_sql as runner


class PreflightTests(unittest.TestCase):
    def run_rejected(self, *, uid=1000, argv=None, missing_tool=None, missing_file=None):
        def which(name):
            return None if name == missing_tool else '/synthetic/bin/' + name

        def is_file(path):
            return path.name != missing_file

        stderr = io.StringIO()
        with (patch.object(runner.os, 'geteuid', return_value=uid),
              patch.object(runner.shutil, 'which', side_effect=which),
              patch.object(runner.os, 'access', return_value=True),
              patch.object(Path, 'resolve', lambda path: path),
              patch.object(Path, 'is_file', is_file),
              patch('sys.argv', ['run_isolated_sql.py', *(argv or [])]),
              patch.object(runner.subprocess, 'run') as execute,
              contextlib.redirect_stderr(stderr)):
            with self.assertRaises(SystemExit) as rejected:
                runner.main()
            self.assertEqual(rejected.exception.code, 2)
            execute.assert_not_called()
        return stderr.getvalue()

    def test_root_never_starts_cluster(self):
        self.assertIn('unprivileged local Unix user', self.run_rejected(uid=0))

    def test_every_missing_binary_blocks_all_execution(self):
        for binary in ('initdb', 'pg_ctl', 'psql', 'postgres'):
            with self.subTest(binary=binary):
                self.assertIn('Local PostgreSQL binary missing: ' + binary,
                              self.run_rejected(missing_tool=binary))

    def test_every_missing_fixture_blocks_all_execution(self):
        names = ['UHI_LOCAL_QA_FIXTURE.sql'] + [name for pair in runner.STAGES for name in pair]
        self.assertEqual(len(names), len(set(names)))
        for filename in names:
            with self.subTest(filename=filename):
                self.assertIn('Missing staged fixture: ' + filename,
                              self.run_rejected(missing_file=filename))

    def test_external_dsn_not_supported(self):
        self.assertIn('unrecognized arguments',
                      self.run_rejected(argv=['--dsn', 'postgresql://fixture.invalid/db']))


if __name__ == '__main__':
    unittest.main()
