from datetime import datetime, timezone

from veto_intelligence.live_proof_publisher import (
    CanonicalLiveSnapshot,
    PriorMonitoringState,
    _market_state_publishable,
    _text_array,
    classify_proof_event,
    derive_watch_events,
    resolve_canonical_action,
)

NOW = datetime(2026, 9, 1, 10, 0, tzinfo=timezone.utc)


def row(action: str, *, candidate_action: str = "ENTER_LONG", seconds: int = 0):
    return {
        "event_ts": NOW.replace(second=seconds),
        "action": action,
        "candidate_action": candidate_action,
        "hard_vetoes": [],
        "review_reasons": [],
    }


def snapshot(decision: str = "WAIT", confidence: float = 70.0, summary: str = "WAIT_FOR_CONFIRMATION"):
    return CanonicalLiveSnapshot(
        symbol="BTC",
        observed_at=NOW,
        decision=decision,
        confidence=confidence,
        summary_code=summary,
        reason_codes=(summary,),
        next_trigger="Wait for confirmation",
        evidence_coverage=90.0,
        safety_verdict="CLEAN",
        market_state="READY",
        factor_impacts={"microstructure": 12.0},
        model_context={"authority": "EVIDENCE_ONLY"},
        model_version="admission-v0.2",
        source_long_event_ts=NOW,
        source_short_event_ts=NOW,
        source_reference=f"source:{decision}:{confidence}:{summary}",
    )


def prior(decision: str = "WAIT", confidence: float = 70.0, summary: str = "WAIT_FOR_CONFIRMATION"):
    return PriorMonitoringState(
        source_reference="old",
        decision=decision,
        confidence=confidence,
        summary_code=summary,
        reason_codes=(summary,),
        next_trigger="Wait for confirmation",
        factor_impacts={"microstructure": 12.0},
        proof_slug="btc-old",
    )


def test_live_ignores_candidate_action_and_uses_canonical_action():
    decision, representative, conflict = resolve_canonical_action(
        [row("WAIT", candidate_action="ENTER_LONG")],
        "CLEAN",
    )
    assert decision == "WAIT"
    assert representative is not None
    assert conflict is False


def test_conflicting_canonical_entries_fail_closed_to_wait():
    decision, _, conflict = resolve_canonical_action(
        [row("ENTER_LONG", seconds=1), row("ENTER_SHORT", seconds=2)],
        "CLEAN",
    )
    assert decision == "WAIT"
    assert conflict is True


def test_market_safety_overrides_directional_entry():
    decision, _, conflict = resolve_canonical_action([row("ENTER_LONG")], "VETO")
    assert decision == "VETO"
    assert conflict is False


def test_decision_change_is_a_proof_event():
    assert classify_proof_event(snapshot("ENTER_LONG", 82.0, "ADMISSION_CONFIRMED"), prior()) == "DECISION_CHANGED"


def test_small_confidence_noise_does_not_create_proof_event():
    current = snapshot("WAIT", 72.0)
    old = prior("WAIT", 70.0)
    assert classify_proof_event(current, old) is None


def test_material_confidence_shift_is_recorded():
    current = snapshot("WAIT", 77.0)
    old = prior("WAIT", 70.0)
    assert classify_proof_event(current, old) == "CONFIDENCE_SHIFT"


def test_live_watch_only_publishes_material_factor_changes():
    events = derive_watch_events(
        {"microstructure": 18.0, "liquidity_penalty": 7.0, "macro": 3.0},
        {"microstructure": 10.0, "liquidity_penalty": 15.0, "macro": 1.0},
    )
    codes = {event.event_code for event in events}
    assert "MARKET_STRUCTURE_SUPPORT_UP" in codes
    assert "LIQUIDITY_RISK_EASING" in codes
    assert not any(event.family == "macro" for event in events)


def test_text_array_decodes_asyncpg_jsonb_text_arrays():
    assert _text_array('["VENUE_RECOVERY", "WAIT_FOR_CONSENSUS"]') == (
        "VENUE_RECOVERY",
        "WAIT_FOR_CONSENSUS",
    )


def test_text_array_fails_closed_for_malformed_or_non_text_json():
    assert _text_array("not-json") == ()
    assert _text_array('["GOOD", 42, null]') == ("GOOD",)


def test_no_data_is_publishable_even_when_quality_is_invalid():
    assert _market_state_publishable("NO_DATA", "GOOD") is True
    assert _market_state_publishable("NO_DATA", "DEGRADED") is True
    assert _market_state_publishable("NO_DATA", "INVALID") is True


def test_invalid_quality_cannot_publish_non_no_data_states():
    assert _market_state_publishable("READY", "INVALID") is False
    assert _market_state_publishable("WAIT", "INVALID") is False


def test_proof_partial_db_error_propagates_without_replacing_missing_evidence(monkeypatch):
    import asyncio
    import pytest
    from veto_intelligence import live_proof_publisher as module

    attempted = []

    async def mocked(pool, symbol):
        attempted.append(symbol)
        if symbol == "ETH":
            raise TimeoutError("DB overloaded")
        return None

    monkeypatch.setattr(module, "publish_symbol_snapshot", mocked)
    with pytest.raises(RuntimeError, match="LIVE_PROOF_PARTIAL_FAILURE: 1/2"):
        asyncio.run(module.publish_live_proof_once(object(), ("BTC", "ETH")))
    assert attempted == ["BTC", "ETH"]


def test_absent_proof_not_an_overload_error(monkeypatch):
    import asyncio
    from veto_intelligence import live_proof_publisher as module

    async def mocked(pool, symbol):
        return None

    monkeypatch.setattr(module, "publish_symbol_snapshot", mocked)
    assert asyncio.run(module.publish_live_proof_once(object(), ("BTC",))) == ()
