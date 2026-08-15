from decimal import Decimal

from veto_intelligence.shadow_experiment_scheduler import (
    EpisodeContext,
    ExperimentCandidate,
    assign_episode,
)


def test_assignment_is_deterministic():
    ep = EpisodeContext("fam", "episode-1", "BTC|TREND|HIGH|DEEP|US")
    candidates = [ExperimentCandidate("c1", Decimal("0.10"))]
    a = assign_episode(ep, candidates)
    b = assign_episode(ep, candidates)
    assert a == b


def test_closed_family_never_routes_challenger():
    ep = EpisodeContext("fam", "episode-2", "BTC|TREND|HIGH|DEEP|US")
    out = assign_episode(ep, [ExperimentCandidate("c1", Decimal("0.10"))], family_closed=True)
    assert out.assignment == "CLOSED"
    assert out.challenger_id is None


def test_total_exploration_is_bounded():
    ep = EpisodeContext("fam", "episode-3", "BTC|TREND|HIGH|DEEP|US")
    candidates = [
        ExperimentCandidate("c1", Decimal("0.10")),
        ExperimentCandidate("c2", Decimal("0.10")),
        ExperimentCandidate("c3", Decimal("0.10")),
    ]
    out = assign_episode(ep, candidates)
    assert out.assignment in {"INCUMBENT_ONLY", "PAIRED"}


def test_no_active_challenger_defaults_to_control():
    ep = EpisodeContext("fam", "episode-4", "BTC|TREND|HIGH|DEEP|US")
    out = assign_episode(ep, [ExperimentCandidate("c1", Decimal("0"))])
    assert out.assignment == "INCUMBENT_ONLY"
