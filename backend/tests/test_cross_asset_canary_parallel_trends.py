from app.services.cross_asset_canary_causal_attribution import CohortPeriodObservation
from app.services.cross_asset_canary_parallel_trends import ParallelTrendsState, assess_parallel_trends


def row(window, cohort, edge):
    return CohortPeriodObservation(window, "NORMAL", "BTC:NORMAL", cohort, "PRE", edge, 1.0, 1.0, f"p-{window}-{cohort}")


def test_parallel_pre_trends_pass():
    rows = []
    for i in range(4):
        rows += [row(f"w{i}", "CONTROL", float(i)), row(f"w{i}", "CANARY", float(i) + 1.0)]
    result = assess_parallel_trends(rows)
    assert result.state == ParallelTrendsState.PASS


def test_diverging_pre_trends_fail():
    rows = []
    for i in range(4):
        rows += [row(f"w{i}", "CONTROL", float(i)), row(f"w{i}", "CANARY", float(i) * 2.0)]
    result = assess_parallel_trends(rows)
    assert result.state == ParallelTrendsState.FAIL


def test_insufficient_pre_windows_fail_closed():
    rows = [row("w1", "CONTROL", 1), row("w1", "CANARY", 1)]
    assert assess_parallel_trends(rows).state == ParallelTrendsState.INSUFFICIENT


def test_duplicate_pre_observation_is_contaminated():
    rows = []
    for i in range(4):
        rows += [row(f"w{i}", "CONTROL", float(i)), row(f"w{i}", "CANARY", float(i) + 1.0)]
    rows.append(rows[0])
    assert assess_parallel_trends(rows).state == ParallelTrendsState.CONTAMINATED
