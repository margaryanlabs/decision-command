"""Offline synthetic fixtures: verify archive provenance rules, not market alpha."""
from __future__ import annotations

import io
from pathlib import Path
import tempfile
import unittest
import zipfile

from research.financial_frontier_e1b.archive_probe import (
    SourceError, parse_index, summarize_index, validate_archive_name, inspect_zip, _stream_zip,
)

def payload(u: int, kind: str = "delta") -> bytes:
    import json
    return (json.dumps({
        "topic": "orderbook.200.BTCUSDT", "type": kind, "ts": 1760000000000 + u,
        "data": {"s": "BTCUSDT", "b": [["100.00", "3"], ["99.00", "2"]],
                 "a": [["100.01", "1"], ["101.00", "2"]], "u": u, "seq": 1000 + u}
    }) + "\n").encode("utf-8")

def zip_with(member: str, data: bytes) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr(member, data)
    return buf.getvalue()

class Stream:
    def __init__(self, url: str, data: bytes, declared: str | None = None) -> None:
        self.url, self.buffer, self.headers = url, io.BytesIO(data), {}
        if declared is not None:
            self.headers["Content-Length"] = declared
    def geturl(self):
        return self.url
    def read(self, n: int = -1) -> bytes:
        return self.buffer.read(n)
    def __enter__(self):
        return self
    def __exit__(self, *args):
        return None

class ArchiveProbeTests(unittest.TestCase):
    def test_index_rejects_external_redirect_and_cross_symbol(self):
        html = ('<a href="2026-10-09_BTCUSDT_ob200.data.zip">a</a>'
                '<a href="2026-10-09_BTCUSDT_ob200.data.zip">duplicate</a>'
                '<a href="https://evil.example/2026-10-08_BTCUSDT_ob200.data.zip">external</a>'
                '<a href="2026-10-07_ETHUSDT_ob200.data.zip">wrong symbol</a>')
        x = parse_index(html, "BTCUSDT")
        self.assertEqual(len(x), 1)
        self.assertEqual(summarize_index(x, "BTCUSDT")["archive_count"], 1)

    def test_invalid_date_traversal_depth(self):
        for item in ("../../2026-10-09_BTCUSDT_ob200.data.zip",
                     "2026-02-30_BTCUSDT_ob200.data.zip",
                     "2026-10-09_BTCUSDT_ob666.data.zip"):
            with self.assertRaises(SourceError):
                validate_archive_name(item, "BTCUSDT")

    def test_archive_sample_marks_not_full_and_no_market_claims(self):
        data = zip_with("2026-10-09_BTCUSDT_ob200.data", payload(1, "snapshot") + payload(2))
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "source.zip"
            path.write_bytes(data)
            outcome = inspect_zip(path, "BTCUSDT", max_rows=2)
            self.assertEqual(outcome["sampled_rows"], 2)
            self.assertFalse(outcome["sequence_continuity_proven"])
            self.assertFalse(outcome["zip_crc_verified_for_all_bytes"])
            self.assertEqual(outcome["scientific_claim"], "NONE")

    def test_archive_symbol_and_zip_path_mismatch_fail_closed(self):
        for name in ("../evil.txt", "payload.jsonl"):
            data = zip_with(name, payload(2))
            with tempfile.TemporaryDirectory() as d:
                path = Path(d) / "source.zip"
                path.write_bytes(data)
                with self.assertRaises(SourceError):
                    inspect_zip(path, "ETHUSDT")

    def test_bounded_download_and_no_overwrite(self):
        zip_bytes = zip_with("packet.data", payload(1, "snapshot"))
        url="https://quote-saver.bycsi.com/orderbook/linear/BTCUSDT/test.zip"
        def fetch(url: str, *, timeout: int = 30):
            return Stream(url, zip_bytes, str(len(zip_bytes)))
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"test.zip"
            with self.assertRaisesRegex(SourceError, "cap"):
                _stream_zip(url,path,len(zip_bytes)-1,fetch)
            self.assertFalse(path.exists())
            sha,size=_stream_zip(url,path,len(zip_bytes)+1,fetch)
            self.assertTrue(path.is_file())
            self.assertEqual(size,len(zip_bytes))
            self.assertEqual(len(sha),64)
            with self.assertRaisesRegex(SourceError, "overwrite"):
                _stream_zip(url,path,2_000_000,fetch)

    def test_redirect_to_untrusted_host_denied(self):
        zip_bytes=zip_with("packet.data",payload(1))
        def fetch(url: str, *, timeout: int = 30):
            return Stream("https://example.net/redirect.zip",zip_bytes)
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaisesRegex(SourceError, "redirect"):
                _stream_zip("https://quote-saver.bycsi.com/x",Path(d)/"x.zip",200_000,fetch)

    def test_zip_member_cap(self):
        data=zip_with("packet.data",payload(1))
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"test.zip"
            path.write_bytes(data)
            with self.assertRaisesRegex(SourceError, "uncompressed limit"):
                inspect_zip(path,"BTCUSDT",max_unpacked_member=10)

    def test_cross_symbol_packet_fails_closed(self):
        data=zip_with("packet.data",payload(1).replace(b"BTCUSDT",b"ETHUSDT"))
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"test.zip";path.write_bytes(data)
            with self.assertRaisesRegex(SourceError, "unexpected symbol"):
                inspect_zip(path,"BTCUSDT")

if __name__ == "__main__":
    unittest.main()
