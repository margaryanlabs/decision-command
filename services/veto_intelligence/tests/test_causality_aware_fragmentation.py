from decimal import Decimal

from veto_intelligence.causality_aware_fragmentation import apply_lead_lag_causality
from veto_intelligence.cross_venue_lead_lag import VenueLeadLagAssessment
from veto_intelligence.cross_venue_shock_fragmentation import ShockFragmentationAssessment, VenueFragmentationAssessment


def frag(reason: str):
    return ShockFragmentationAssessment(
        "WATCH",
        Decimal("100"),
        Decimal("35"),
        (
            VenueFragmentationAssessment("BINANCE", "EXCLUDE", Decimal("35"), Decimal("5"), 50, reason),
            VenueFragmentationAssessment("OKX", "ELIGIBLE", Decimal("2"), Decimal("3"), 50, "venue aligned with shock consensus"),
        ),
        "cross-venue divergence exists",
    )


def leader():
    return VenueLeadLagAssessment("BINANCE", "LEADER", Decimal("0.8"), Decimal("0.2"), 1, Decimal("0.9"), "leader")


def test_divergent_but_supported_leader_is_retained_as_watch():
    result = apply_lead_lag_causality(frag("venue price is detached from cross-venue consensus"), [leader()])
    states = {v.exchange: v.state for v in result.venues}
    assert states["BINANCE"] == "WATCH"
    assert result.state == "WATCH"


def test_hard_stale_exclusion_cannot_be_overridden_by_leader_evidence():
    result = apply_lead_lag_causality(frag("book is stale beyond hard limit; venue price is detached from cross-venue consensus"), [leader()])
    states = {v.exchange: v.state for v in result.venues}
    assert states["BINANCE"] == "EXCLUDE"
    assert result.state == "FRAGMENTED"
