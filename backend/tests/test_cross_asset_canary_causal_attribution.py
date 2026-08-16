from app.services.cross_asset_canary_causal_attribution import (
    CohortPeriodObservation,
    CausalAttributionState,
    assess_canary_causal_attribution,
)
from app.services.cross_asset_canary_causal_gate import CausalCanaryAction, decide_causal_canary_rollout


def obs(window, cohort, period, edge, cost=1.0, loss=1.0):
    return CohortPeriodObservation(window, "NORMAL", "BTC:NORMAL", cohort, period, edge, cost, loss, f"p-{window}-{cohort}-{period}")


def paired_period(period, control_edges, canary_edges, cost_delta=0.0, loss_delta=0.0):
    rows = []
    for i, (c, t) in enumerate(zip(control_edges, canary_edges), start=1):
        rows.append(obs(f"{period}-{i}", "CONTROL", period, c, 1.0, 1.0))
        rows.append(obs(f"{period}-{i}", "CANARY", period, t, 1.0 + cost_delta, 1.0 + loss_delta))
    return rows


def test_did_detects_real_post_change_improvement():
    rows = paired_period("PRE", [1, 1, 1, 1], [2, 2, 2, 2])
    rows += paired_period("POST", [1, 1, 1, 1], [3, 3, 3, 3])
    result = assess_canary_causal_attribution(rows)
    assert result.state == CausalAttributionState.IMPROVED
    assert result.pre_gap_bps == 1
    assert result.post_gap_bps == 2
    assert result.did_edge_bps == 1
    decision = decide_causal_canary_rollout(result, upstream_size_cap=0.03)
    assert decision.action == CausalCanaryAction.ADVANCE_OK
    assert decision.size_cap == 0.03


def test_preexisting_canary_advantage_is_not_mistaken_for_change_effect():
    rows = paired_period("PRE", [1, 1, 1, 1], [3, 3, 3, 3])
    rows += paired_period("POST", [1, 1, 1, 1], [3.2, 3.2, 3.2, 3.2])
    result = assess_canary_causal_attribution(rows)
    assert result.state == CausalAttributionState.NEUTRAL


def test_relative_cost_deterioration_rolls_back():
    rows = paired_period("PRE", [1, 1, 1, 1], [1, 1, 1, 1])
    rows += paired_period("POST", [1, 1, 1, 1], [3, 3, 3, 3], cost_delta=2.0)
    result = assess_canary_causal_attribution(rows)
    assert result.state == CausalAttributionState.DEGRADED
    assert decide_causal_canary_rollout(result, upstream_size_cap=0.05).action == CausalCanaryAction.ROLLBACK


def test_missing_pre_period_fails_closed():
    rows = paired_period("POST", [1, 1, 1, 1], [3, 3, 3, 3])
    result = assess_canary_causal_attribution(rows)
    assert result.state == CausalAttributionState.INSUFFICIENT
    assert decide_causal_canary_rollout(result, upstream_size_cap=0.05).size_cap == 0


def test_duplicate_cohort_period_observation_is_contaminated():
    rows = paired_period("PRE", [1, 1, 1, 1], [2, 2, 2, 2])
    rows += paired_period("POST", [1, 1, 1, 1], [3, 3, 3, 3])
    rows.append(rows[0])
    result = assess_canary_causal_attribution(rows)
    assert result.state == CausalAttributionState.CONTAMINATED
    assert decide_causal_canary_rollout(result, upstream_size_cap=0.05).action == CausalCanaryAction.ROLLBACK
