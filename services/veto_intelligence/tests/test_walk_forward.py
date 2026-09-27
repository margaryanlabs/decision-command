from veto_intelligence.edge_validation import ReplayObservation
from veto_intelligence.walk_forward import WalkForwardPolicy, qualify_walk_forward


def _rows(n: int, ret: float = 8.0):
    out = []
    regimes = ["TREND", "RANGE", "HIGH_VOL", "LOW_VOL"]
    for i in range(n):
        decision = "ENTER_LONG" if i % 3 else "VETO"
        forward = ret if decision == "ENTER_LONG" else -6.0
        out.append(ReplayObservation(decision, forward, 78.0, 0.72, 1.0, regimes[i % len(regimes)]))
    return out


def test_watch_when_windows_insufficient():
    q = qualify_walk_forward(_rows(40), WalkForwardPolicy(window_size=30, step_size=15, min_windows=3, min_regime_samples=5))
    assert q.verdict == "WATCH"
    assert "INSUFFICIENT_WALK_FORWARD_WINDOWS" in q.reasons


def test_disqualifies_persistently_negative_windows():
    rows = []
    for i in range(120):
        rows.append(ReplayObservation("ENTER_LONG", -8.0, 70.0, 0.7, 1.0, "TREND"))
    q = qualify_walk_forward(rows, WalkForwardPolicy(window_size=40, step_size=20, min_windows=3, min_regime_samples=10))
    assert q.verdict == "DISQUALIFIED"
    assert "NON_POSITIVE_OOS_EXPECTANCY" in q.reasons


def test_wait_only_history_is_watch_not_disqualified():
    rows = [
        ReplayObservation("WAIT", 3.0 if i % 2 else -2.0, 50.0, 0.4, 0.5, "RANGE")
        for i in range(500)
    ]
    q = qualify_walk_forward(
        rows,
        WalkForwardPolicy(window_size=120, step_size=40, min_windows=3),
    )
    assert q.verdict == "WATCH"
    assert "INSUFFICIENT_ENTER_SAMPLE" in q.reasons


def test_tiny_enter_sample_is_watch_even_with_many_windows():
    rows = [
        ReplayObservation("WAIT", 1.0, 50.0, 0.4, 0.5, "RANGE")
        for _ in range(470)
    ] + [
        ReplayObservation("ENTER_LONG", 12.0, 80.0, 0.8, 1.0, "TREND")
        for _ in range(30)
    ]
    q = qualify_walk_forward(
        rows,
        WalkForwardPolicy(window_size=120, step_size=40, min_windows=3),
    )
    assert q.verdict == "WATCH"
    assert "INSUFFICIENT_ENTER_SAMPLE" in q.reasons
