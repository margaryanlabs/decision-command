from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .experiment_balance_auditor import BalanceAssessment
from .selection_bias_auditor import SelectionBiasAssessment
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
    selection_bias: SelectionBiasAssessment | None = None,
    *,
    rebalance_challenger_cap: Decimal = Decimal("0.10"),
) -> GovernedExperimentDecision:
    """Combine sequential evidence with sample-balance and missingness governance.

    Negative evidence may reject a challenger regardless of sampling quality. Positive
    evidence may never promote a challenger unless both stratified exposure and
    outcome completion are sufficiently trustworthy.
    """
    if sequential.action == "STOP_REJECT":
        return GovernedExperimentDecision("STOP_REJECT", sequential.challenger_id, Decimal("0"), Decimal("1"), sequential.reason)

    if selection_bias is not None and selection_bias.decision == "BLOCK_PROMOTION":
        return GovernedExperimentDecision("PAUSE", sequential.challenger_id, Decimal("0"), Decimal("1"), "challenger outcome missingness is asymmetric; promotion evidence is not trustworthy")

    if balance.decision == "PAUSE":
        return GovernedExperimentDecision("PAUSE", sequential.challenger_id, Decimal("0"), Decimal("1"), "stratified evidence is too imbalanced for continued challenger traffic")

    if balance.decision == "REBALANCE":
        challenger_allocation = min(rebalance_challenger_cap, sequential.challenger_allocation if sequential.challenger_allocation > 0 else rebalance_challenger_cap)
        return GovernedExperimentDecision("REBALANCE", sequential.challenger_id, challenger_allocation, Decimal("1") - challenger_allocation, "promotion blocked until stratified paired evidence is rebalanced")

    if selection_bias is not None and selection_bias.decision == "WATCH":
        challenger_allocation = min(Decimal("0.05"), sequential.challenger_allocation if sequential.challenger_allocation > 0 else Decimal("0.05"))
        return GovernedExperimentDecision("CONTINUE", sequential.challenger_id, challenger_allocation, Decimal("1") - challenger_allocation, "missing-outcome audit is not yet promotion-grade; continue bounded SHADOW evidence collection")

    if sequential.action == "STOP_PROMOTE_SHADOW":
        return GovernedExperimentDecision("PROMOTE_SHADOW", sequential.challenger_id, Decimal("0"), Decimal("1"), "Bayesian stopping rule passed on balanced, outcome-complete SHADOW evidence")

    if sequential.action == "PAUSE":
        return GovernedExperimentDecision("PAUSE", sequential.challenger_id, Decimal("0"), Decimal("1"), sequential.reason)

    return GovernedExperimentDecision("CONTINUE", sequential.challenger_id, sequential.challenger_allocation, sequential.incumbent_allocation, sequential.reason)
