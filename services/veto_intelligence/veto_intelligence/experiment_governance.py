from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .experiment_balance_auditor import BalanceAssessment
from .sequential_experiment_controller import ExperimentDecision

GovernanceAction = Literal["CONTINUE", "REBALANCE", "PAUSE", "STOP_REJECT", "PROMOTE_SHADOW"]


@dataclass(frozen=True)
class GovernedExperimentDecision:
    action: GovernanceAction
    challenger_id: str | None
    challenger_allocation: Decimal
    incumbent_allocation: Decimal
    reason: str


def govern_experiment(
    sequential: ExperimentDecision,
    balance: BalanceAssessment,
    *,
    rebalance_challenger_cap: Decimal = Decimal("0.10"),
) -> GovernedExperimentDecision:
    """Combine sequential evidence with sample-balance governance.

    A challenger may be rejected on strong negative evidence regardless of balance,
    but it may never be promoted from a materially imbalanced sample. Rebalancing
    remains SHADOW-only and bounded.
    """
    if sequential.action == "STOP_REJECT":
        return GovernedExperimentDecision("STOP_REJECT", sequential.challenger_id, Decimal("0"), Decimal("1"), sequential.reason)

    if balance.decision == "PAUSE":
        return GovernedExperimentDecision("PAUSE", sequential.challenger_id, Decimal("0"), Decimal("1"), "stratified evidence is too imbalanced for continued challenger traffic")

    if balance.decision == "REBALANCE":
        challenger_allocation = min(rebalance_challenger_cap, sequential.challenger_allocation if sequential.challenger_allocation > 0 else rebalance_challenger_cap)
        return GovernedExperimentDecision("REBALANCE", sequential.challenger_id, challenger_allocation, Decimal("1") - challenger_allocation, "promotion blocked until stratified paired evidence is rebalanced")

    if sequential.action == "STOP_PROMOTE_SHADOW":
        return GovernedExperimentDecision("PROMOTE_SHADOW", sequential.challenger_id, Decimal("0"), Decimal("1"), "Bayesian stopping rule passed on balanced stratified SHADOW evidence")

    if sequential.action == "PAUSE":
        return GovernedExperimentDecision("PAUSE", sequential.challenger_id, Decimal("0"), Decimal("1"), sequential.reason)

    return GovernedExperimentDecision("CONTINUE", sequential.challenger_id, sequential.challenger_allocation, sequential.incumbent_allocation, sequential.reason)
