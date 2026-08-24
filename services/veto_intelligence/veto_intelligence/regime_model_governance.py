from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum
from typing import Mapping

from .proof_of_edge import ProofReport, ProofVerdict


class MarketRegime(StrEnum):
    TREND = "TREND"
    RANGE = "RANGE"
    CRISIS = "CRISIS"
    EVENT = "EVENT"
    LIQUIDITY_STRESS = "LIQUIDITY_STRESS"


class RegimeAuthority(StrEnum):
    BLOCKED = "BLOCKED"
    SHADOW_ONLY = "SHADOW_ONLY"
    ASSISTED = "ASSISTED"
    LIVE_CANARY = "LIVE_CANARY"


@dataclass(frozen=True)
class RegimeWeightProfile:
    regime: MarketRegime
    version: str
    factor_weights: Mapping[str, Decimal]
    minimum_sample: int = 100
    maximum_ece: Decimal = Decimal("0.10")
    maximum_false_veto_rate: Decimal = Decimal("0.35")

    def __post_init__(self) -> None:
        if self.minimum_sample <= 0:
            raise ValueError("minimum_sample must be positive")
        if not self.factor_weights:
            raise ValueError("factor_weights cannot be empty")
        if any(weight < 0 for weight in self.factor_weights.values()):
            raise ValueError("factor weights cannot be negative")
        total = sum(self.factor_weights.values(), Decimal("0"))
        if total <= 0:
            raise ValueError("factor weights must sum to a positive value")

    def normalized_weights(self) -> dict[str, Decimal]:
        total = sum(self.factor_weights.values(), Decimal("0"))
        return {name: weight / total for name, weight in sorted(self.factor_weights.items())}


@dataclass(frozen=True)
class RegimeProofAssessment:
    regime: MarketRegime
    authority: RegimeAuthority
    proof_verdict: ProofVerdict
    sample_size: int
    reason_codes: tuple[str, ...]


def assess_regime_authority(
    *,
    regime: MarketRegime,
    report: ProofReport,
    profile: RegimeWeightProfile,
    canary_evidence: bool = False,
) -> RegimeProofAssessment:
    if profile.regime is not regime:
        raise ValueError("profile regime does not match requested regime")

    reasons: list[str] = []
    if report.n < profile.minimum_sample:
        reasons.append("REGIME_SAMPLE_INSUFFICIENT")
    if report.expected_calibration_error > profile.maximum_ece:
        reasons.append("REGIME_CALIBRATION_TOO_WEAK")
    if report.false_veto_rate > profile.maximum_false_veto_rate:
        reasons.append("REGIME_FALSE_VETO_TOO_HIGH")

    if report.verdict is ProofVerdict.WEAK:
        reasons.append("REGIME_PROOF_WEAK")
        authority = RegimeAuthority.BLOCKED
    elif report.verdict is ProofVerdict.INSUFFICIENT or report.n < profile.minimum_sample:
        authority = RegimeAuthority.SHADOW_ONLY
    elif reasons:
        authority = RegimeAuthority.ASSISTED
    elif report.verdict is ProofVerdict.STRONG and canary_evidence:
        authority = RegimeAuthority.LIVE_CANARY
    else:
        authority = RegimeAuthority.ASSISTED

    return RegimeProofAssessment(
        regime=regime,
        authority=authority,
        proof_verdict=report.verdict,
        sample_size=report.n,
        reason_codes=tuple(reasons),
    )


def require_same_regime_evidence(*, source_regime: MarketRegime, target_regime: MarketRegime) -> None:
    if source_regime is not target_regime:
        raise ValueError("proof authority cannot be transferred across market regimes")
