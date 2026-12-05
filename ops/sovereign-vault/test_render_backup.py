"""Offline tests: no real provider calls or credentials."""
import datetime as dt
import gzip
import io
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest.mock import patch

import render_backup as b

class BackupTests(unittest.TestCase):
    def archive(self, root, members):
        path = Path(root) / "sample.tar.gz"
        with tarfile.open(path, "w:gz") as out:
            for name, value in members:
                item = tarfile.TarInfo(name)
                item.size = len(value)
                out.addfile(item, io.BytesIO(value))
        return path

    def test_archive_structure(self):
        with tempfile.TemporaryDirectory() as root:
            path = self.archive(root, [("dump/toc.dat", b"PGDMP-test"), ("dump/123.dat.gz", b"fixture")])
            result = b.inspect_archive(path)
            self.assertEqual(result["table_data_members"], 1)
            self.assertEqual(result["restore_test"], "NOT_RUN")

    def test_empty_schema_not_rows(self):
        with tempfile.TemporaryDirectory() as root:
            path = self.archive(root, [("toc.dat", b"PGDMP-test")])
            self.assertEqual(b.inspect_archive(path)["table_data_members"], 0)

    def test_invalid_toc(self):
        with tempfile.TemporaryDirectory() as root:
            with self.assertRaises(b.BackupError):
                b.inspect_archive(self.archive(root, [("toc.dat", b"HTML")]))

    def test_path_traversal(self):
        with tempfile.TemporaryDirectory() as root:
            with self.assertRaises(b.BackupError):
                b.inspect_archive(self.archive(root, [("../toc.dat", b"PGDMP")]))

    def test_duplicate_toc(self):
        with tempfile.TemporaryDirectory() as root:
            with self.assertRaises(b.BackupError):
                b.inspect_archive(self.archive(root, [("a/toc.dat", b"PGDMP"), ("b/toc.dat", b"PGDMP")]))

    def test_invalid_gzip(self):
        with tempfile.TemporaryDirectory() as root:
            path = Path(root) / "bad.tar.gz"
            path.write_bytes(b"<html>Error</html>")
            with self.assertRaises(gzip.BadGzipFile):
                b.inspect_archive(path)

    def test_fresh_selection(self):
        now = dt.datetime.now(dt.timezone.utc)
        old = {"id":"old","createdAt":(now-dt.timedelta(days=2)).isoformat(),"url":"https://example.com/old"}
        pending = {"id":"new","createdAt":now.isoformat()}
        self.assertIsNone(b.select_export([old],now-dt.timedelta(days=1)))
        self.assertEqual(b.select_export([old,pending],now-dt.timedelta(days=1)),pending)

    def test_pending_export_fails_without_old_fallback(self):
        now = dt.datetime.now(dt.timezone.utc)
        pending = {"id":"new","createdAt":now.isoformat()}
        with patch.object(b, "api_exports", return_value=[pending]), patch.object(b.time,"monotonic", side_effect=[0, 100]):
            with self.assertRaises(b.BackupError):
                b.obtain_export("fixture","fake-token",24,10)

    def test_url(self):
        for url in ["http://example.com/x","https://u:p@example.com/x","file:///tmp/a"]:
            with self.assertRaises(b.BackupError):
                b.safe_https(url)

if __name__ == "__main__":
    unittest.main()
