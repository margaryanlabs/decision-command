from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

Eligibility = Literal["ELIGIBLE", "HOLD", "BLOCKED"]
RevocationState = Literal["ACTIVE", "REVIEW", "REVOKED"]


@dataclass(slots=True, frozen=True)
class ProofState:
    verdict: str | None
    sample_size: int
    expectancy_bps: float | None
    profit_factor: float | None
    max_drawdown_bps: float | None
    calibration_error: float | None
    stable_regimes: int
    degradation: str | None = None


@dataclass(slots=True)
class EligibilityDecision:
    status: Eligibility
    reasons: list[str] = field(default_factory=list)


@dataclass(slots=True)
class RevocationDecision:
    state: RevocationState
    eligibility: EligibilityDecision
    reasons: list[str] = field(default_factory=list)
    rollback_recommended: bool = False


def evaluate_model_eligibility(state: ProofState) -> EligibilityDecision:
    reasons: list[str] = []
    hard_block = False

    if state.degradation == "BROKEN":
        reasons.append("PROOF_DEGRADATION_BROKEN")
        hard_block = True
    if state.verdict == "DISQUALIFIED":
        reasons.append("PROOF_DISQUALIFIED")
        hard_block = True
    if state.verdict != "PROVEN":
        reasons.append("PROOF_NOT_PROVEN")
    if state.sample_size < 120:
        reasons.append("INSUFFICIENT_SAMPLE")
    if state.expectancy_bps is None or state.expectancy_bps <= 0:
        reasons.append("NON_POSITIVE_EXPECTANCY")
    if state.profit_factor is None or state.profit_factor < 1.10:
        reasons.append("PROFIT_FACTOR_BELOW_BOUNDARY")
    if state.max_drawdown_bps is None or state.max_drawdown_bps > 180.0:
        reasons.append("DRAWDOWN_OUTSIDE_BOUNDARY")
    if state.calibration_error is None or state.calibration_error > 0.18:
        reasons.append("CALIBRATION_OUTSIDE_BOUNDARY")
    if state.stable_regimes < 2:
        reasons.append("INSUFFICIENT_REGIME_COVERAGE")

    if hard_block:
        return EligibilityDecision("BLOCKED", reasons)
    if reasons:
        return EligibilityDecision("HOLD", reasons)
    return EligibilityDecision("ELIGIBLE", [])


def evaluate_model_revocation(state: ProofState) -> RevocationDecision:
    eligibility = evaluate_model_eligibility(state)
    reasons = list(eligibility.reasons)
    if eligibility.status == "BLOCKED":
        return RevocationDecision("REVOKED", eligibility, reasons, True)
    if eligibility.status == "HOLD":
        return RevocationDecision("REVIEW", eligibility, reasons, False)
    return RevocationDecision("ACTIVE", eligibility, [], False)
