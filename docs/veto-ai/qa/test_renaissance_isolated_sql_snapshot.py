"""No PostgreSQL required: test exact-object snapshot on synthetic Git repo."""
import subprocess
import tempfile
import unittest
from pathlib import Path
from run_isolated_sql import snapshot_sql


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.git("init", "-q")
        self.sql = self.root / "docs/veto-ai/sql"
        self.sql.mkdir(parents=True)
        self.name = "UHI_FIXTURE.sql"
        (self.sql / self.name).write_bytes(b"select 1;\n")
        self.git("add", ".")
        self.git("-c", "user.name=QA", "-c", "user.email=qa@example.invalid",
                 "commit", "-qm", "fixture")
        self.sha = self.git("rev-parse", "HEAD").decode().strip()
        self.dest = self.root / "snapshot"
        self.dest.mkdir()

    def git(self, *args):
        return subprocess.check_output(["git", "-C", str(self.root), *args], timeout=10)

    def test_committed_bytes_ignore_worktree(self):
        (self.sql / self.name).write_bytes(b"select 2;\n")
        paths = snapshot_sql(self.sha, [self.name], self.dest, root=self.root)
        self.assertEqual(paths, [self.dest / self.name])
        self.assertEqual(paths[0].read_bytes(), b"select 1;\n")

    def test_wrong_sha_rejected(self):
        with self.assertRaisesRegex(RuntimeError, "SQL_CHECKOUT_SHA_MISMATCH"):
            snapshot_sql("0"*40, [self.name], self.dest, root=self.root)
        self.assertEqual(list(self.dest.iterdir()), [])

    def test_path_traversal_rejected(self):
        with self.assertRaisesRegex(RuntimeError, "INVALID_SQL_FIXTURE_NAME"):
            snapshot_sql(self.sha, ["../escape.sql"], self.dest, root=self.root)
        self.assertEqual(list(self.dest.iterdir()), [])

    def test_missing_committed_file_rejected(self):
        (self.sql / "UHI_MISSING.sql").write_text("select 3;")
        with self.assertRaises(subprocess.CalledProcessError):
            snapshot_sql(self.sha, ["UHI_MISSING.sql"], self.dest, root=self.root)
        self.assertEqual(list(self.dest.iterdir()), [])


if __name__ == "__main__":
    unittest.main()
