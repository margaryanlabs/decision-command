import io
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from veto_research.objects import FilesystemObjects,S3Objects
from veto_research.market import digest

class StorageBoundsTests(unittest.TestCase):
    def test_filesystem_limit_and_checksum(self):
        with TemporaryDirectory() as root:
            store=FilesystemObjects(root)
            key=store.put(b"abcdef")
            self.assertEqual(store.get(key,max_bytes=6),b"abcdef")
            with self.assertRaises(ValueError):
                store.get(key,max_bytes=5)
            with self.assertRaises(ValueError):
                store.get(key,max_bytes=True)
            (Path(root)/key).write_bytes(b"xxxxxx")
            with self.assertRaises(ValueError):
                store.get(key,max_bytes=6)

    def test_s3_metadata_rejection_closes_body(self):
        client=Mock()
        body=io.BytesIO(b"abcdef")
        client.get_object.return_value={"Body":body,"ContentLength":6}
        with self.assertRaises(ValueError):
            S3Objects(client,"fixture").get(digest(b"abcdef"),max_bytes=5)
        self.assertTrue(body.closed)

    def test_s3_missing_or_false_metadata_still_bounded(self):
        class Stream(io.BytesIO):
            def read(self,n=-1):
                self.asserted_n=n
                return super().read(n)
        for metadata in ({},{"ContentLength":1}):
            stream=Stream(b"abcdef")
            client=Mock()
            client.get_object.return_value={"Body":stream,**metadata}
            with self.assertRaises(ValueError):
                S3Objects(client,"fixture").get(digest(b"abcdef"),max_bytes=5)
            self.assertEqual(stream.asserted_n,6)
            self.assertTrue(stream.closed)

if __name__=="__main__":
    unittest.main()
