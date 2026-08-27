from __future__ import annotations

from dataclasses import dataclass

from .fund_risk import FundRiskAssessment


@dataclass(slots=True, frozen=True)
class FundAdmissionResult:
    original_state: str
    final_state: str
    changed: bool
    reasons: tuple[str, ...]


def apply_fund_risk_to_admission(decision_state: str, fund: FundRiskAssessment) -> FundAdmissionResult:
    """Institutional risk can only preserve or make an admission more conservative."""
    original = decision_state.upper()
    final = original
    if original == "ENTER":
        if fund.state == "VETO":
            final = "VETO"
        elif fund.state == "WATCH":
            final = "WAIT"
    return FundAdmissionResult(
        original_state=original,
        final_state=final,
        changed=final != original,
        reasons=fund.warnings if final != original else (),
    )
