import asyncio
import json
import tempfile
import unittest
from pathlib import Path

from veto_intelligence.chatgpt_provider_credentials import FileCredentialResolver


class FileCredentialResolverTests(unittest.TestCase):
    def test_resolves_requested_version(self):
        with tempfile.TemporaryDirectory() as tmp:
            Path(tmp, "acct.json").write_text(json.dumps({"versions": {"v2": {"api_key": "k", "api_secret": "s"}}}), encoding="utf-8")
            result = asyncio.run(FileCredentialResolver(tmp).resolve("acct", "v2"))
            self.assertEqual(result["api_key"], "k")
            self.assertEqual(result["api_secret"], "s")

    def test_path_traversal_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(ValueError):
                asyncio.run(FileCredentialResolver(tmp).resolve("../secret", "v1"))

    def test_missing_version_fails_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            Path(tmp, "acct.json").write_text(json.dumps({"versions": {"v1": {"api_key": "k", "api_secret": "s"}}}), encoding="utf-8")
            with self.assertRaises(ValueError):
                asyncio.run(FileCredentialResolver(tmp).resolve("acct", "v2"))

    def test_missing_keys_fail_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            Path(tmp, "acct.json").write_text(json.dumps({"versions": {"v1": {"api_key": "k"}}}), encoding="utf-8")
            with self.assertRaises(ValueError):
                asyncio.run(FileCredentialResolver(tmp).resolve("acct", "v1"))


if __name__ == "__main__":
    unittest.main()
