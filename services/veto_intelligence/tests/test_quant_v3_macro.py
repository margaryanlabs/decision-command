"""Server receipt, identity, license, error isolation and temporal revision contracts."""

import asyncio
import json
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from starlette.datastructures import State

from veto_intelligence.provider_registry import ProviderRegistry
from veto_intelligence.quant_v3 import api
from veto_intelligence.quant_v3.macro import (
    ADAPTERS,
    DAY,
    MINUTE,
    BeaAdapter,
    BlsAdapter,
    DataProviderRegistry,
    FredAdapter,
    TwelveDataAdapter,
    observe,
    timestamp,
)

T = timestamp("2026-12-15 12:00:12", "%Y-%m-%d %H:%M:%S")
KEYS = ("TWELVE_DATA_API_KEY", "FRED_API_KEY", "BEA_API_KEY", "BLS_API_KEY")
SECRET = "local-test-key-do-not-serialize"


def bodies():
    return {
        "api.twelvedata.com": {
            "status": "ok",
            "meta": {"symbol": "EUR/USD", "interval": "1min"},
            "values": [
                {"datetime": "2026-12-15 12:00:00", "close": "9.00"},
                {"datetime": "2026-12-15 11:59:00", "close": "1.05"},
            ],
        },
        "api.stlouisfed.org": {
            "observations": [
                {"date": "2026-12-15", "value": "."},
                {"date": "2026-12-14", "realtime_start": "2026-12-15", "value": "4.20"},
            ]
        },
        "apps.bea.gov": {
            "BEAAPI": {
                "Results": {
                    "Data": [
                        {"LineNumber": "2"},
                        {
                            "LineNumber": "1",
                            "TableName": "T10105",
                            "UNIT_MULT": "6",
                            "TimePeriod": "2026Q3",
                            "DataValue": "30,000,500",
                        },
                    ]
                }
            }
        },
        "api.bls.gov": {
            "status": "REQUEST_SUCCEEDED",
            "Results": {
                "series": [
                    {
                        "seriesID": "CUSR0000SA0",
                        "data": [
                            {"year": "2026", "period": "M11", "value": "350.8"},
                            {"year": "2026", "period": "M13", "value": "900.0"},
                        ],
                    }
                ]
            },
        },
    }


@pytest.fixture
def registry(monkeypatch):
    for key in KEYS:
        monkeypatch.setenv(key, SECRET)
    monkeypatch.setenv("DATA_LICENSE_MODE", "INTERNAL")
    return DataProviderRegistry()


def refresh(registry, now, handler):
    asyncio.run(registry.refresh(httpx.MockTransport(handler), now=lambda: now))


def successful(request):
    return httpx.Response(200, json=bodies()[request.url.host])


def test_registered_credential_contracts_and_strict_receipt(registry, caplog):
    caplog.set_level("INFO")
    providers = ProviderRegistry()
    template = Path(__file__).resolve().parents[1].joinpath(".env.example").read_text().splitlines()
    for adapter, key in zip(ADAPTERS, KEYS, strict=True):
        row = providers.get(adapter.provider)
        assert row.adapter == adapter.__name__ and row.required_env == (key,)
        assert key + "=" in template
    calls = {}

    def handler(request):
        calls[request.url.host] = request
        assert request.url.scheme == "https"
        return successful(request)

    refresh(registry, T, handler)
    assert set(calls) == set(bodies())
    fx = calls["api.twelvedata.com"]
    assert fx.headers["authorization"] == "apikey " + SECRET and fx.url.params["timezone"] == "UTC"
    assert calls["api.stlouisfed.org"].url.params["api_key"] == SECRET
    assert calls["apps.bea.gov"].url.params["UserID"] == SECRET
    assert calls["api.bls.gov"].method == "POST"
    assert json.loads(calls["api.bls.gov"].content) == {
        "seriesid": ["CUSR0000SA0"],
        "registrationkey": SECRET,
    }
    assert all(r["status"] == "UNAVAILABLE" and r["received_ms"] is None for r in registry.snapshot(T - 1))
    rows = registry.snapshot(T)
    assert all(r["status"] == "LIVE" and r["received_ms"] == T for r in rows)
    assert [r["value"] for r in rows] == [1.05, 4.2, 30_000_500_000_000, 350.8]
    assert SECRET not in json.dumps(rows) + caplog.text


def test_receipt_follows_body_and_inflight_bar_is_not_eligible(registry):
    times = iter((T, T + MINUTE))
    obs = asyncio.run(observe(TwelveDataAdapter, httpx.MockTransport(successful), lambda: next(times)))
    assert obs.received_ms == T + MINUTE
    assert obs.period_ms == T - 12000 and obs.value == 1.05


def test_revision_visibility_and_same_millisecond_conflict(registry):
    def revised(request):
        data = bodies()
        data["api.stlouisfed.org"]["observations"][1]["value"] = "4.4"
        return httpx.Response(200, json=data[request.url.host])

    refresh(registry, T, successful)
    refresh(registry, T + 1, revised)
    assert registry.snapshot(T)[1]["value"] == 4.2
    assert registry.snapshot(T + 1)[1]["value"] == 4.4
    refresh(registry, T + 1, successful)
    assert registry.snapshot(T + 1)[1]["reason"] == "AMBIGUOUS_RECEIPT"
    assert registry.snapshot(T)[1]["value"] == 4.2


def test_macro_clock_and_license_transitions(registry, monkeypatch):
    refresh(registry, T, successful)
    for i, r in enumerate(registry.snapshot(T)):
        live, stale = ADAPTERS[i].ages
        assert registry.snapshot(r["period_ms"] + live)[i]["status"] == "DELAYED"
        aged = registry.snapshot(r["period_ms"] + stale)[i]
        assert aged["status"] == "STALE" and aged["value"] is None
    # Polling an old source again cannot refresh the observation date.
    refresh(registry, T + 180 * DAY, successful)
    assert all(r["status"] == "STALE" for r in registry.snapshot(T + 180 * DAY))
    monkeypatch.setenv("DATA_LICENSE_MODE", "DELAYED")
    assert all(r["status"] == "UNAVAILABLE" for r in registry.snapshot(T + MINUTE - 1))
    assert all(r["status"] == "DELAYED" for r in registry.snapshot(T + MINUTE))
    with pytest.raises(ValueError):
        refresh(registry, T, successful)
    monkeypatch.setenv("DATA_LICENSE_MODE", "OFF")
    assert all(r["reason"] == "LICENSE_OFF" and r["value"] is None for r in registry.snapshot(T))


def test_failure_isolation_no_redirect_no_secret_echo(registry, caplog):
    def fail(request):
        if request.url.host == "api.twelvedata.com":
            return httpx.Response(302, headers={"Location": "https://untrusted.invalid"})
        if request.url.host == "api.stlouisfed.org":
            raise httpx.ReadTimeout(SECRET)
        if request.url.host == "apps.bea.gov":
            return httpx.Response(200, json={"error": SECRET})
        return successful(request)

    refresh(registry, T, successful)
    refresh(registry, T + 2, fail)
    rows = registry.snapshot(T + 2)
    assert [r.get("reason") for r in rows] == ["HTTP_302", "TRANSPORT_ERROR", "INVALID_RESPONSE", None]
    assert all(r["value"] is None for r in rows[:3])
    assert registry.snapshot(T)[0]["status"] == "LIVE"
    assert SECRET not in json.dumps(rows) + caplog.text


@pytest.mark.parametrize(
    "adapter,change",
    [
        (TwelveDataAdapter, lambda b: b["meta"].update(symbol="BTC/USD")),
        (TwelveDataAdapter, lambda b: b["values"][1].update(close="NaN")),
        (FredAdapter, lambda b: b["observations"][1].update(realtime_start="2026-12-16")),
        (BeaAdapter, lambda b: b["BEAAPI"]["Results"]["Data"][1].update(TimePeriod="2026Q4")),
        (BeaAdapter, lambda b: b["BEAAPI"]["Results"]["Data"][1].update(UNIT_MULT="9")),
        (BlsAdapter, lambda b: b["Results"]["series"][0].update(seriesID="OTHER")),
        (BlsAdapter, lambda b: b["Results"]["series"][0]["data"][0].update(period="M12")),
    ],
)
def test_fail_closed_wrong_identity_units_or_future_reference(registry, adapter, change):
    def handler(request):
        body = bodies()[request.url.host]
        change(body)
        return httpx.Response(200, json=body)

    result = asyncio.run(observe(adapter, httpx.MockTransport(handler), lambda: T))
    assert result.error == "INVALID_RESPONSE" and result.value is None


def test_internal_route_absent_keys_and_replay_never_fetches(registry, monkeypatch):
    # Restore the full State after this test, including dynamically stored fields.
    monkeypatch.setattr(api.app, "state", State({"macro_registry": registry}))
    monkeypatch.setenv("VETO_QUANT_INTERNAL_TOKEN", "q" * 32)
    monkeypatch.setattr(api, "clock", lambda: T + 10)
    refresh(registry, T, successful)
    for k in KEYS:
        monkeypatch.delenv(k)

    def denied(*args, **kwargs):
        pytest.fail("unexpected network")

    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", denied)
    client = TestClient(api.app)
    route = "/v3/atlas/providers"
    assert client.get(route).status_code == 403
    client.headers["authorization"] = "Bearer " + "q" * 32
    assert client.get(route, params={"as_of_ms": T + 11}).status_code == 422
    observed = client.get(route, params={"as_of_ms": T}).json()
    assert observed["environment"] == "REPLAY" and not observed["execution_authorized"]
    snapshot = {"as_of_ms": T, "events": [], "assets": ["BTC"]}
    data = client.post("/v3/atlas", json=snapshot).json()["data"]
    assert data["data_provider_registry"] == observed["data"]["data_provider_registry"]
    assert client.post("/v3/atlas", json=snapshot | {"received_ms": 1}).status_code == 422
    monkeypatch.setenv("DATA_LICENSE_MODE", "DELAYED")
    assert client.get(route).status_code == 403
    assert client.post("/v3/atlas", json=snapshot | {"as_of_ms": T + MINUTE}).status_code == 422
    pending = client.post("/v3/atlas", json=snapshot).json()["data"]["data_provider_registry"]
    assert all(r["status"] == "UNAVAILABLE" and r["value"] is None for r in pending)
    monkeypatch.setenv("DATA_LICENSE_MODE", "INTERNAL")
    # Use the actual clock for the missing-key poll.
    from veto_intelligence.quant_v3.feeds import clock

    monkeypatch.setattr(api, "clock", clock)
    poll = client.get(route).json()
    assert not poll["execution_authorized"]
    assert all(r["reason"] == "MISSING_KEY" for r in poll["data"]["data_provider_registry"])
    monkeypatch.setenv("DATA_LICENSE_MODE", "OFF")
    assert client.get(route).status_code == 403
