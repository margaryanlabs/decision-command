"""Chart contract tests. All prices and returns here are synthetic."""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from veto_intelligence.quant_v3 import api
from veto_intelligence.quant_v3.chart import ChartRequest, ChartResponse, build_packet
from veto_intelligence.quant_v3.exchange import HOUR, INTERVAL_MS, ExchangeAdapter

T = 480000 * HOUR
ENDPOINT = "/v3/chart/overlay"
CONTRACTS = Path(__file__).resolve().parents[1] / "contracts"


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("DATA_LICENSE_MODE", "INTERNAL")
    monkeypatch.setenv("VETO_QUANT_INTERNAL_TOKEN", "c" * 32)
    with TestClient(api.app, headers={"Authorization": "Bearer " + "c" * 32}) as c:
        yield c


def candle(tf, i, lag=0, move=0):
    end = T - INTERVAL_MS[tf] * i
    px = 67500 - i + move
    return (
        ExchangeAdapter("binance", "BTC", tf)
        .event(
            "candle",
            end,
            end + lag,
            {"open": px, "high": px + 10, "low": px - 10, "close": px + 5, "volume_base": 1},
            source=f"synthetic:{tf}:{end}",
        )
        .model_dump(mode="json")
    )


def history(tf="4h"):
    return {
        "asset": "BTC",
        "venue": "binance",
        "timeframe": tf,
        "as_of_ms": T,
        "candles": [candle(tf, i) for i in range(24 * HOUR // INTERVAL_MS[tf] + 1)],
    }


def demonstration():
    request = history()
    plan = json.loads((CONTRACTS.parent / "QUANT_V3.md").read_text().split("```json\n")[1].split("\n```")[0])
    request["scenario"] = {
        **plan,
        "timeframe": "4h",
        "observation": {
            "as_of_ms": T,
            "event_ms": T - 1,
            "received_ms": T,
            "previous_event_ms": T - 500,
            "previous_mark": "67719",
            "mark": "67720",
            "current_stop": "67320",
            "activation_r": "1",
        },
    }
    samples = []
    for i in range(24):
        decision = T - (24 - i) * 4 * HOUR
        samples.append(
            {
                "decision_ms": decision,
                "features_available_ms": decision - 10,
                "label_available_ms": decision + HOUR,
                "net_returns": [
                    ((i * 3) % 11 - 4) * 0.001 + ((i * (j + 2) + j) % 7) * 0.00001 for j in range(4)
                ],
            }
        )
    request["experiment"] = {
        "venue": "binance",
        "instrument": "BTC-USDT:perpetual",
        "timeframe": "4h",
        "dataset_id": "synthetic-contract-v1",
        "as_of_ms": T,
        "samples": samples,
        "train": 8,
        "test": 4,
        "independent_trials": 4,
        "blocks": 4,
        "embargo_ms": 0,
        "axes": {"fast": [2, 3], "slow": [5, 6]},
    }
    return request


def render(client, payload):
    response = client.post(ENDPOINT, json=payload)
    assert response.status_code == 200, response.text
    assert not response.json()["execution_authorized"]
    assert response.json()["environment"] == "SIMULATION"
    return response.json()["data"]


@pytest.mark.parametrize("tf", ["5m", "1h", "4h"])
def test_chart_and_atlas_use_identical_closed_history(client, tf):
    payload = history(tf)
    d = render(client, payload)
    row = client.post(
        "/v3/atlas", json={"assets": ["BTC"], "events": payload["candles"], "timeframe": tf, "as_of_ms": T}
    ).json()["data"]["markets"][0]
    assert d["regime"] == row["regime"] and d["regime"]
    assert d["status"] == row["status"] == "LIVE"
    assert d["context"]["instrument"] == row["instrument"] == "BTC-USDT:perpetual"
    assert d["context"]["interval_ms"] == INTERVAL_MS[tf]
    assert d["candles"][-1]["end_ms"] == T
    assert d["candles"][0]["end_ms"] == T - 24 * HOUR
    assert d["levels"]["resistance"] == 67509 and d["levels"]["end_ms"] == T - INTERVAL_MS[tf]
    payload["candles"][0] = candle(tf, 0, move=300)
    revised = render(client, payload)
    assert revised["levels"] == d["levels"] and revised["snapshot_id"] != d["snapshot_id"]
    payload["candles"].pop(2)
    incomplete = render(client, payload)
    assert incomplete["regime"] is None and incomplete["levels"] is None


def test_exact_wire_parity_with_risk_and_helix(client):
    payload = demonstration()
    d = render(client, payload)
    scenario = payload["scenario"]
    raw = client.post("/v3/risk", json={k: scenario[k] for k in ("plan", "observation")}).json()["data"]
    assert d["scenario"]["math"] == raw["math"]
    assert d["scenario"]["guardian"]["level"] == raw["guardian"]["level"]
    assert d["scenario"]["guardian"]["alert"] == "NG_BE"
    assert d["scenario"]["trigger"] == scenario["plan"]["entry"]
    assert d["scenario"]["invalidation"] == scenario["plan"]["stop"]
    assert d["scenario"]["oracle"] == raw["oracle"] == "DECISION_UNAVAILABLE"
    assert d["scenario"]["sentinel"] == raw["sentinel"] == "UNAVAILABLE"
    exp = {k: v for k, v in payload["experiment"].items() if k not in ("venue", "instrument", "timeframe")}
    result = client.post("/v3/helix", json=exp).json()["data"]
    assert d["helix"] == {k: result[k] for k in d["helix"]}
    curve = d["helix"]["oos_curve"]
    assert len(curve) == 16 and curve[0]["available_ms"] == exp["samples"][8]["label_available_ms"]
    assert curve[0]["equity"] == 1 + exp["samples"][8]["net_returns"][result["folds"][0]["choice"]]
    assert curve[-1]["available_ms"] <= T
    scenario["observation"]["mark"] = "67300"
    assert render(client, payload)["scenario"]["guardian"]["alert"] == "NG_SL"
    payload["experiment"]["samples"][0]["label_available_ms"] += 5 * HOUR
    assert render(client, payload)["helix"]["oos_curve"] is None


@pytest.mark.parametrize(
    ("path", "wrong"),
    [
        (("timeframe",), "5m"),
        (("timeframe",), "4H"),
        (("candles", 0, "venue"), "okx"),
        (("candles", 0, "asset"), "ETH"),
        (("candles", 0, "timeframe"), "5m"),
        (("scenario", "timeframe"), "1h"),
        (("scenario", "plan", "venue"), "bybit"),
        (("scenario", "plan", "instrument"), "ETH-USDT:perpetual"),
        (("scenario", "observation", "as_of_ms"), T + 1),
        (("scenario", "sentinel"), "PASS"),
        (("experiment", "timeframe"), "5m"),
        (("experiment", "as_of_ms"), T - 1),
        (("experiment", "instrument"), "ETH-USDT:perpetual"),
        (("experiment", "venue"), "okx"),
        (("experiment", "axes"), {"slow": [5, 6], "fast": [2, 3]}),
        (("execution_authorized",), True),
    ],
)
def test_mixed_or_forged_context_returns_no_packet(client, path, wrong):
    payload = demonstration()
    item = payload
    for key in path[:-1]:
        item = item[key]
    item[path[-1]] = wrong
    response = client.post(ENDPOINT, json=payload)
    assert response.status_code == 422 and response.json()["execution_authorized"] is False


def test_as_of_revisions_future_events_and_gaps(client):
    p = history()
    d = render(client, p)
    p["candles"].reverse()
    p["candles"].extend([candle("4h", 0), candle("4h", -1), candle("4h", 0, lag=1, move=300)])
    assert d == render(client, p)
    p["as_of_ms"] += 1
    assert render(client, p)["candles"][-1]["close"] == 67805
    p["candles"].append(candle("4h", 0, lag=1, move=500))
    assert client.post(ENDPOINT, json=p).status_code == 422


@pytest.mark.parametrize(
    ("mode", "age", "status"),
    [
        ("INTERNAL", 300000, "DELAYED"),
        ("INTERNAL", 600000, "STALE"),
        ("DELAYED", 0, "DELAYED"),
        ("OFF", 0, "UNAVAILABLE"),
    ],
)
def test_chart_respects_rights_and_relative_freshness(client, monkeypatch, mode, age, status):
    monkeypatch.setenv("DATA_LICENSE_MODE", mode)
    payload = history("5m")
    payload["as_of_ms"] += age
    d = render(client, payload)
    assert d["status"] == status
    if mode == "DELAYED":
        assert d["last_close_ms"] == T - 300000
    if status in ("UNAVAILABLE", "STALE"):
        assert d["candles"] == [] and d["levels"] is None and d["regime"] is None
    if mode != "INTERNAL":
        limited = render(client, demonstration())
        assert limited["scenario"] is None and limited["helix"] is None


def test_deribit_resample_requires_complete_utc_window():
    adapter = ExchangeAdapter("deribit", "BTC", "4h")

    def decode(indices):
        rows = {
            "ticks": [T - (4 - i) * HOUR for i in indices],
            "open": [100 + i for i in indices],
            "high": [105 + i for i in indices],
            "low": [98 + i for i in indices],
            "close": [101 + i for i in indices],
            "volume": [i + 1 for i in indices],
        }
        return adapter.candles({"result": {"status": "ok", **rows}}, T + 500)

    assert adapter.native_timeframe == "1h"
    assert decode([0, 1, 3]) == []
    (bar,) = decode([3, 0, 2, 1])
    assert bar.timeframe == "4h" and bar.event_ms == T and bar.received_ms == T + 500
    assert bar.values == {"open": 100, "high": 108, "low": 98, "close": 104, "volume_base": 10}
    with pytest.raises(ValueError):
        decode([0, 1, 1, 2, 3])


def test_get_requires_auth_explicit_interval_and_permission_and_surfaces_failure(client, monkeypatch):
    calls = []

    async def stub(adapter, _client, *, candles_only):
        calls.append((adapter.venue, adapter.asset, adapter.timeframe, candles_only))
        return [], ["candles:HTTP_403"]

    monkeypatch.setattr(api, "poll", stub)
    url = "/v3/chart/bybit/BTC"
    assert TestClient(api.app).get(url + "?timeframe=5m").status_code == 403
    assert client.get(url).status_code == 422
    monkeypatch.setenv("DATA_LICENSE_MODE", "OFF")
    assert client.get(url + "?timeframe=5m").status_code == 403
    assert not calls
    monkeypatch.setenv("DATA_LICENSE_MODE", "INTERNAL")
    body = client.get(url + "?timeframe=5m").json()
    assert body["environment"] == "OBSERVATION"
    assert body["data"]["reason"] == "candles:HTTP_403"
    assert body["data"]["status"] == "UNAVAILABLE" and body["data"]["candles"] == []
    assert calls == [("bybit", "BTC", "5m", True)]


def test_versioned_schema_example_and_snapshot_id(client):
    schema = json.loads((CONTRACTS / "chart_overlay_v1.schema.json").read_text())
    assert schema == ChartResponse.model_json_schema(mode="serialization")
    example = ChartResponse.model_validate_json((CONTRACTS / "chart_overlay_v1.example.json").read_text())
    assert example.data.version == "veto.chart-overlay.v1"
    assert example.environment == "SIMULATION"
    req = ChartRequest.model_validate(demonstration())
    packet = build_packet(req)
    assert packet == build_packet(req)
    assert render(client, demonstration()) == packet.model_dump(mode="json")
    assert example.data.scenario == packet.scenario
    assert example.data.candles == packet.candles


def test_trusted_decision_is_bound_to_chart_and_does_not_override_veto(monkeypatch):
    from dataclasses import replace
    from datetime import UTC, datetime

    from veto_intelligence.decision_object import Direction, TradeProposal, build_structured_decision
    from veto_intelligence.hierarchical_kill_switch import KillSwitchState
    from veto_intelligence.quant_v3.chart import DecisionBinding
    from veto_intelligence.quant_v3.risk import Evidence

    monkeypatch.setenv("DATA_LICENSE_MODE", "INTERNAL")
    req = ChartRequest.model_validate(demonstration())
    plan = req.scenario.plan
    now = datetime.fromtimestamp(T / 1000, UTC)
    decision = build_structured_decision(
        proposal=TradeProposal(plan.instrument, Direction.LONG, 67520, 67320, 68020, 6752, 15000, "1h"),
        regime_probabilities={"TREND": 75},
        factors=[],
        hard_vetoes=[],
        review_reasons=[],
        risks=[],
        counter_evidence=[],
        conditions=[],
        admission_score=95,
        data_quality_status="GOOD",
        data_quality_score=95,
        model_agreement=90,
        sample_size=100,
        required_sample=100,
        feature_reliability=90,
        portfolio_limit_breached=False,
        event_risk={},
        execution_analysis={},
        portfolio_effect={},
        data_quality={},
        model_version="synthetic-v1",
        calculation_version="1",
        evidence=[],
        now=now,
    )
    ev = Evidence(
        T,
        T - 1,
        "account",
        "strategy",
        "binance",
        plan,
        True,
        True,
        True,
        True,
        True,
        KillSwitchState(asset_switches=frozenset({"BTC"})),
    )
    binding = DecisionBinding("4h", ev, decision)
    packet = build_packet(req, binding=binding)
    layer = packet.scenario
    assert layer.decision.decision_id == decision.decision_id
    assert layer.source == "ORACLE_PROPOSAL" and layer.oracle == "ENTER"
    assert layer.decision.horizon == "1h" and packet.context.timeframe == "4h"
    assert layer.sentinel == "VETO" and not layer.execution_authorized
    assert layer.invalidation == "67320" and layer.trigger == "67520"
    with pytest.raises(ValueError):
        build_packet(req, binding=replace(binding, timeframe="5m"))
    with pytest.raises(ValueError):
        build_packet(req, binding=replace(binding, evidence=replace(ev, as_of_ms=T + 1)))
    expired = replace(decision, expires_at=now)
    stale = build_packet(req, binding=replace(binding, decision=expired)).scenario
    assert stale.decision is None and stale.oracle == "DECISION_UNAVAILABLE"
    assert stale.source == "SIMULATION_PLAN" and stale.sentinel == "VETO"


def test_deribit_poll_resamples_only_native_hours():
    import asyncio

    import httpx

    from veto_intelligence.quant_v3.feeds import poll

    def handler(request):
        assert request.url.params["resolution"] == "60"
        rows = {
            "ticks": [T - i * HOUR for i in (4, 3, 2, 1)],
            "open": [50] * 4,
            "high": [60] * 4,
            "low": [45] * 4,
            "close": [55] * 4,
            "volume": [3] * 4,
        }
        return httpx.Response(200, json={"result": {"status": "ok", **rows}})

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            return await poll(
                ExchangeAdapter("deribit", "BTC", "4h"), client, now=lambda: T, candles_only=True
            )

    with pytest.MonkeyPatch.context() as env:
        env.setenv("DATA_LICENSE_MODE", "INTERNAL")
        bars, errors = asyncio.run(run())
    assert not errors and len(bars) == 1 and bars[0].values["volume_base"] == 12
