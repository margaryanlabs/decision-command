from veto_intelligence.cross_asset_canary_cohort_comparison import (
    CohortObservation,
    CohortVerdict,
    compare_parallel_cohorts,
)
from veto_intelligence.cross_asset_canary_cohort_gate import CohortGateAction, gate_canary_with_control


def _rows(canary_edge=3.0, control_edge=1.0, canary_cost=1.0, control_cost=1.0, canary_loss=1.0, control_loss=1.0):
    rows = []
    for i in range(6):
        rows.append(CohortObservation(f"c-{i}", f"w-{i}", "CONTROL", control_edge, control_cost, control_loss, "FOMC", "BTC/FOMC"))
        rows.append(CohortObservation(f"n-{i}", f"w-{i}", "CANARY", canary_edge, canary_cost, canary_loss, "FOMC", "BTC/FOMC"))
    return rows


def test_parallel_canary_improvement_survives_common_market_window():
    result = compare_parallel_cohorts(_rows())
    assert result.verdict == CohortVerdict.IMPROVED
    assert result.incremental_edge_bps == 2.0


def test_canary_cost_overrun_degrades_even_with_edge():
    result = compare_parallel_cohorts(_rows(canary_edge=4.0, canary_cost=3.0))
    assert result.verdict == CohortVerdict.DEGRADED


def test_canary_loss_overrun_degrades():
    result = compare_parallel_cohorts(_rows(canary_edge=4.0, canary_loss=4.0))
    assert result.verdict == CohortVerdict.DEGRADED


def test_unpaired_windows_fail_closed():
    rows = _rows()[:8]
    result = compare_parallel_cohorts(rows)
    assert result.verdict == CohortVerdict.INSUFFICIENT


def test_duplicate_episode_ids_are_contaminated():
    rows = _rows()
    rows.append(rows[0])
    result = compare_parallel_cohorts(rows)
    assert result.verdict == CohortVerdict.CONTAMINATED


def test_gate_never_raises_upstream_cap():
    result = compare_parallel_cohorts(_rows())
    decision = gate_canary_with_control(result, upstream_size_multiplier=0.03)
    assert decision.action == CohortGateAction.ADVANCE_OK
    assert decision.size_multiplier == 0.03


def test_degraded_canary_rolls_back():
    result = compare_parallel_cohorts(_rows(canary_edge=-1.0))
    decision = gate_canary_with_control(result, upstream_size_multiplier=0.05)
    assert decision.action == CohortGateAction.ROLLBACK
    assert decision.size_multiplier == 0.0
