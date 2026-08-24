from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from .environment_contract import EnvironmentValidation
from .provider_activation import ProviderActivationReport
from .runtime_preflight import RuntimePreflight


PROMOTION_AUTHORITY_VERSION = "promotion-authority-v1"


class PromotionStage(StrEnum):
    PAPER = "PAPER"
    SHADOW = "SHADOW"
    ASSISTED = "ASSISTED"
    LIVE_CANARY = "LIVE_CANARY"
    AUTONOMOUS = "AUTONOMOUS"


_STAGE_ORDER = {
    PromotionStage.PAPER: 0,
    PromotionStage.SHADOW: 1,
    PromotionStage.ASSISTED: 2,
    PromotionStage.LIVE_CANARY: 3,
    PromotionStage.AUTONOMOUS: 4,
}


@dataclass(slots=True, frozen=True)
class PromotionDecision:
    allowed: bool
    from_stage: PromotionStage
    to_stage: PromotionStage
    blockers: tuple[str, ...]
    version: str = PROMOTION_AUTHORITY_VERSION


def evaluate_promotion(
    *,
    from_stage: PromotionStage,
    to_stage: PromotionStage,
    environment: EnvironmentValidation,
    preflight: RuntimePreflight,
    providers: ProviderActivationReport,
    operator_approved: bool,
    allow_autonomous: bool = False,
) -> PromotionDecision:
    blockers: list[str] = []
    delta = _STAGE_ORDER[to_stage] - _STAGE_ORDER[from_stage]

    if delta != 1:
        blockers.append("PROMOTION_MUST_ADVANCE_EXACTLY_ONE_STAGE")

    if not environment.valid:
        blockers.append("ENVIRONMENT_CONTRACT_FAILED")
        blockers.extend(f"ENV_MISSING:{name}" for name in environment.missing)
        blockers.extend(f"ENV_FORBIDDEN:{name}" for name in environment.forbidden)

    if not preflight.ready:
        blockers.append("RUNTIME_PREFLIGHT_FAILED")
        blockers.extend(f"PREFLIGHT:{item}" for item in preflight.blockers)

    if to_stage in {PromotionStage.ASSISTED, PromotionStage.LIVE_CANARY, PromotionStage.AUTONOMOUS}:
        if not operator_approved:
            blockers.append("OPERATOR_APPROVAL_REQUIRED")

    if to_stage in {PromotionStage.LIVE_CANARY, PromotionStage.AUTONOMOUS}:
        if not providers.active_for_decision:
            blockers.append("NO_DECISION_ACTIVE_PROVIDER")
        if providers.blocked:
            blockers.extend(f"PROVIDER:{item}" for item in providers.blocked)

    if to_stage is PromotionStage.AUTONOMOUS and not allow_autonomous:
        blockers.append("AUTONOMOUS_NOT_ENABLED_BY_POLICY")

    blockers = list(dict.fromkeys(blockers))
    return PromotionDecision(not blockers, from_stage, to_stage, tuple(blockers))
