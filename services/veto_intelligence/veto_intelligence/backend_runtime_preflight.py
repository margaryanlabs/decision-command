from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from .bot_control import BotMode
from .capital_governor import CapitalMode
from .portfolio_circuit_breaker import PortfolioCircuitAction


BACKEND_RUNTIME_PREFLIGHT_VERSION = "backend-runtime-preflight-v1"


class RuntimePreflightState(StrEnum):
    READY = "READY"
    READY_REDUCED = "READY_REDUCED"
    BLOCKED = "BLOCKED"


@dataclass(slots=True, frozen=True)
class BackendRuntimeEvidence:
    release_identity_present: bool
    database_reachable: bool
    worker_fresh: bool
    market_safety_clean: bool
    trade_admission_fresh: bool
    bot_control_observed: bool
    futures_policy_observed: bool
    capital_authority: str
    capital_governor_mode: CapitalMode
    portfolio_circuit_action: PortfolioCircuitAction
    reconciliation_healthy: bool
    unresolved_reconciliation_findings: int = 0
    unknown_order_count: int = 0
    external_order_count: int = 0
    paper_fill_count: int = 0
    protected_paper_fill_count: int = 0
    observed_outcome_count: int = 0
    recovery_drills_ready: bool = False
    paper_capital_runtime_supported: bool = False
    bot_kill_switch_active: bool = True
    promotion_eligible: bool = False
    live_execution_policy_enabled: bool = False
    live_transport_available: bool = False
    adapter_trading_enabled: bool = False
    live_session_armed: bool = False
    two_person_approval_present: bool = False

    def __post_init__(self) -> None:
        counts = (
            self.unresolved_reconciliation_findings,
            self.unknown_order_count,
            self.external_order_count,
            self.paper_fill_count,
            self.protected_paper_fill_count,
            self.observed_outcome_count,
        )
        if any(value < 0 for value in counts):
            raise ValueError("Runtime evidence counts cannot be negative")
        if self.protected_paper_fill_count > self.paper_fill_count:
            raise ValueError("Protected PAPER fills cannot exceed total PAPER fills")
        if self.capital_authority not in {"OBSERVED", "PAPER_SERVER", "PAPER_LOCAL", "NONE"}:
            raise ValueError("Unsupported capital authority")


@dataclass(slots=True, frozen=True)
class BackendRuntimePreflight:
    requested_mode: BotMode
    state: RuntimePreflightState
    eligible: bool
    blockers: tuple[str, ...]
    warnings: tuple[str, ...]
    grants_execution_authority: bool = False
    version: str = BACKEND_RUNTIME_PREFLIGHT_VERSION


def _base_blockers(evidence: BackendRuntimeEvidence) -> list[str]:
    blockers: list[str] = []
    if not evidence.release_identity_present:
        blockers.append("RELEASE_IDENTITY_MISSING")
    if not evidence.database_reachable:
        blockers.append("DATABASE_UNREACHABLE")
    if not evidence.worker_fresh:
        blockers.append("WORKER_HEARTBEAT_STALE")
    if not evidence.market_safety_clean:
        blockers.append("MARKET_SAFETY_NOT_CLEAN")
    if not evidence.trade_admission_fresh:
        blockers.append("TRADE_ADMISSION_NOT_FRESH")
    if not evidence.bot_control_observed:
        blockers.append("BOT_CONTROL_NOT_OBSERVED")
    if not evidence.futures_policy_observed:
        blockers.append("FUTURES_POLICY_NOT_OBSERVED")
    return blockers


def _execution_blockers(evidence: BackendRuntimeEvidence) -> list[str]:
    blockers: list[str] = []
    if evidence.bot_kill_switch_active:
        blockers.append("GLOBAL_KILL_SWITCH_ACTIVE")
    if evidence.capital_governor_mode is CapitalMode.HALTED:
        blockers.append("CAPITAL_GOVERNOR_HALTED")
    if evidence.portfolio_circuit_action is not PortfolioCircuitAction.ALLOW:
        blockers.append(f"PORTFOLIO_CIRCUIT:{evidence.portfolio_circuit_action.value}")
    if not evidence.reconciliation_healthy:
        blockers.append("RECONCILIATION_UNHEALTHY")
    if evidence.unresolved_reconciliation_findings > 0:
        blockers.append("UNRESOLVED_RECONCILIATION_FINDINGS")
    if evidence.unknown_order_count > 0:
        blockers.append("UNKNOWN_ORDERS_PRESENT")
    if evidence.external_order_count > 0:
        blockers.append("UNOWNED_EXTERNAL_ORDERS_PRESENT")
    return blockers


def _capital_blockers(evidence: BackendRuntimeEvidence, mode: BotMode) -> list[str]:
    if mode is BotMode.SIGNAL_ONLY:
        return []
    if evidence.capital_authority == "OBSERVED":
        return []
    if mode is BotMode.ALGORITHMIC_PAPER and evidence.capital_authority == "PAPER_SERVER":
        if evidence.paper_capital_runtime_supported:
            return []
        return ["PAPER_CAPITAL_RUNTIME_NOT_ENABLED"]
    if evidence.capital_authority == "PAPER_LOCAL":
        return ["LOCAL_PAPER_CAPITAL_NOT_SERVER_AUTHORITATIVE"]
    if evidence.capital_authority == "PAPER_SERVER":
        return ["OBSERVED_CAPITAL_REQUIRED_FOR_MODE"]
    return ["CAPITAL_AUTHORITY_MISSING"]


def evaluate_backend_runtime_preflight(
    *,
    requested_mode: BotMode,
    evidence: BackendRuntimeEvidence,
) -> BackendRuntimePreflight:
    """Evaluate runtime eligibility without granting execution authority.

    This is a dependency/governance verdict only. A READY result cannot change Bot
    Control, clear a kill switch, arm a live session or submit an exchange order.
    """
    blockers = _base_blockers(evidence)
    warnings: list[str] = []

    if requested_mode is not BotMode.SIGNAL_ONLY:
        blockers.extend(_execution_blockers(evidence))
        blockers.extend(_capital_blockers(evidence, requested_mode))

    if evidence.capital_governor_mode is CapitalMode.THROTTLED:
        warnings.append("CAPITAL_GOVERNOR_THROTTLED")

    if requested_mode in {BotMode.EXECUTION_AGENT, BotMode.GUARDED_LIVE}:
        if not evidence.recovery_drills_ready:
            blockers.append("RECOVERY_DRILLS_NOT_READY")
        if evidence.paper_fill_count <= 0:
            blockers.append("PAPER_EVIDENCE_MISSING")
        elif evidence.protected_paper_fill_count != evidence.paper_fill_count:
            blockers.append("PAPER_PROTECTIVE_COVERAGE_INCOMPLETE")
        if evidence.observed_outcome_count <= 0:
            blockers.append("OBSERVED_OUTCOME_EVIDENCE_MISSING")

    if requested_mode is BotMode.GUARDED_LIVE:
        if not evidence.promotion_eligible:
            blockers.append("GUARDED_LIVE_PROMOTION_NOT_ELIGIBLE")
        if not evidence.live_execution_policy_enabled:
            blockers.append("LIVE_EXECUTION_POLICY_DISABLED")
        if not evidence.live_transport_available:
            blockers.append("LIVE_TRANSPORT_UNAVAILABLE")
        if not evidence.adapter_trading_enabled:
            blockers.append("TRADING_ADAPTER_NOT_ENABLED")
        if not evidence.live_session_armed:
            blockers.append("LIVE_SESSION_NOT_ARMED")
        if not evidence.two_person_approval_present:
            blockers.append("TWO_PERSON_APPROVAL_REQUIRED")

    blockers = list(dict.fromkeys(blockers))
    warnings = list(dict.fromkeys(warnings))
    if blockers:
        state = RuntimePreflightState.BLOCKED
    elif warnings:
        state = RuntimePreflightState.READY_REDUCED
    else:
        state = RuntimePreflightState.READY

    return BackendRuntimePreflight(
        requested_mode=requested_mode,
        state=state,
        eligible=not blockers,
        blockers=tuple(blockers),
        warnings=tuple(warnings),
        grants_execution_authority=False,
    )
