import asyncio
from datetime import datetime, timedelta, timezone

import pytest

from veto_intelligence.live_proof_publisher import load_canonical_live_snapshot

NOW = datetime(2026, 9, 1, 12, tzinfo=timezone.utc)


def admission(**changes):
    return dict(symbol="BTC", direction="long", event_ts=NOW - timedelta(seconds=4),
        expires_at=NOW + timedelta(seconds=10), action="ENTER_LONG", candidate_action="ENTER_LONG",
        confidence=.73, score=81, evidence_coverage=1, hard_vetoes=[], review_reasons=[],
        reevaluate_when=["Flow recovers"], model_version="test-v1", factors={"microstructure": 30}) | changes


class ReadModels:
    def __init__(self, rows=None, safety=None, state=None):
        self.rows = [admission()] if rows is None else rows
        self.safety = dict(symbol="BTC", event_ts=NOW - timedelta(seconds=2), safety_score=90,
            verdict="CLEAN", reasons=[], reevaluate_when=[], model_version="safety-v1") | (safety or {})
        self.state = dict(symbol="BTC", event_ts=NOW - timedelta(seconds=1), market_state="READY",
            confidence=.9, data_quality_score=95, data_quality_status="GOOD",
            reasons=[], reevaluate_when=[]) | (state or {})

    async def fetch(self, query, *args):
        return self.rows

    async def fetchrow(self, query, *args):
        return self.safety if "veto_market_safety_latest" in query else self.state

    async def fetchval(self, query, *args):
        return None


def snapshot(**changes):
    return asyncio.run(load_canonical_live_snapshot(ReadModels(**changes), "BTC", now=NOW))


def test_persisted_proof_uses_same_admission_row_and_explicit_scales_as_screen():
    result = snapshot(rows=[admission(direction="short", action="WAIT", confidence=.99, event_ts=NOW),
                            admission()])
    assert result.decision == "ENTER_LONG"
    assert result.confidence == 73
    assert result.evidence_coverage == 1
    assert result.observed_at == NOW - timedelta(seconds=4)


def test_market_wait_does_not_borrow_admission_confidence_or_safety_timestamp():
    result = snapshot(state={"market_state": "WAIT", "reevaluate_when": ["State recovers"]})
    assert result.decision == "WAIT"
    assert result.confidence is None
    assert result.factor_impacts == {}
    assert result.observed_at == NOW - timedelta(seconds=1)
    assert result.next_trigger == "State recovers"


def test_no_data_publishes_fail_closed_instead_of_retaining_stale_decision():
    result = snapshot(state={
        "market_state": "NO_DATA",
        "reasons": ["Runtime state is stabilizing"],
        "reevaluate_when": ["Wait for a confirmed market state"],
    })
    assert result is not None
    assert result.decision == "VETO"
    assert result.summary_code == "MARKET_STATE_NO_DATA"
    assert result.market_state == "NO_DATA"
    assert result.confidence is None
    assert result.factor_impacts == {}
    assert result.reason_codes == ("MARKET_STATE_NO_DATA", "Runtime state is stabilizing")
    assert result.next_trigger == "Wait for a confirmed market state"


def test_no_data_with_invalid_quality_still_publishes_fail_closed():
    result = snapshot(state={
        "market_state": "NO_DATA",
        "data_quality_status": "INVALID",
        "reasons": ["Market data is not trustworthy"],
        "reevaluate_when": ["Wait for trusted market data"],
    })
    assert result is not None
    assert result.decision == "VETO"
    assert result.summary_code == "MARKET_STATE_NO_DATA"
    assert result.confidence is None
    assert result.factor_impacts == {}
    assert result.next_trigger == "Wait for trusted market data"


def test_safety_veto_exists_without_directional_admission():
    result = snapshot(rows=[], safety={"verdict": "VETO"})
    assert result.decision == "VETO"
    assert result.confidence is None
    assert result.observed_at == NOW - timedelta(seconds=2)


def test_conflicting_entries_do_not_generate_false_wait_proof():
    assert snapshot(rows=[admission(), admission(direction="short", action="ENTER_SHORT")]) is None


@pytest.mark.parametrize("changes", [
    {"state": {"data_quality_status": "INVALID"}},
    {"safety": {"event_ts": NOW + timedelta(seconds=5)}},
    {"safety": {"symbol": "ETH"}}, {"rows": [admission(symbol="ETH")]},
    {"rows": [admission(confidence=73)]}, {"rows": [admission(expires_at=NOW)]},
    {"rows": [admission(factors="not-json")]}, {"rows": [admission(factors={"microstructure": float("nan")})]},
])
def test_invalid_published_evidence_cannot_create_a_live_proof(changes):
    assert snapshot(**changes) is None


def test_latest_invalid_row_does_not_fall_back_to_old_entry():
    assert snapshot(rows=[admission(event_ts=NOW, expires_at=NOW), admission()]) is None
