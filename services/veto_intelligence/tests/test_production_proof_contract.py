from datetime import datetime, timezone
from decimal import Decimal

import pytest

from veto_intelligence.admission_replay import AdmissionSnapshot, to_replay_observation
from veto_intelligence.edge_validation import ReplayObservation, validate_edge
from veto_intelligence.proof_pipeline import qualification_provenance


def snapshot(symbol="BTC", at="2026-09-05T12:00:00+00:00", **changes):
    values = dict(symbol=symbol, event_ts=at, model_version="admission-v0.2", decision="WAIT",
                  score=Decimal("42.3"), confidence=Decimal("0.31"),
                  estimated_cost_bps=Decimal("1.2"), regime="RANGE",
                  forward_return_bps=Decimal("-3.5"))
    return AdmissionSnapshot(**(values | changes))


def test_actual_postgres_numeric_contract_does_not_break_proof_math():
    observed = snapshot(at=datetime(2026, 9, 5, 12, tzinfo=timezone.utc))
    report = validate_edge([to_replay_observation(observed)])
    assert report.wait_mean_abs_move_bps == 3.5
    assert type(observed.score) is float
    assert observed.event_ts.endswith("+00:00")


@pytest.mark.parametrize("field", ["score", "confidence", "estimated_cost_bps", "forward_return_bps"])
def test_nonfinite_database_evidence_is_rejected(field):
    with pytest.raises(ValueError):
        snapshot(**{field: Decimal("NaN")})


def test_veto_attribution_respects_original_direction_and_omits_unknown():
    rows = [ReplayObservation("VETO", -10, 30, .3, 1, candidate_direction="short"),
            ReplayObservation("VETO", -10, 30, .3, 1, candidate_direction="long"),
            ReplayObservation("VETO", -999, 30, .3)]
    report = validate_edge(rows)
    assert report.false_veto_rate == .5
    assert report.veto_loss_avoidance_rate == .5
    assert report.veto_count == 3
    assert validate_edge(rows[-1:]).false_veto_rate is None


def test_proof_has_actual_window_universe_and_reproducible_dataset_digest():
    rows = [snapshot("ETH", "2026-09-05T12:01:00+00:00"), snapshot()]
    a = qualification_provenance(rows, horizon_seconds=300, max_delay_seconds=60)
    b = qualification_provenance(reversed(rows), horizon_seconds=300, max_delay_seconds=60)
    assert a["dataset_sha256"] == b["dataset_sha256"]
    assert a["symbols"] == ["BTC", "ETH"]
    assert a["start_ts"] == "2026-09-05T12:00:00+00:00"
    assert a["end_ts"] == "2026-09-05T12:01:00+00:00"
    assert a["execution_enabled"] is False
    assert a["limitations"]
