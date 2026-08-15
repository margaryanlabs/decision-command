from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from .censoring_aware_evaluation import CensoringAssessment
from .event_regime_robustness import EventRegimeAssessment
from .experiment_balance_auditor import BalanceAssessment
from .leave_one_stratum_out import LeaveOneOutAssessment
from .selection_bias_auditor import SelectionBiasAssessment
from .sequential_experiment_controller import ExperimentDecision
from .temporal_robustness import TemporalRobustnessAssessment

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
    censoring: CensoringAssessment | None = None,
    robustness: LeaveOneOutAssessment | None = None,
    temporal: TemporalRobustnessAssessment | None = None,
    event_robustness: EventRegimeAssessment | None = None,
    *,
    rebalance_challenger_cap: Decimal = Decimal("0.10"),
) -> GovernedExperimentDecision:
    """Combine sequential evidence with sampling and robustness governance.

    Positive evidence may never promote a challenger unless exposure, completion,
    censoring, cross-stratum, temporal and event-regime robustness are trustworthy.
    Negative evidence may still reject a challenger immediately.
    """
    if sequential.action == "STOP_REJECT":
        return GovernedExperimentDecision("STOP_REJECT", sequential.challenger_id, Decimal("0"), Decimal("1"), sequential.reason)

    if selection_bias is not None and selection_bias.decision == "BLOCK_PROMOTION":
        return GovernedExperimentDecision("PAUSE", sequential.challenger_id, Decimal("0"), Decimal("1"), "challenger outcome missingness is asymmetric; promotion evidence is not trustworthy")
    if censoring is not None and censoring.decision == "BLOCK":
        return GovernedExperimentDecision("PAUSE", sequential.challenger_id, Decimal("0"), Decimal("1"), "challenger edge does not survive pessimistic unresolved-outcome bounds")
    if robustness is not None and robustness.decision == "BLOCK":
        return GovernedExperimentDecision("PAUSE", sequential.challenger_id, Decimal("0"), Decimal("1"), "challenger edge depends on one or more market strata and fails leave-one-stratum-out robustness")
    if temporal is not None and temporal.decision == "BLOCK":
        return GovernedExperimentDecision("PAUSE", sequential.challenger_id, Decimal("0"), Decimal("1"), "challenger edge depends on one or more time periods and fails leave-one-period-out robustness")
    if event_robustness is not None and event_robustness.decision == "BLOCK":
        return GovernedExperimentDecision("PAUSE", sequential.challenger_id, Decimal("0"), Decimal("1"), "challenger edge is materially dependent on rare shock/event regimes")

    if balance.decision == "PAUSE":
        return GovernedExperimentDecision("PAUSE", sequential.challenger_id, Decimal("0"), Decimal("1"), "stratified evidence is too imbalanced for continued challenger traffic")
    if balance.decision == "REBALANCE":
        challenger_allocation = min(rebalance_challenger_cap, sequential.challenger_allocation if sequential.challenger_allocation > 0 else rebalance_challenger_cap)
        return GovernedExperimentDecision("REBALANCE", sequential.challenger_id, challenger_allocation, Decimal("1") - challenger_allocation, "promotion blocked until stratified paired evidence is rebalanced")

    watch_reason: str | None = None
    if selection_bias is not None and selection_bias.decision == "WATCH":
        watch_reason = "missing-outcome audit is not yet promotion-grade"
    elif censoring is not None and censoring.decision == "WATCH":
        watch_reason = "pessimistic censoring margin is too thin for promotion"
    elif robustness is not None and robustness.decision == "WATCH":
        watch_reason = "cross-stratum robustness is not yet promotion-grade"
    elif temporal is not None and temporal.decision == "WATCH":
        watch_reason = "temporal robustness is not yet promotion-grade"
    elif event_robustness is not None and event_robustness.decision == "WATCH":
        watch_reason = "event-regime robustness is not yet promotion-grade"

    if watch_reason is not None:
        challenger_allocation = min(Decimal("0.05"), sequential.challenger_allocation if sequential.challenger_allocation > 0 else Decimal("0.05"))
        return GovernedExperimentDecision("CONTINUE", sequential.challenger_id, challenger_allocation, Decimal("1") - challenger_allocation, f"{watch_reason}; continue bounded SHADOW evidence collection")

    if sequential.action == "STOP_PROMOTE_SHADOW":
        return GovernedExperimentDecision("PROMOTE_SHADOW", sequential.challenger_id, Decimal("0"), Decimal("1"), "Bayesian stopping rule passed on balanced, outcome-complete, censoring-robust, cross-stratum, temporal and event-regime robust SHADOW evidence")
    if sequential.action == "PAUSE":
        return GovernedExperimentDecision("PAUSE", sequential.challenger_id, Decimal("0"), Decimal("1"), sequential.reason)
    return GovernedExperimentDecision("CONTINUE", sequential.challenger_id, sequential.challenger_allocation, sequential.incumbent_allocation, sequential.reason)
