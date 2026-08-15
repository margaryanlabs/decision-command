from decimal import Decimal

from veto_intelligence.causality_aware_fragmentation import apply_lead_lag_causality
from veto_intelligence.cross_venue_lead_lag import VenueLeadLagAssessment
from veto_intelligence.cross_venue_shock_fragmentation import ShockFragmentationAssessment, VenueFragmentationAssessment
from veto_intelligence.leadership_regime_shift import (
    LeadershipRegimeAssessment,
    LeadershipWindow,
    assess_leadership_regime_shift,
)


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


def regime(state: str, retention: str, weight: str):
    return LeadershipRegimeAssessment(
        state,
        Decimal("0.7"),
        Decimal("0.1"),
        Decimal(retention),
        Decimal(weight),
        state.lower(),
    )


def leadership_windows(lead: str, lag: str = "0.10", confidence: str = "0.90", n: int = 12):
    return [LeadershipWindow(Decimal(lead), Decimal(lag), Decimal(confidence)) for _ in range(n)]


def test_leadership_regime_is_stable_when_fresh_windows_confirm_prior():
    result = assess_leadership_regime_shift(
        leadership_windows("0.80"),
        leadership_windows("0.75", n=6),
    )
    assert result.state == "STABLE"
    assert result.trusted_prior_weight >= Decimal("0.50")


def test_leadership_regime_decays_when_fresh_lead_score_erodes():
    result = assess_leadership_regime_shift(
        leadership_windows("0.80"),
        leadership_windows("0.45", n=6),
    )
    assert result.state == "DECAYING"
    assert Decimal("0") < result.trusted_prior_weight <= Decimal("0.50")


def test_leadership_role_reversal_revokes_prior():
    result = assess_leadership_regime_shift(
        leadership_windows("0.80"),
        leadership_windows("0.20", lag="0.65", n=6),
    )
    assert result.state == "SHIFTED"
    assert result.trusted_prior_weight == Decimal("0")


def test_divergent_but_supported_leader_is_retained_as_watch():
    result = apply_lead_lag_causality(frag("venue price is detached from cross-venue consensus"), [leader()])
    states = {v.exchange: v.state for v in result.venues}
    assert states["BINANCE"] == "WATCH"
    assert result.state == "WATCH"


def test_stable_fresh_leader_can_soften_only_to_watch():
    result = apply_lead_lag_causality(
        frag("venue price is detached from cross-venue consensus"),
        [leader()],
        leadership_regimes={"BINANCE": regime("STABLE", "0.90", "0.90")},
    )
    states = {v.exchange: v.state for v in result.venues}
    assert states["BINANCE"] == "WATCH"
    assert "BINANCE" in result.leader_exchanges


def test_decaying_leadership_prior_cannot_rescue_excluded_venue():
    result = apply_lead_lag_causality(
        frag("venue price is detached from cross-venue consensus"),
        [leader()],
        leadership_regimes={"BINANCE": regime("DECAYING", "0.50", "0.50")},
    )
    states = {v.exchange: v.state for v in result.venues}
    assert states["BINANCE"] == "EXCLUDE"
    assert result.state == "FRAGMENTED"


def test_shifted_leadership_prior_is_fully_revoked():
    result = apply_lead_lag_causality(
        frag("venue price is detached from cross-venue consensus"),
        [leader()],
        leadership_regimes={"BINANCE": regime("SHIFTED", "0.20", "0")},
    )
    states = {v.exchange: v.state for v in result.venues}
    assert states["BINANCE"] == "EXCLUDE"
    assert result.leader_exchanges == ()


def test_hard_stale_exclusion_cannot_be_overridden_by_leader_evidence():
    result = apply_lead_lag_causality(
        frag("book is stale beyond hard limit; venue price is detached from cross-venue consensus"),
        [leader()],
        leadership_regimes={"BINANCE": regime("STABLE", "1.00", "1.00")},
    )
    states = {v.exchange: v.state for v in result.venues}
    assert states["BINANCE"] == "EXCLUDE"
    assert result.state == "FRAGMENTED"
