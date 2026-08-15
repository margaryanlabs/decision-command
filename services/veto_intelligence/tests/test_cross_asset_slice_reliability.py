from decimal import Decimal

from veto_intelligence.cross_asset_conditional_admission import ConditionalResidualAdmissionDecision
from veto_intelligence.cross_asset_residual_distribution import ResidualMoveDistribution
from veto_intelligence.cross_asset_slice_reliability import assess_slice_reliability
from veto_intelligence.cross_asset_slice_reliability_gate import apply_slice_reliability_gate


def dist(n, p50, cont, rev, conf="0.85"):
    return ResidualMoveDistribution(
        "BTC", "ETH", n, Decimal("1"), Decimal(p50), Decimal("9"), Decimal(p50),
        Decimal(cont), Decimal(rev), Decimal("2"), Decimal(conf)
    )


def test_stable_slice_preserves_allow():
    r = assess_slice_reliability(dist(80, "6", "0.72", "0.10"), dist(20, "5.5", "0.70", "0.12"))
    assert r.state == "STABLE"
    out = apply_slice_reliability_gate(ConditionalResidualAdmissionDecision("ALLOW", Decimal("0.8"), Decimal("1"), "EXACT", "ok"), r)
    assert out.action == "ALLOW"
    assert out.size_multiplier == Decimal("0.8")


def test_watch_slice_reduces_size():
    r = assess_slice_reliability(dist(80, "6", "0.72", "0.10"), dist(20, "3.5", "0.61", "0.18"))
    assert r.state == "WATCH"
    out = apply_slice_reliability_gate(ConditionalResidualAdmissionDecision("ALLOW", Decimal("0.8"), Decimal("1"), "EXACT", "ok"), r)
    assert out.action == "REDUCE"
    assert out.size_multiplier == Decimal("0.25")


def test_decayed_slice_blocks_trade():
    r = assess_slice_reliability(dist(80, "6", "0.72", "0.10"), dist(20, "1.5", "0.40", "0.38"))
    assert r.state == "DECAYED"
    out = apply_slice_reliability_gate(ConditionalResidualAdmissionDecision("ALLOW", Decimal("0.8"), Decimal("1"), "EXACT", "ok"), r)
    assert out.action == "NO_TRADE"
    assert out.size_multiplier == 0


def test_insufficient_recent_evidence_fails_closed():
    r = assess_slice_reliability(dist(80, "6", "0.72", "0.10"), dist(5, "6", "0.72", "0.10"))
    assert r.state == "INSUFFICIENT"
    out = apply_slice_reliability_gate(ConditionalResidualAdmissionDecision("ALLOW", Decimal("0.8"), Decimal("1"), "EXACT", "ok"), r)
    assert out.action == "NO_TRADE"
