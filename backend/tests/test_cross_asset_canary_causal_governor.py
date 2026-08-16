from app.services.cross_asset_canary_causal_attribution import CausalAttributionResult, CausalAttributionState
from app.services.cross_asset_canary_parallel_trends import ParallelTrendsResult, ParallelTrendsState
from app.services.cross_asset_canary_causal_governor import CausalGovernorAction, govern_causal_canary


def attr(state):
    return CausalAttributionResult(state, 0, 1, 1, 0, 0, 4, 4, state.value)


def trends(state):
    return ParallelTrendsResult(state, 0, 0, 0, 4, state.value)


def test_improved_with_parallel_trends_can_advance_without_raising_cap():
    d = govern_causal_canary(attr(CausalAttributionState.IMPROVED), trends(ParallelTrendsState.PASS), upstream_size_cap=0.03)
    assert d.action == CausalGovernorAction.ADVANCE_OK
    assert d.size_cap == 0.03


def test_nonparallel_pretrend_forces_rollback_even_if_did_is_good():
    d = govern_causal_canary(attr(CausalAttributionState.IMPROVED), trends(ParallelTrendsState.FAIL), upstream_size_cap=0.05)
    assert d.action == CausalGovernorAction.ROLLBACK
    assert d.size_cap == 0


def test_watch_pretrend_holds_tiny_cap():
    d = govern_causal_canary(attr(CausalAttributionState.IMPROVED), trends(ParallelTrendsState.WATCH), upstream_size_cap=0.05)
    assert d.action == CausalGovernorAction.HOLD
    assert d.size_cap == 0.01


def test_insufficient_parallel_trend_blocks():
    d = govern_causal_canary(attr(CausalAttributionState.IMPROVED), trends(ParallelTrendsState.INSUFFICIENT), upstream_size_cap=0.05)
    assert d.action == CausalGovernorAction.BLOCK
    assert d.size_cap == 0
