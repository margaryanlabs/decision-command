from decimal import Decimal

from veto_intelligence.cross_asset_conditional_admission import ConditionalResidualAdmissionDecision
from veto_intelligence.cross_asset_slice_recovery import SliceRecoveryAssessment
from veto_intelligence.cross_asset_slice_recovery_gate import apply_slice_recovery_gate


def base(action="ALLOW", size="0.8"):
    return ConditionalResidualAdmissionDecision(action, Decimal(size), Decimal("1"), "EXACT", "test")


def recovery(state, size):
    return SliceRecoveryAssessment(state, Decimal("0.9"), 50, state == "RESTORED", Decimal(size), "test")


def test_quarantined_blocks():
    d = apply_slice_recovery_gate(base(), recovery("QUARANTINED", "0"))
    assert d.action == "NO_TRADE"


def test_watch_caps_to_ten_percent():
    d = apply_slice_recovery_gate(base(), recovery("WATCH", "0.10"))
    assert d.action == "REDUCE"
    assert d.size_multiplier == Decimal("0.10")


def test_recovering_caps_to_quarter():
    d = apply_slice_recovery_gate(base(), recovery("RECOVERING", "0.25"))
    assert d.action == "REDUCE"
    assert d.size_multiplier == Decimal("0.25")


def test_restored_never_exceeds_upstream_cap():
    d = apply_slice_recovery_gate(base(size="0.35"), recovery("RESTORED", "1"))
    assert d.action == "REDUCE"
    assert d.size_multiplier == Decimal("0.35")


def test_restored_preserves_allow_when_upstream_is_strong():
    d = apply_slice_recovery_gate(base(size="0.8"), recovery("RESTORED", "1"))
    assert d.action == "ALLOW"
    assert d.size_multiplier == Decimal("0.8")
