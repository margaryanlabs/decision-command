from decimal import Decimal

from veto_intelligence.leadership_fragmentation_override import apply_leadership_fragmentation_override
from veto_intelligence.leadership_regime_shift import (
    LeadershipRegimeAssessment,
    LeadershipWindow,
    assess_leadership_regime_shift,
)


def windows(lead: str, lag: str = "0.10", confidence: str = "0.90", n: int = 12):
    return [LeadershipWindow(Decimal(lead), Decimal(lag), Decimal(confidence)) for _ in range(n)]


def test_stable_leadership_retains_prior():
    result = assess_leadership_regime_shift(windows("0.80"), windows("0.75", n=6))
    assert result.state == "STABLE"
    assert result.trusted_prior_weight >= Decimal("0.50")


def test_decaying_leadership_is_discounted():
    result = assess_leadership_regime_shift(windows("0.80"), windows("0.45", n=6))
    assert result.state == "DECAYING"
    assert Decimal("0") < result.trusted_prior_weight <= Decimal("0.50")


def test_role_reversal_marks_shifted():
    result = assess_leadership_regime_shift(windows("0.80"), windows("0.20", lag="0.65", n=6))
    assert result.state == "SHIFTED"
    assert result.trusted_prior_weight == Decimal("0")


def test_stable_leader_can_only_soften_divergence_to_watch():
    leadership = LeadershipRegimeAssessment("STABLE", Decimal("0.7"), Decimal("0.1"), Decimal("0.9"), Decimal("0.9"), "stable")
    decision = apply_leadership_fragmentation_override(
        original_state="EXCLUDE",
        exclusion_reason="venue price is detached from cross-venue consensus",
        is_price_discovery_leader=True,
        leadership=leadership,
    )
    assert decision.state == "WATCH"


def test_shifted_leader_cannot_rescue_divergence():
    leadership = LeadershipRegimeAssessment("SHIFTED", Decimal("0.1"), Decimal("0.7"), Decimal("0.1"), Decimal("0"), "shifted")
    decision = apply_leadership_fragmentation_override(
        original_state="EXCLUDE",
        exclusion_reason="venue price is detached from cross-venue consensus",
        is_price_discovery_leader=True,
        leadership=leadership,
    )
    assert decision.state == "EXCLUDE"


def test_hard_stale_failure_cannot_be_rescued_even_by_stable_leader():
    leadership = LeadershipRegimeAssessment("STABLE", Decimal("0.8"), Decimal("0.1"), Decimal("1"), Decimal("1"), "stable")
    decision = apply_leadership_fragmentation_override(
        original_state="EXCLUDE",
        exclusion_reason="book is stale beyond hard limit; venue price is detached from cross-venue consensus",
        is_price_discovery_leader=True,
        leadership=leadership,
    )
    assert decision.state == "EXCLUDE"
    assert decision.prior_weight == Decimal("0")
