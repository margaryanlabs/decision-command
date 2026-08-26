import unittest

from veto_intelligence.chatgpt_provider_connection_ui import project_provider_connection_status


class ProviderConnectionCardTests(unittest.TestCase):
    def test_projection_drops_sensitive_provider_fields(self):
        result = project_provider_connection_status({
            "status": "AUTHENTICATED",
            "readiness": "READY",
            "providers": [{
                "provider": "BINANCE",
                "status": "ACTIVE",
                "last_sync_at": "2026-08-26T07:00:00Z",
                "verified_read_only_at": "2026-08-26T06:59:00Z",
                "credential_reference": "secret-ref",
                "external_account_id": "account-123",
                "api_key": "never-render",
            }],
            "tenant_id": "tenant-secret",
            "owner_subject": "owner-secret",
            "equity": 100000,
        })
        text = repr(result)
        self.assertEqual(result["providers"][0]["provider"], "BINANCE")
        self.assertNotIn("secret-ref", text)
        self.assertNotIn("account-123", text)
        self.assertNotIn("never-render", text)
        self.assertNotIn("tenant-secret", text)
        self.assertNotIn("owner-secret", text)
        self.assertNotIn("100000", text)
        self.assertIn("cannot place", result["boundary"])

    def test_provider_list_is_bounded(self):
        payload = {"providers": [{"provider": f"P{i}", "status": "ACTIVE"} for i in range(20)]}
        self.assertEqual(len(project_provider_connection_status(payload)["providers"]), 8)


if __name__ == "__main__":
    unittest.main()
