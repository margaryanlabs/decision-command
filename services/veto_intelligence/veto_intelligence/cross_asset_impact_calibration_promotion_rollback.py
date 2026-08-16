from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

PromotionState = Literal["PROBATION", "STABLE", "ROLLBACK", "CONTAMINATED", "INSUFFICIENT"]
PromotionAction = Literal["HOLD", "KEEP", "ROLLBACK_TO_SHADOW", "BLOCK"]


@dataclass(frozen=True)
class PostRestoreBatch:
    batch_id: str
    window_id: str
    realized_to_expected_slippage: Decimal
    realized_to_expected_impact: Decimal
    provenance_hash: str


@dataclass(frozen=True)
class CalibrationPromotionDecision:
    state: PromotionState
    action: PromotionAction
    participation_cap: Decimal
    batches: int
    independent_windows: int
    median_slippage_ratio: Decimal
    median_impact_ratio: Decimal
    worst_ratio: Decimal
    reason: str


def assess_calibration_promotion(
    batches: Sequence[PostRestoreBatch],
    *,
    upstream_participation_cap: Decimal,
    probation_cap: Decimal = Decimal("0.025"),
    rollback_shadow_cap: Decimal = Decimal("0.01"),
    min_probation_batches: int = 8,
    min_stable_batches: int = 20,
    min_stable_windows: int = 4,
    watch_ratio: Decimal = Decimal("1.25"),
    rollback_ratio: Decimal = Decimal("1.50"),
    provenance_valid: bool = True,
) -> CalibrationPromotionDecision:
    if upstream_participation_cap < 0:
        raise ValueError("upstream_participation_cap must be non-negative")
    if not provenance_valid:
        return _decision("CONTAMINATED", "BLOCK", Decimal("0"), batches, "promotion provenance invalid")

    ids = [b.batch_id for b in batches]
    prov = [b.provenance_hash for b in batches]
    if len(ids) != len(set(ids)) or len(prov) != len(set(prov)) or any(not p for p in prov):
        return _decision("CONTAMINATED", "BLOCK", Decimal("0"), batches, "duplicate/missing batch or provenance")
    if any(b.realized_to_expected_slippage <= 0 or b.realized_to_expected_impact <= 0 for b in batches):
        return _decision("CONTAMINATED", "BLOCK", Decimal("0"), batches, "invalid realized/expected ratio")

    if len(batches) < min_probation_batches:
        return _decision("INSUFFICIENT", "HOLD", Decimal("0"), batches, "not enough post-restore batches for probation")

    slip = _median([b.realized_to_expected_slippage for b in batches])
    impact = _median([b.realized_to_expected_impact for b in batches])
    worst = max(max(b.realized_to_expected_slippage, b.realized_to_expected_impact) for b in batches)
    windows = len({b.window_id for b in batches})

    if worst >= rollback_ratio or slip >= rollback_ratio or impact >= rollback_ratio:
        return CalibrationPromotionDecision(
            "ROLLBACK", "ROLLBACK_TO_SHADOW", min(upstream_participation_cap, rollback_shadow_cap),
            len(batches), windows, slip, impact, worst,
            "post-restore production outcomes materially diverged from the restored impact curve",
        )

    if len(batches) < min_stable_batches or windows < min_stable_windows or slip >= watch_ratio or impact >= watch_ratio:
        return CalibrationPromotionDecision(
            "PROBATION", "HOLD", min(upstream_participation_cap, probation_cap),
            len(batches), windows, slip, impact, worst,
            "restored calibration remains under post-restore probation",
        )

    return CalibrationPromotionDecision(
        "STABLE", "KEEP", upstream_participation_cap,
        len(batches), windows, slip, impact, worst,
        "post-restore production batches confirm the restored impact curve",
    )


def _median(values: Sequence[Decimal]) -> Decimal:
    ordered = sorted(values)
    return ordered[len(ordered) // 2] if ordered else Decimal("1")


def _decision(state: PromotionState, action: PromotionAction, cap: Decimal, batches: Sequence[PostRestoreBatch], reason: str) -> CalibrationPromotionDecision:
    windows = len({b.window_id for b in batches}) if batches else 0
    return CalibrationPromotionDecision(state, action, cap, len(batches), windows, Decimal("1"), Decimal("1"), Decimal("1"), reason)
