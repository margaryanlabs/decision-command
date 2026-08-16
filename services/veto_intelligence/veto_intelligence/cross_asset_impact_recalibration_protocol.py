from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

RecalibrationState = Literal["SHADOW_REBUILD", "PROBATION", "RESTORED", "BLOCKED", "CONTAMINATED"]
RecalibrationAction = Literal["SHADOW_ONLY", "PROBATION_ONLY", "RESTORE", "HOLD", "BLOCK"]


@dataclass(frozen=True)
class FreshImpactObservation:
    observation_id: str
    window_id: str
    slippage_ratio: Decimal
    impact_ratio: Decimal
    provenance_hash: str


@dataclass(frozen=True)
class ImpactRecalibrationDecision:
    state: RecalibrationState
    action: RecalibrationAction
    participation_cap: Decimal
    fresh_observations: int
    independent_windows: int
    slippage_multiplier: Decimal
    impact_multiplier: Decimal
    reason: str


def assess_fresh_recalibration(
    observations: Sequence[FreshImpactObservation],
    *,
    upstream_participation_cap: Decimal,
    holdout_passed: bool,
    provenance_valid: bool = True,
    min_shadow_observations: int = 30,
    min_shadow_windows: int = 4,
    min_restore_observations: int = 80,
    min_restore_windows: int = 8,
    shadow_cap: Decimal = Decimal("0.01"),
    probation_cap: Decimal = Decimal("0.025"),
) -> ImpactRecalibrationDecision:
    if upstream_participation_cap < 0:
        raise ValueError("upstream_participation_cap must be non-negative")
    if not provenance_valid:
        return _blocked("recalibration provenance is invalid")

    ids = [o.observation_id for o in observations]
    prov = [o.provenance_hash for o in observations]
    if len(ids) != len(set(ids)) or len(prov) != len(set(prov)) or any(not p for p in prov):
        return ImpactRecalibrationDecision("CONTAMINATED", "BLOCK", Decimal("0"), len(observations), 0, Decimal("1"), Decimal("1"), "duplicate/missing observation or provenance")
    if any(o.slippage_ratio <= 0 or o.impact_ratio <= 0 for o in observations):
        return _blocked("invalid realized/expected impact ratios")

    windows = len({o.window_id for o in observations})
    slip = _conservative_multiplier([o.slippage_ratio for o in observations])
    impact = _conservative_multiplier([o.impact_ratio for o in observations])

    if len(observations) < min_shadow_observations or windows < min_shadow_windows:
        return ImpactRecalibrationDecision("SHADOW_REBUILD", "SHADOW_ONLY", min(upstream_participation_cap, shadow_cap), len(observations), windows, slip, impact, "fresh evidence is still rebuilding the context-specific impact curve")

    if len(observations) < min_restore_observations or windows < min_restore_windows or not holdout_passed:
        return ImpactRecalibrationDecision("PROBATION", "PROBATION_ONLY", min(upstream_participation_cap, probation_cap), len(observations), windows, slip, impact, "fresh curve has minimum depth but has not completed restoration evidence")

    return ImpactRecalibrationDecision("RESTORED", "RESTORE", upstream_participation_cap, len(observations), windows, slip, impact, "fresh independent evidence and holdout validation restore the impact model")


def _conservative_multiplier(values: Sequence[Decimal]) -> Decimal:
    if not values:
        return Decimal("1")
    ordered = sorted(values)
    median = ordered[len(ordered) // 2]
    return max(Decimal("1"), min(Decimal("3"), median))


def _blocked(reason: str) -> ImpactRecalibrationDecision:
    return ImpactRecalibrationDecision("BLOCKED", "BLOCK", Decimal("0"), 0, 0, Decimal("1"), Decimal("1"), reason)
