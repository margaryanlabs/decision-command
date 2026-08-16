from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

CanaryStage = Literal["SHADOW", "ONE_PERCENT", "FIVE_PERCENT", "CONTROLLED"]
CanaryAction = Literal["HOLD", "ADVANCE", "ROLLBACK", "BLOCK"]

_STAGE_CAP = {
    "SHADOW": Decimal("0"),
    "ONE_PERCENT": Decimal("0.01"),
    "FIVE_PERCENT": Decimal("0.05"),
    "CONTROLLED": Decimal("0.10"),
}
_NEXT_STAGE = {
    "SHADOW": "ONE_PERCENT",
    "ONE_PERCENT": "FIVE_PERCENT",
    "FIVE_PERCENT": "CONTROLLED",
    "CONTROLLED": "CONTROLLED",
}


@dataclass(frozen=True)
class CanaryObservation:
    change_id: str
    stage: CanaryStage
    observed_episodes: int
    independent_windows: int
    expected_cost_bps: Decimal
    realized_cost_bps: Decimal
    expected_loss_bps: Decimal
    realized_loss_bps: Decimal
    behavior_divergence: Decimal
    safety_invariants_ok: bool
    reconciliation_ok: bool
    protective_orders_ok: bool
    provenance_valid: bool


@dataclass(frozen=True)
class CanaryDecision:
    change_id: str
    current_stage: CanaryStage
    action: CanaryAction
    next_stage: CanaryStage
    max_allocation: Decimal
    reason: str


def evaluate_change_canary(
    observation: CanaryObservation,
    *,
    upstream_cap: Decimal,
    min_episodes: int = 30,
    min_windows: int = 3,
    max_behavior_divergence: Decimal = Decimal("0.20"),
    max_cost_overrun_bps: Decimal = Decimal("2.0"),
    max_loss_overrun_bps: Decimal = Decimal("3.0"),
) -> CanaryDecision:
    """Fail-closed staged rollout for validated architecture changes.

    This gate never raises risk above upstream_cap or the stage cap. Any hard safety
    invariant failure rolls the change back to SHADOW immediately.
    """
    upstream = max(Decimal("0"), Decimal(upstream_cap))
    if not observation.provenance_valid:
        return CanaryDecision(observation.change_id, observation.stage, "BLOCK", "SHADOW", Decimal("0"), "invalid canary provenance")
    if not (observation.safety_invariants_ok and observation.reconciliation_ok and observation.protective_orders_ok):
        return CanaryDecision(observation.change_id, observation.stage, "ROLLBACK", "SHADOW", Decimal("0"), "hard execution safety invariant failed")

    cost_overrun = Decimal(observation.realized_cost_bps) - Decimal(observation.expected_cost_bps)
    loss_overrun = Decimal(observation.realized_loss_bps) - Decimal(observation.expected_loss_bps)
    if Decimal(observation.behavior_divergence) > Decimal(max_behavior_divergence):
        return CanaryDecision(observation.change_id, observation.stage, "ROLLBACK", "SHADOW", Decimal("0"), "realized behavior diverged materially from expected behavior")
    if cost_overrun > Decimal(max_cost_overrun_bps):
        return CanaryDecision(observation.change_id, observation.stage, "ROLLBACK", "SHADOW", Decimal("0"), "execution cost overrun exceeded canary tolerance")
    if loss_overrun > Decimal(max_loss_overrun_bps):
        return CanaryDecision(observation.change_id, observation.stage, "ROLLBACK", "SHADOW", Decimal("0"), "realized loss exceeded expected canary envelope")

    stage_cap = _STAGE_CAP[observation.stage]
    current_cap = min(upstream, stage_cap)
    if observation.observed_episodes < min_episodes or observation.independent_windows < min_windows:
        return CanaryDecision(observation.change_id, observation.stage, "HOLD", observation.stage, current_cap, "insufficient canary evidence to advance")

    next_stage = _NEXT_STAGE[observation.stage]
    if next_stage == observation.stage:
        return CanaryDecision(observation.change_id, observation.stage, "HOLD", observation.stage, current_cap, "controlled canary remains bounded by upstream risk governance")
    next_cap = min(upstream, _STAGE_CAP[next_stage])
    return CanaryDecision(observation.change_id, observation.stage, "ADVANCE", next_stage, next_cap, "canary evidence passed; advance one stage only")
