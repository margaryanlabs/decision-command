from __future__ import annotations

from dataclasses import dataclass

from .fund_stress import FundStressResult


@dataclass(slots=True, frozen=True)
class StressAdmissionResult:
    original_state: str
    final_state: str
    changed: bool
    reasons: tuple[str, ...]


def apply_stress_to_admission(decision_state: str, stress_results: tuple[FundStressResult, ...]) -> StressAdmissionResult:
    """Stress research can only preserve or make admission more conservative."""
    original = decision_state.upper()
    final = original
    reasons: list[str] = []
    if original == "ENTER":
        vetoes = [r for r in stress_results if r.state == "VETO"]
        watches = [r for r in stress_results if r.state == "WATCH"]
        if vetoes:
            final = "VETO"
            for r in vetoes[:3]:
                reasons.append(f"Stress scenario {r.scenario_id} implies {r.loss_pct_equity:.2f}% equity loss.")
        elif watches:
            final = "WAIT"
            for r in watches[:3]:
                reasons.append(f"Stress scenario {r.scenario_id} is above risk watch threshold.")
    return StressAdmissionResult(original, final, final != original, tuple(reasons))
