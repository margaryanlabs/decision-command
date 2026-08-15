from decimal import Decimal

from veto_intelligence.component_policy_attribution import ComponentEpisode, attribute_policy_decay
from veto_intelligence.component_challenger_generator import generate_component_challenger
from veto_intelligence.offline_policy_optimizer import PolicyCandidate


def incumbent():
    return PolicyCandidate("base", Decimal("0.70"), Decimal("1"), Decimal("1"), Decimal("1"))


def test_size_component_can_be_isolated():
    episodes = [ComponentEpisode(Decimal("-4"), Decimal("0"), half_size_return_bps=Decimal("-1")) for _ in range(60)]
    result = attribute_policy_decay(episodes)
    assert result.component == "SIZE"
    challenger = generate_component_challenger(incumbent(), result)
    assert challenger.changed_component == "SIZE"
    assert challenger.candidate is not None
    assert challenger.candidate.size_multiplier == Decimal("0.5")
    assert challenger.shadow_allocation_cap == Decimal("0.10")


def test_ambiguous_components_refuse_mutation():
    episodes = [ComponentEpisode(Decimal("-5"), Decimal("0"), half_size_return_bps=Decimal("0")) for _ in range(60)]
    result = attribute_policy_decay(episodes)
    assert result.component == "UNKNOWN"
    challenger = generate_component_challenger(incumbent(), result)
    assert challenger.candidate is None


def test_insufficient_sample_refuses_attribution():
    result = attribute_policy_decay([ComponentEpisode(Decimal("-2"), Decimal("0")) for _ in range(10)])
    assert result.component == "UNKNOWN"


def test_venue_attribution_does_not_mutate_strategy_policy():
    episodes = [ComponentEpisode(Decimal("-3"), Decimal("-3"), alternate_venue_return_bps=Decimal("2")) for _ in range(60)]
    result = attribute_policy_decay(episodes)
    assert result.component == "VENUE"
    challenger = generate_component_challenger(incumbent(), result)
    assert challenger.candidate is None
    assert challenger.changed_component == "VENUE"
