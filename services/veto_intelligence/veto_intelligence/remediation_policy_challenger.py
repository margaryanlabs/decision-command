from __future__ import annotations

from dataclasses import dataclass

POLICY_CHALLENGER_VERSION = "remediation-policy-challenger-v1"


@dataclass(frozen=True, slots=True)
class PolicyArm:
    playbook_id: str
    evaluated_cases: int
    effectiveness_rate: float | None
    regression_rate: float | None
    median_recovery_hours: float | None


@dataclass(frozen=True, slots=True)
class PolicyComparison:
    status: str
    champion_playbook_id: str
    challenger_playbook_id: str
    effectiveness_delta: float | None
    regression_delta: float | None
    recovery_hours_delta: float | None
    reasons: tuple[str, ...]
    methodology_version: str = POLICY_CHALLENGER_VERSION


def compare_policy_arms(
    champion: PolicyArm,
    challenger: PolicyArm,
    *,
    min_cases_per_arm: int = 30,
    min_effectiveness_gain: float = 0.05,
    max_regression_increase: float = 0.02,
    min_recovery_improvement_hours: float = 6.0,
) -> PolicyComparison:
    reasons: list[str] = []
    if champion.evaluated_cases < min_cases_per_arm or challenger.evaluated_cases < min_cases_per_arm:
        return PolicyComparison(
            "INSUFFICIENT",
            champion.playbook_id,
            challenger.playbook_id,
            None,
            None,
            None,
            (f"Need at least {min_cases_per_arm} completed 30d cases per arm.",),
        )
    required = (
        champion.effectiveness_rate,
        champion.regression_rate,
        champion.median_recovery_hours,
        challenger.effectiveness_rate,
        challenger.regression_rate,
        challenger.median_recovery_hours,
    )
    if any(v is None for v in required):
        return PolicyComparison(
            "INSUFFICIENT",
            champion.playbook_id,
            challenger.playbook_id,
            None,
            None,
            None,
            ("Comparable effectiveness, regression and recovery metrics are required.",),
        )

    eff_delta = float(challenger.effectiveness_rate) - float(champion.effectiveness_rate)
    reg_delta = float(challenger.regression_rate) - float(champion.regression_rate)
    recovery_delta = float(challenger.median_recovery_hours) - float(champion.median_recovery_hours)

    if reg_delta > max_regression_increase:
        status = "REJECT_CHALLENGER"
        reasons.append(f"Regression rate worsened by {reg_delta:.3f}, above allowed {max_regression_increase:.3f}.")
    elif eff_delta >= min_effectiveness_gain and recovery_delta <= -min_recovery_improvement_hours:
        status = "PROMOTION_REVIEW"
        reasons.append(f"Effectiveness improved by {eff_delta:.3f}.")
        reasons.append(f"Median recovery improved by {-recovery_delta:.1f}h.")
    elif eff_delta >= min_effectiveness_gain:
        status = "CONTINUE_SHADOW"
        reasons.append("Effectiveness improved, but recovery-time evidence is not yet strong enough.")
    elif recovery_delta <= -min_recovery_improvement_hours and reg_delta <= 0:
        status = "CONTINUE_SHADOW"
        reasons.append("Recovery is faster without higher regression, but effectiveness uplift is not yet sufficient.")
    else:
        status = "NO_ADVANTAGE"
        reasons.append("Challenger has not demonstrated a material advantage over champion.")

    return PolicyComparison(
        status,
        champion.playbook_id,
        challenger.playbook_id,
        round(eff_delta, 6),
        round(reg_delta, 6),
        round(recovery_delta, 3),
        tuple(reasons),
    )
