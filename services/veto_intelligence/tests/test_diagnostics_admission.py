from decimal import Decimal

from veto_intelligence.diagnostics_admission import DiagnosticsAdmission


def test_diagnostics_admission_blocks_failed_stress_shape():
    out = DiagnosticsAdmission("NO_TRADE", Decimal("0"), "stress failed", False, None, Decimal("0"))
    assert out.action == "NO_TRADE"
    assert out.size_multiplier == 0


def test_diagnostics_admission_reduction_never_increases_risk():
    out = DiagnosticsAdmission("REDUCE", Decimal("0.50"), "execution failures elevated", True, "EXECUTION", Decimal("0.40"))
    assert Decimal("0") <= out.size_multiplier <= Decimal("1")
