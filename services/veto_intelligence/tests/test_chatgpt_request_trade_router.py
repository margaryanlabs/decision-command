import base64
import hashlib
import hmac
import json
import os
import time
import unittest
from unittest.mock import AsyncMock, patch

from veto_intelligence.chatgpt_private_request_auth import PRIVATE_PRINCIPAL_HEADER, PRIVATE_SIGNATURE_HEADER
from veto_intelligence.chatgpt_request_trade_router import analyze_trade_from_trusted_request


def signed_headers(secret: str):
    now = int(time.time())
    payload = {
        "version": "veto-private-principal-v1",
        "subject": "user-1",
        "tenant_id": "tenant-1",
        "scopes": ["portfolio:read"],
        "issued_at": now,
        "expires_at": now + 300,
    }
    raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode()
    token = base64.urlsafe_b64encode(raw).decode().rstrip("=")
    signature = hmac.new(secret.encode(), token.encode(), hashlib.sha256).hexdigest()
    return {PRIVATE_PRINCIPAL_HEADER: token, PRIVATE_SIGNATURE_HEADER: signature}


class RequestTradeRouterTests(unittest.IsolatedAsyncioTestCase):
    @patch("veto_intelligence.chatgpt_request_trade_router.analyze_trade_proposal_routed", new_callable=AsyncMock)
    async def test_public_request_never_constructs_private_principal(self, routed):
        routed.return_value = {"status": "OK", "routing": {"mode": "PUBLIC"}}
        result = await analyze_trade_from_trusted_request(
            headers={}, private_pool=object(), symbol="BTC", direction="LONG",
            entry=100, stop=90, target=120, position_size=1,
        )
        self.assertEqual(result["routing"]["mode"], "PUBLIC")
        self.assertIsNone(routed.await_args.kwargs["principal"])
        self.assertIsNone(routed.await_args.kwargs["private_pool"])

    @patch("veto_intelligence.chatgpt_request_trade_router.analyze_trade_proposal_routed", new_callable=AsyncMock)
    async def test_signed_request_passes_verified_principal(self, routed):
        secret = "s" * 40
        routed.return_value = {"status": "OK", "routing": {"mode": "AUTHENTICATED_PRIVATE"}}
        with patch.dict(os.environ, {"VETO_PRIVATE_PRINCIPAL_SIGNING_SECRET": secret}, clear=False):
            result = await analyze_trade_from_trusted_request(
                headers=signed_headers(secret), private_pool=object(), symbol="BTC", direction="LONG",
                entry=100, stop=90, target=120, position_size=1,
                portfolio_id="p1", proposed_signed_notional_usd=10000,
            )
        principal = routed.await_args.kwargs["principal"]
        self.assertEqual(principal.subject, "user-1")
        self.assertEqual(result["routing"]["request_adapter_version"], "request-trade-router-v1")


if __name__ == "__main__":
    unittest.main()
