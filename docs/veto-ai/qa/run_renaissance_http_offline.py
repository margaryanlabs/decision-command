"""Run the narrow Renaissance HTTP suite against exact Git objects.

No dependency installs, provider calls, database, or deployment. Dispatch is
mocked by the committed app tests. This is not the full acceptance gate.
"""
import argparse
import hashlib
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[3]
PREFIX = 'services/veto_research/'
FILES = (
    'veto_research/commercial_http_app.py',
    'veto_research/commercial_http_bridge.py',
    'veto_research/commercial_http_host.py',
    'tests/test_commercial_http_app.py',
    'tests/test_commercial_http_host.py',
)
TEST_CODE = '''import unittest
loader = unittest.TestLoader()
suite = unittest.TestSuite()
for pattern in ('test_commercial_http_app.py', 'test_commercial_http_host.py'):
    part = loader.discover('tests', pattern=pattern)
    if part.countTestCases() == 0 or loader.errors:
        raise SystemExit('TEST_DISCOVERY_FAILED')
    suite.addTests(part)
if suite.countTestCases() < 13:
    raise SystemExit('TEST_COUNT_TOO_SMALL')
result = unittest.TextTestRunner(verbosity=2).run(suite)
raise SystemExit(0 if result.wasSuccessful() else 1)
'''


def git(*args):
    return subprocess.check_output(['git', '-C', str(ROOT), *args], timeout=15)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('expected_sha', help='Full 40-character checkout SHA')
    sha = parser.parse_args().expected_sha
    if not re.fullmatch(r'[0-9a-f]{40}', sha) or git('rev-parse', 'HEAD').decode().strip() != sha:
        raise SystemExit('CHECKOUT_SHA_MISMATCH')
    with tempfile.TemporaryDirectory(prefix='veto-http-offline-') as tmp:
        root = Path(tmp)
        for name in FILES:
            ref = sha + ':' + PREFIX + name
            blob = git('rev-parse', ref).decode().strip()
            raw = git('cat-file', 'blob', ref)
            computed = hashlib.sha1(b'blob ' + str(len(raw)).encode() + b'\0' + raw).hexdigest()
            if computed != blob:
                raise SystemExit('GIT_BLOB_MISMATCH')
            dest = root / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(raw)
            print(f'{blob} {name}', flush=True)
        # The isolated package contains only the three committed HTTP modules;
        # no real execution, storage or credentials are available in this lane.
        env = {'PATH': os.defpath, 'PYTHONDONTWRITEBYTECODE': '1', 'PYTHONUTF8': '1'}
        result = subprocess.run([sys.executable, '-s', '-c', TEST_CODE], cwd=root,
                                env=env, timeout=45, check=False)
        print(f'HTTP_OFFLINE_SHA={sha} EXIT={result.returncode}', flush=True)
        return result.returncode


if __name__ == '__main__':
    raise SystemExit(main())
