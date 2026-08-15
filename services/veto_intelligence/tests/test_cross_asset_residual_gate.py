from decimal import Decimal

from veto_intelligence.cross_asset_multihop_gate import MultiHopAdmissionDecision
from veto_intelligence.cross_asset_residual_distribution import ResidualEdgeAssessment
from veto_intelligence.cross_asset_residual_gate import assess_residual_admission


def residual(state, size, p50="5", p10="1", net50="4", net10="0"):
    return ResidualEdgeAssessment(
        state,
        Decimal(p50),
        Decimal(p10),
        Decimal("1"),
        Decimal(net50),
        Decimal(net10),
        Decimal("0.70"),
        Decimal("0.15"),
        Decimal(size),
        state.lower(),
    )


def test_base_no_trade_cannot_be_overridden():
    decision = assess_residual_admission(
        MultiHopAdmissionDecision("NO_TRADE", Decimal("0"), "path closed"),
        residual("ROBUST", "1"),
    )
    assert decision.action == "NO_TRADE"


def test_adverse_distribution_blocks_open_path():
    decision = assess_residual_admission(
        MultiHopAdmissionDecision("ALLOW", Decimal("0.8"), "path open"),
        residual("ADVERSE", "0", net50="-1", net10="-4"),
    )
    assert decision.action == "NO_TRADE"
    assert decision.size_multiplier == 0


def test_thin_distribution_reduces_size():
    decision = assess_residual_admission(
        MultiHopAdmissionDecision("ALLOW", Decimal("0.8"), "path open"),
        residual("THIN", "0.25"),
    )
    assert decision.action == "REDUCE"
    assert decision.size_multiplier == Decimal("0.25")


def test_stricter_base_cap_wins():
    decision = assess_residual_admission(
        MultiHopAdmissionDecision("REDUCE", Decimal("0.20"), "partial path"),
        residual("ROBUST", "0.70"),
    )
    assert decision.action == "REDUCE"
    assert decision.size_multiplier == Decimal("0.20")
