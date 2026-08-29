import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.chatgpt_private_provider_connections import (
    ProviderConnection,
    connection_public_status,
    sanitize_provider,
)


class ProviderConnectionContractTests(unittest.TestCase):
    def test_supported_provider_normalizes(self):
        self.assertEqual(sanitize_provider(" bybit "), "BYBIT")

    def test_unknown_provider_rejected(self):
        with self.assertRaises(ValueError):
            sanitize_provider("random-broker")

    def test_public_status_never_contains_credential_reference(self):
        row = ProviderConnection(
            connection_id="c1",
            provider="BINANCE",
            external_account_id="secret-account-id",
            credential_reference="kms://very-secret-reference",
            credential_version="v3",
            scopes=("balances:read", "positions:read"),
            status="ACTIVE",
            connected_at=datetime.now(timezone.utc),
            last_sync_at=None,
            expires_at=None,
        )
        payload = connection_public_status(row)
        serialized = repr(payload)
        self.assertNotIn("kms://", serialized)
        self.assertNotIn("secret-account-id", serialized)
        self.assertFalse(payload["trading_enabled"])
        self.assertTrue(payload["read_only"])

    def test_expired_connection_is_reported_expired(self):
        row = ProviderConnection(
            connection_id="c1",
            provider="OKX",
            external_account_id=None,
            credential_reference="vault://c1",
            credential_version="v1",
            scopes=("balances:read",),
            status="ACTIVE",
            connected_at=datetime.now(timezone.utc) - timedelta(days=1),
            last_sync_at=None,
            expires_at=datetime.now(timezone.utc) - timedelta(seconds=1),
        )
        self.assertEqual(connection_public_status(row)["status"], "EXPIRED")


if __name__ == "__main__":
    unittest.main()
