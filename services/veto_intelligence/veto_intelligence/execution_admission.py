from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

from .capital_governor import CapitalDirective, CapitalMode
from .cross_venue_router import ExecutionRoute
from .portfolio_circuit_breaker import PortfolioCircuitState
from .proof_firewall import MaximumExecutionStage, ProofFirewallDirective


EXECUTION_ADMISSION_VERSION = "execution-admission-v1"
AdmissionState = Literal["ALLOW", "REDUCE", "HOLD", "BLOCK"]


@dataclass(frozen=True)
class ExecutionAdmission:
    state: AdmissionState
    risk_multiplier: float
    reason_codes: tuple[str, ...]
    version: str = EXECUTION_ADMISSION_VERSION


def evaluate_execution_admission(
    *,
    proof: ProofFirewallDirective,
    capital: CapitalDirective,
    portfolio: PortfolioCircuitState,
    route: ExecutionRoute,
) -> ExecutionAdmission:
    reasons: list[str] = []

    if not proof.proof_valid or proof.maximum_stage is MaximumExecutionStage.PAPER:
        reasons.append("PROOF_FIREWALL_NOT_VALID_FOR_CAPITAL")
    if capital.mode is CapitalMode.HALTED or not capital.allow_new_entries:
        reasons.append("CAPITAL_GOVERNOR_HALTED")
    if portfolio.action == "FLATTEN":
        reasons.append("PORTFOLIO_FLATTEN_REQUIRED")
    elif portfolio.action == "HALT_NEW_RISK":
        reasons.append("PORTFOLIO_NEW_RISK_HALTED")
    if route.state == "BLOCK":
        reasons.append("VENUE_ROUTE_BLOCKED")

    if reasons:
        return ExecutionAdmission("BLOCK", 0.0, tuple(reasons))

    if proof.maximum_stage is MaximumExecutionStage.SHADOW:
        return ExecutionAdmission("HOLD", 0.0, ("PROOF_CAPPED_AT_SHADOW",))

    if route.state == "HOLD" or route.planned_notional_usd <= 0:
        return ExecutionAdmission("HOLD", 0.0, ("NO_SAFE_EXECUTION_ROUTE",))

    multiplier = max(0.0, min(1.0, float(capital.risk_multiplier)))
    if route.unallocated_notional_usd > 0:
        reasons.append("SAFE_CAPACITY_PARTIAL_ONLY")
        total_requested = route.planned_notional_usd + route.unallocated_notional_usd
        multiplier *= float(route.planned_notional_usd / total_requested)

    if proof.maximum_stage is MaximumExecutionStage.ASSISTED:
        reasons.append("PROOF_CAPPED_AT_ASSISTED")

    if capital.mode is CapitalMode.REDUCED:
        reasons.append("CAPITAL_GOVERNOR_REDUCED")

    state: AdmissionState = "REDUCE" if multiplier < 0.999999 or reasons else "ALLOW"
    return ExecutionAdmission(state, round(multiplier, 6), tuple(dict.fromkeys(reasons)))
