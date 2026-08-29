import asyncio
import json
import os
import stat
import tempfile
import unittest

from veto_intelligence.chatgpt_provider_credential_store import FileCredentialStore


class ProviderCredentialStoreTests(unittest.TestCase):
    def test_put_writes_versioned_secret_with_restricted_permissions(self):
        with tempfile.TemporaryDirectory() as root:
            store = FileCredentialStore(root)
            asyncio.run(store.put("binance_main", "v1", api_key="abcdefgh", api_secret="ijklmnop"))
            path = os.path.join(root, "binance_main.json")
            payload = json.loads(open(path, encoding="utf-8").read())
            self.assertEqual(payload["versions"]["v1"]["api_key"], "abcdefgh")
            self.assertEqual(stat.S_IMODE(os.stat(path).st_mode), 0o600)

    def test_delete_reference_removes_secret(self):
        with tempfile.TemporaryDirectory() as root:
            store = FileCredentialStore(root)
            asyncio.run(store.put("bybit_main", "v1", api_key="abcdefgh", api_secret="ijklmnop"))
            asyncio.run(store.delete_reference("bybit_main"))
            self.assertFalse(os.path.exists(os.path.join(root, "bybit_main.json")))

    def test_reference_traversal_is_rejected(self):
        with tempfile.TemporaryDirectory() as root:
            store = FileCredentialStore(root)
            with self.assertRaises(ValueError):
                asyncio.run(store.put("../escape", "v1", api_key="abcdefgh", api_secret="ijklmnop"))


if __name__ == "__main__":
    unittest.main()
