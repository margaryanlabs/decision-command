from decimal import Decimal

from veto_intelligence.cross_asset_conditional_residuals import (
    ConditionalResidualSample,
    ResidualCondition,
    fit_conditional_residual_distribution,
)
from veto_intelligence.cross_asset_residual_distribution import ResidualMoveSample


def cond(event="NORMAL", vol="NORMAL", liq="NORMAL", session="US", impulse="MEDIUM"):
    return ResidualCondition(event, vol, liq, session, impulse)


def outcome(value="5", continued=True, reversed=False):
    return ResidualMoveSample(Decimal(value), continued, reversed)


def test_exact_slice_is_preferred_when_well_sampled():
    target = cond("FOMC", "HIGH", "THIN", "US", "LARGE")
    samples = [ConditionalResidualSample(target, outcome(str(4 + i % 3))) for i in range(30)]
    samples += [ConditionalResidualSample(cond(), outcome("20")) for _ in range(50)]
    fitted = fit_conditional_residual_distribution("DXY", "BTC", samples, condition=target)
    assert fitted.selected_scope == "EXACT"
    assert fitted.exact_sample_size == 30
    assert fitted.distribution.p50_bps < Decimal("10")


def test_sparse_exact_slice_backs_off_with_penalty():
    target = cond("FOMC", "HIGH", "THIN", "US", "LARGE")
    samples = [ConditionalResidualSample(target, outcome("6")) for _ in range(8)]
    # Same event/vol/liquidity/session but mixed impulse gives enough evidence at depth 1.
    samples += [ConditionalResidualSample(cond("FOMC", "HIGH", "THIN", "US", "MEDIUM"), outcome("5")) for _ in range(40)]
    fitted = fit_conditional_residual_distribution("DXY", "BTC", samples, condition=target)
    assert fitted.selected_scope == "DROP_IMPULSE"
    assert fitted.backoff_depth == 1
    assert fitted.confidence_penalty == Decimal("0.85")
    assert fitted.selected_sample_size >= 32


def test_event_identity_is_preserved_before_global_backoff():
    target = cond("CPI", "EXTREME", "THIN", "US", "EXTREME")
    samples = [ConditionalResidualSample(cond("CPI", "NORMAL", "NORMAL", "ASIA", "SMALL"), outcome("3")) for _ in range(40)]
    samples += [ConditionalResidualSample(cond("NORMAL", "EXTREME", "THIN", "US", "EXTREME"), outcome("30")) for _ in range(100)]
    fitted = fit_conditional_residual_distribution("DXY", "BTC", samples, condition=target)
    assert fitted.selected_scope == "EVENT_ONLY"
    assert fitted.distribution.p50_bps < Decimal("10")


def test_no_evidence_remains_low_confidence_instead_of_inventing_precision():
    target = cond("LIQUIDATION_CASCADE", "EXTREME", "THIN", "US", "EXTREME")
    fitted = fit_conditional_residual_distribution("BTC", "ETH", [], condition=target)
    assert fitted.selected_sample_size == 0
    assert fitted.distribution.confidence == 0
