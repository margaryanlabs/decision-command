"""Unit checks for cluster identity gate; no actual SQL server is claimed."""
import json
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch

from run_isolated_sql import verify_local_cluster


class ClusterProbeTests(unittest.TestCase):
    def setUp(self):
        self.data = Path('/tmp/uhiqa-test/db')
        self.sock = Path('/tmp/uhiqa-test/sock')
        self.port = '55439'
        self.env = {'PATH': '/usr/bin'}
        self.expected = dict(data_directory=str(self.data), socket_dir=str(self.sock),
                             listen_addresses='', role='uhi_qa_owner', database='postgres',
                             unix_socket=True, port=self.port)

    def verify(self, stdout):
        with patch('run_isolated_sql.subprocess.run', return_value=subprocess.CompletedProcess(
                [], 0, stdout=stdout, stderr='')) as run:
            verify_local_cluster('/bin/psql', data=self.data, sock=self.sock,
                                 port=self.port, env=self.env)
            return run.call_args

    def test_exact_cluster(self):
        args = self.verify(json.dumps(self.expected))
        self.assertIn(str(self.sock), args.args[0])
        self.assertIn('-X', args.args[0])
        self.assertEqual(args.kwargs['env'], self.env)
        self.assertTrue(args.kwargs['check'])
        self.assertEqual(args.kwargs['timeout'], 30)

    def test_every_identity_mismatch(self):
        bad = dict(data_directory='/other/db', socket_dir='/other/sock',
                   listen_addresses='*', role='postgres', database='production',
                   unix_socket=False, port='5432')
        for key, value in bad.items():
            with self.subTest(key=key), self.assertRaisesRegex(RuntimeError, 'IDENTITY_MISMATCH'):
                self.verify(json.dumps(self.expected | {key: value}))

    def test_missing_and_extra_fields(self):
        for key in self.expected:
            with self.subTest(key=key), self.assertRaises(RuntimeError):
                self.verify(json.dumps({k:v for k,v in self.expected.items() if k != key}))
        with self.assertRaises(RuntimeError):
            self.verify(json.dumps(self.expected | {'extra': True}))

    def test_invalid_response(self):
        for raw in ('', 'not json', 'null', '[]', json.dumps(self.expected | {'unix_socket':1})):
            with self.subTest(raw=raw), self.assertRaises(RuntimeError):
                self.verify(raw)

    def test_probe_failure_is_not_success(self):
        with patch('run_isolated_sql.subprocess.run', side_effect=subprocess.CalledProcessError(1, 'psql')):
            with self.assertRaises(subprocess.CalledProcessError):
                verify_local_cluster('/bin/psql', data=self.data, sock=self.sock, port=self.port, env=self.env)


if __name__ == '__main__':
    unittest.main()
