from dataclasses import replace
from decimal import Decimal as D

import pytest
from fastapi.testclient import TestClient

from veto_intelligence.hierarchical_kill_switch import KillSwitchState
from veto_intelligence.quant_v3.api import app
from veto_intelligence.quant_v3.risk import Evidence, Observation, Plan, assess, calculate, guardian, unit_pnl


def plan(**changes):
    data = {
        "instrument": "BTC-USDT:perpetual",
        "venue": "binance",
        "side": "LONG",
        "entry": "67520",
        "stop": "67320",
        "target": "68020",
        "tp1": "67820",
        "tp1_quantity": "0.05",
        "quantity": "0.1",
        "step": "0.001",
        "tick": "0.1",
        "min_notional": "5",
        "entry_fee": "0.0004",
        "exit_fee": "0.0004",
        "slippage": "0",
        "funding_cost_per_unit": "0",
        "risk_budget": "50",
        "max_notional": "30000",
        "available_margin": "15000",
        "leverage": "2",
        "depth_base": "5",
    }
    return Plan(**(data | changes))


def evidence(p):
    return Evidence(
        10000, 9999, "account", "strategy", p.venue, p, True, True, True, True, True, KillSwitchState()
    )


def observe(**changes):
    return Observation(
        **(
            {
                "as_of_ms": 10000,
                "event_ms": 9999,
                "received_ms": 10000,
                "mark": "67720",
                "current_stop": "67320",
                "activation_r": "1",
                "previous_event_ms": 9000,
                "previous_mark": "67719",
            }
            | changes
        )
    )


def test_ai_studio_fixture():
    result = calculate(plan())
    assert result["stop_pnl"] == D("-25.3936")
    assert result["target_pnl"] == D("34.5824")
    assert result["tp1_then_stop_pnl"] == D(5) - D(".0004") * (D(6752) + D(3391) + D(3366))
    assert result["max_quantity"] == D(".196")
    assert result["net_rr"] == pytest.approx(D("34.5824") / D("25.3936"))
    p = plan(quantity=".3", tp1_quantity=".15")
    assert assess(p, evidence=evidence(p))["sentinel"] == "VETO"


@pytest.mark.parametrize(
    "field", ["market_live", "authorized", "reconciled", "protection_confirmed", "portfolio_pass"]
)
def test_server_interlocks_are_independent(field):
    p = plan()
    ok = assess(p, evidence=evidence(p))
    assert ok["sentinel"] == "PASS" and len(ok["interlocks"]) == 7 and not ok["execution_authorized"]
    denied = assess(p, evidence=replace(evidence(p), **{field: False}))
    assert denied["sentinel"] == "VETO" and len(denied["reasons"]) == 1


def test_missing_stale_wrong_plan_and_kill():
    p = plan()
    for ev in (
        None,
        replace(evidence(p), observed_ms=1),
        replace(evidence(p), observed_ms=10001),
        evidence(plan(target="69000")),
    ):
        assert assess(p, evidence=ev)["sentinel"] == "UNAVAILABLE"
    ev = replace(evidence(p), switches=KillSwitchState(venue_switches=frozenset({"binance"})))
    assert assess(p, evidence=ev)["kill_reasons"] == ["VENUE_QUARANTINE:binance"]


@pytest.mark.parametrize(
    "changes",
    [
        {"step": "0"},
        {"stop": "68000"},
        {"quantity": ".1001"},
        {"tp1_quantity": ".1"},
        {"entry_fee": "NaN"},
        {"leverage": True},
        {"risk_budget": "Infinity"},
    ],
)
def test_malformed_plan_is_blocked(changes):
    with pytest.raises(ValueError):
        plan(**changes)


def test_guardian_priority_staleness_and_no_loosen():
    p = plan()
    be = calculate(p)["break_even"]
    assert guardian(p, observe(), be)["alert"] == "NG_BE"
    assert guardian(p, observe(mark="67320"), be)["alert"] == "NG_SL"
    assert guardian(p, observe(current_stop=str(be)), be)["alert"] is None
    assert guardian(p, observe(as_of_ms=20000), be)["state"] == "UNAVAILABLE"
    assert guardian(p, observe(previous_event_ms=9999), be)["state"] == "UNAVAILABLE"


def test_short_guards_and_cost_adjusted_rounding():
    p = plan(
        side="SHORT",
        stop="67720",
        target="67020",
        tp1=None,
        tp1_quantity=None,
        slippage=".0001",
        funding_cost_per_unit="1",
    )
    be = calculate(p)["break_even"]
    assert unit_pnl(p, be) >= 0 > unit_pnl(p, be + p.tick)
    assert (
        guardian(p, observe(current_stop="67720", previous_mark="67321", mark="67320"), be)["alert"]
        == "NG_BE"
    )
    assert guardian(p, observe(current_stop="67720", mark="67721"), be)["alert"] == "NG_SL"


def test_risk_endpoint_cannot_self_authorize(monkeypatch):
    client = TestClient(app)
    monkeypatch.delenv("VETO_QUANT_INTERNAL_TOKEN", raising=False)
    payload = {"plan": plan().model_dump(mode="json"), "observation": observe().model_dump(mode="json")}
    assert client.post("/v3/risk", json=payload).status_code == 403
    monkeypatch.setenv("VETO_QUANT_INTERNAL_TOKEN", "x" * 32)
    client.headers.update({"Authorization": "Bearer " + "x" * 32})
    body = client.post("/v3/risk", json=payload).json()
    assert body["data"]["sentinel"] == "UNAVAILABLE" and body["data"]["guardian"]["alert"] == "NG_BE"
    assert not body["execution_authorized"]
    assert client.post("/v3/risk", json=payload | {"authorized": True}).status_code == 422
    assert (
        client.post("/v3/atlas", json={"assets": ["BTC"], "events": [], "as_of_ms": 10000}).status_code == 200
    )
    assert client.post("/v3/helix", json={}).status_code == 422


@pytest.mark.parametrize("asset", ["BTC", "BTC-USDT:perpetual"])
def test_kill_switch_accepts_base_or_canonical_asset(asset):
    p = plan()
    ev = replace(evidence(p), switches=KillSwitchState(asset_switches=frozenset({asset})))
    assert assess(p, evidence=ev)["sentinel"] == "VETO"


def test_market_reads_disabled_before_network(monkeypatch):
    monkeypatch.setenv("VETO_QUANT_INTERNAL_TOKEN", "x" * 32)
    monkeypatch.delenv("DATA_LICENSE_MODE", raising=False)
    client = TestClient(app)
    response = client.get("/v3/markets/BTC", headers={"Authorization": "Bearer " + "x" * 32})
    assert response.status_code == 403


def test_kill_switch_accumulates_both_aliases_and_shared_reasons_once():
    p = plan()
    switches = KillSwitchState(
        global_switch=True,
        venue_switches=frozenset({"binance"}),
        asset_switches=frozenset({"BTC", p.instrument}),
    )
    result = assess(p, evidence=replace(evidence(p), switches=switches))
    assert result["sentinel"] == "VETO" and not result["interlocks"]["kill_switch"]
    assert len(result["kill_reasons"]) == 4
    assert set(result["kill_reasons"]) == {
        "GLOBAL_KILL_SWITCH",
        "ASSET_KILL_SWITCH:BTC",
        "ASSET_KILL_SWITCH:BTC-USDT:perpetual",
        "VENUE_QUARANTINE:binance",
    }


def test_unavailability_contract_matches_http_and_documentation(monkeypatch):
    from pathlib import Path

    from veto_intelligence.decision_object import DecisionState
    from veto_intelligence.quant_v3.risk import SentinelVerdict

    monkeypatch.setenv("VETO_QUANT_INTERNAL_TOKEN", "a" * 32)
    headers = {"Authorization": "Bearer " + "a" * 32}
    response = TestClient(app).post(
        "/v3/risk", headers=headers, json={"plan": plan().model_dump(mode="json")}
    )
    data = response.json()["data"]
    assert data["oracle"] == DecisionState.UNAVAILABLE.value == "DECISION_UNAVAILABLE"
    assert data["sentinel"] == SentinelVerdict.UNAVAILABLE.value == "UNAVAILABLE"
    doc = (Path(__file__).resolve().parents[1] / "QUANT_V3.md").read_text()
    for field in ("oracle", "sentinel"):
        assert f'`data.{field}` is `"{data[field]}"`' in doc
