import asyncio
import os
from unittest.mock import patch
from decimal import Decimal

import httpx
import pytest
from fastapi.testclient import TestClient
from veto_intelligence.quant_v3.founder import app, readonly, risk_summary, snapshot

SAFE = dict(enableReading=True, ipRestrict=True, enableInternalTransfer=False,
            enableMargin=False, enableFutures=False, enableWithdrawals=False,
            permitsUniversalTransfer=False, enableVanillaOptions=False, enableSpotAndMarginTrading=False)


def test_private_unavailable_without_bearer_and_config():
    with patch.dict(os.environ, {}, clear=True):
        response = TestClient(app).get("/founder/binance")
        assert response.status_code == 403 and response.json() is None
        assert "no-store" in response.headers["cache-control"]
        assert TestClient(app).post("/founder/binance").status_code == 405


def test_key_must_be_read_only():
    assert readonly(SAFE)
    for flag in SAFE:
        assert not readonly({**SAFE, flag: not SAFE[flag]})
        assert not readonly({k: v for k, v in SAFE.items() if k != flag})
    for permission in ["enablePortfolioMarginTrading", "enableFixApiTrade", "unknown"]:
        assert not readonly({**SAFE, permission: True})


def test_signed_get_and_no_permission_escalation():
    calls = []

    def handler(request):
        assert request.method == "GET"
        assert "signature" in request.url.params and "timestamp" in request.url.params
        calls.append(request.url.path)
        return httpx.Response(200, json={**SAFE, "enableWithdrawals": True})

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            with pytest.raises(ValueError):
                await snapshot(client, "test", "test", [])

    asyncio.run(run())
    assert calls == ["/sapi/v1/account/apiRestrictions"]


def test_partial_futures_and_no_default_equity():
    def handler(request):
        assert request.method == "GET"
        if request.url.path == "/sapi/v1/account/apiRestrictions":
            return httpx.Response(200, json=SAFE)
        if request.url.path == "/api/v3/account":
            return httpx.Response(200, json={"balances": [], "uid": "private"})
        return httpx.Response(403, json={})

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await snapshot(client, "test", "test", [])

    result = asyncio.run(run())
    assert result["positions"] is result["equity"] is result["leverage"] is None
    assert not result["execution_authorized"] and "uid" not in result
    assert sorted(result["partial"]) == ["income", "margin", "positions"]


def test_exposure_uses_absolute_positions():
    risk = risk_summary([{"notional": "-75"}, {"notional": "25"}], Decimal("50"))
    assert risk == {"gross": "100", "leverage": "2", "largestShare": "0.75"}
    assert risk_summary([], Decimal(0))["leverage"] is None

