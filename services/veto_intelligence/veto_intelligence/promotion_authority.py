from __future__ import annotations

from dataclasses import dataclass

from .bot_control import BotMode


PROMOTION_AUTHORITY_VERSION = "promotion-authority-v2-current-bot-modes"


_STAGE_ORDER = {
    BotMode.SIGNAL_ONLY: 0,
    BotMode.ALGORITHMIC_PAPER: 1,
    BotMode.EXECUTION_AGENT: 2,
    BotMode.GUARDED_LIVE: 3,
}


@dataclass(slots=True, frozen=True)
class PromotionPolicy:
    minimum_paper_fills_for_execution_agent: int = 20
    minimum_observed_outcomes_for_execution_agent: int = 20
    minimum_paper_fills_for_guarded_live: int = 100
    minimum_observed_outcomes_for_guarded_live: int = 100
    minimum_distinct_approvers_for_guarded_live: int = 2
    allow_guarded_live: bool = False

    def __post_init__(self) -> None:
        numeric = (
            self.minimum_paper_fills_for_execution_agent,
            self.minimum_observed_outcomes_for_execution_agent,
            self.minimum_paper_fills_for_guarded_live,
            self.minimum_observed_outcomes_for_guarded_live,
            self.minimum_distinct_approvers_for_guarded_live,
        )
        if any(value < 0 for value in numeric):
            raise ValueError("Promotion thresholds cannot be negative")
        if self.minimum_paper_fills_for_guarded_live < self.minimum_paper_fills_for_execution_agent:
            raise ValueError("Guarded-live paper threshold cannot be weaker than execution-agent threshold")
        if self.minimum_observed_outcomes_for_guarded_live < self.minimum_observed_outcomes_for_execution_agent:
            raise ValueError("Guarded-live outcome threshold cannot be weaker than execution-agent threshold")
        if self.minimum_distinct_approvers_for_guarded_live < 2:
            raise ValueError("Guarded Live requires at least two distinct approvers")


@dataclass(slots=True, frozen=True)
class PromotionEvidence:
    release_ready: bool
    database_ready: bool
    worker_healthy: bool
    market_safety_clean: bool
    capital_observed: bool
    reconciliation_healthy: bool
    paper_fill_count: int
    protected_paper_fill_count: int
    observed_outcome_count: int
    unresolved_reconciliation_findings: int
    open_runtime_incidents: int
    recovery_drills_ready: bool = False
    live_transport_available: bool = False
    adapter_trading_enabled: bool = False
    live_session_armed: bool = False
    live_execution_policy_enabled: bool = False

    def __post_init__(self) -> None:
        counts = (
            self.paper_fill_count,
            self.protected_paper_fill_count,
            self.observed_outcome_count,
            self.unresolved_reconciliation_findings,
            self.open_runtime_incidents,
        )
        if any(value < 0 for value in counts):
            raise ValueError("Promotion evidence counts cannot be negative")
        if self.protected_paper_fill_count > self.paper_fill_count:
            raise ValueError("Protected PAPER fills cannot exceed total PAPER fills")

    @property
    def protective_coverage_complete(self) -> bool:
        return (
            self.paper_fill_count > 0
            and self.protected_paper_fill_count == self.paper_fill_count
        )


@dataclass(slots=True, frozen=True)
class PromotionDecision:
    allowed: bool
    from_mode: BotMode
    requested_mode: BotMode
    blockers: tuple[str, ...]
    distinct_approver_count: int
    grants_execution_authority: bool = False
    version: str = PROMOTION_AUTHORITY_VERSION


def _base_runtime_blockers(evidence: PromotionEvidence) -> list[str]:
    blockers: list[str] = []
    if not evidence.release_ready:
        blockers.append("RELEASE_NOT_READY")
    if not evidence.database_ready:
        blockers.append("DATABASE_NOT_READY")
    if not evidence.worker_healthy:
        blockers.append("WORKER_NOT_HEALTHY")
    if not evidence.market_safety_clean:
        blockers.append("MARKET_SAFETY_NOT_CLEAN")
    if not evidence.capital_observed:
        blockers.append("OBSERVED_CAPITAL_REQUIRED")
    if not evidence.reconciliation_healthy:
        blockers.append("RECONCILIATION_NOT_HEALTHY")
    if evidence.unresolved_reconciliation_findings > 0:
        blockers.append("UNRESOLVED_RECONCILIATION_FINDINGS")
    if evidence.open_runtime_incidents > 0:
        blockers.append("OPEN_RUNTIME_INCIDENTS")
    return blockers


def evaluate_promotion(
    *,
    from_mode: BotMode,
    requested_mode: BotMode,
    evidence: PromotionEvidence,
    approver_actor_ids: tuple[str, ...] = (),
    policy: PromotionPolicy | None = None,
) -> PromotionDecision:
    """Evaluate a promotion request without mutating Bot Control.

    This function can only return evidence that a request is eligible. It never
    changes bot mode, disables a kill switch, arms a live session, enables an
    adapter, or grants execution authority by itself.
    """
    policy = policy or PromotionPolicy()
    blockers = _base_runtime_blockers(evidence)
    distinct_approvers = {
        actor.strip() for actor in approver_actor_ids if actor and actor.strip()
    }

    delta = _STAGE_ORDER[requested_mode] - _STAGE_ORDER[from_mode]
    if delta != 1:
        blockers.append("PROMOTION_MUST_ADVANCE_EXACTLY_ONE_STAGE")

    if requested_mode in {BotMode.EXECUTION_AGENT, BotMode.GUARDED_LIVE}:
        if evidence.paper_fill_count < policy.minimum_paper_fills_for_execution_agent:
            blockers.append("INSUFFICIENT_PAPER_FILLS_FOR_EXECUTION_AGENT")
        if evidence.observed_outcome_count < policy.minimum_observed_outcomes_for_execution_agent:
            blockers.append("INSUFFICIENT_OBSERVED_OUTCOMES_FOR_EXECUTION_AGENT")
        if not evidence.protective_coverage_complete:
            blockers.append("PAPER_PROTECTIVE_COVERAGE_INCOMPLETE")
        if not distinct_approvers:
            blockers.append("OPERATOR_APPROVAL_REQUIRED")

    if requested_mode is BotMode.GUARDED_LIVE:
        if evidence.paper_fill_count < policy.minimum_paper_fills_for_guarded_live:
            blockers.append("INSUFFICIENT_PAPER_FILLS_FOR_GUARDED_LIVE")
        if evidence.observed_outcome_count < policy.minimum_observed_outcomes_for_guarded_live:
            blockers.append("INSUFFICIENT_OBSERVED_OUTCOMES_FOR_GUARDED_LIVE")
        if len(distinct_approvers) < policy.minimum_distinct_approvers_for_guarded_live:
            blockers.append("TWO_PERSON_APPROVAL_REQUIRED")
        if not evidence.recovery_drills_ready:
            blockers.append("RECOVERY_DRILLS_NOT_READY")
        if not evidence.live_transport_available:
            blockers.append("LIVE_TRANSPORT_NOT_AVAILABLE")
        if not evidence.adapter_trading_enabled:
            blockers.append("ADAPTER_TRADING_NOT_ENABLED")
        if not evidence.live_session_armed:
            blockers.append("LIVE_SESSION_NOT_ARMED")
        if not evidence.live_execution_policy_enabled:
            blockers.append("LIVE_EXECUTION_POLICY_DISABLED")
        if not policy.allow_guarded_live:
            blockers.append("GUARDED_LIVE_DISABLED_BY_PROMOTION_POLICY")

    unique_blockers = tuple(dict.fromkeys(blockers))
    return PromotionDecision(
        allowed=not unique_blockers,
        from_mode=from_mode,
        requested_mode=requested_mode,
        blockers=unique_blockers,
        distinct_approver_count=len(distinct_approvers),
        grants_execution_authority=False,
    )
