from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .offline_policy_optimizer import PolicyEvaluation

PolicyRole = Literal["CHALLENGER", "CHAMPION", "REJECTED"]


@dataclass(frozen=True)
class PolicyPromotionDecision:
    role: PolicyRole
    allocation_cap: Decimal
    reason: str


def decide_shadow_policy_role(
    evaluation: PolicyEvaluation,
    *,
    independent_windows: int = 1,
    incumbent_eval_mean_bps: Decimal | None = None,
    min_champion_windows: int = 3,
    min_champion_margin_bps: Decimal = Decimal("0.5"),
) -> PolicyPromotionDecision:
    """Offline candidates may enter SHADOW only; no real-money promotion is produced here."""
    if evaluation.action == "NO_TRADE" or evaluation.eval_mean_bps <= 0:
        return PolicyPromotionDecision("REJECTED", Decimal("0"), "candidate failed independent holdout")
    if independent_windows < min_champion_windows:
        cap = Decimal("0.10") if evaluation.action == "ALLOW" else Decimal("0.05")
        return PolicyPromotionDecision("CHALLENGER", cap, "needs more independent shadow windows")
    if incumbent_eval_mean_bps is not None and evaluation.eval_mean_bps < incumbent_eval_mean_bps + min_champion_margin_bps:
        return PolicyPromotionDecision("CHALLENGER", Decimal("0.10"), "candidate has not exceeded incumbent by required holdout margin")
    if evaluation.action != "ALLOW":
        return PolicyPromotionDecision("CHALLENGER", Decimal("0.05"), "reduced policy cannot become champion")
    return PolicyPromotionDecision("CHAMPION", Decimal("1.0"), "candidate cleared repeated independent holdout windows for SHADOW champion role")


def assert_shadow_only_environment(environment: str) -> None:
    if environment not in {"PAPER", "SHADOW"}:
        raise PermissionError("Offline policy optimization/promotion is restricted to PAPER/SHADOW.")
