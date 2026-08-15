from decimal import Decimal

from veto_intelligence.temporal_robustness import TemporalEpisode, assess_temporal_robustness


def make(period: str, value: str, n: int = 30):
    return [TemporalEpisode(period, Decimal(value)) for _ in range(n)]


def test_stable_across_periods_passes():
    episodes = make("w1", "2") + make("w2", "1.5") + make("w3", "2.5") + make("w4", "1.8")
    result = assess_temporal_robustness(episodes)
    assert result.decision == "PASS"


def test_edge_dependent_on_one_period_blocks():
    episodes = make("w1", "10") + make("w2", "-1") + make("w3", "-1") + make("w4", "-1")
    result = assess_temporal_robustness(episodes)
    assert result.decision == "BLOCK"


def test_small_number_of_periods_is_watch():
    episodes = make("w1", "2", 60) + make("w2", "2", 60)
    result = assess_temporal_robustness(episodes)
    assert result.decision == "WATCH"
