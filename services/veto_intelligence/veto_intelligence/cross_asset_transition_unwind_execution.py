from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, ROUND_DOWN
from typing import Literal

TransitionState = Literal["BOUNDARY", "UNSTABLE", "CONTAMINATED"]
SliceStyle = Literal["PASSIVE", "IOC", "EMERGENCY_IOC", "BLOCK"]


@dataclass(frozen=True)
class UnwindLiquidity:
    visible_depth_usd: Decimal
    recent_volume_usd: Decimal
    spread_bps: Decimal
    expected_slippage_bps: Decimal
    liquidity_score: Decimal
    provenance_valid: bool = True


@dataclass(frozen=True)
class UnwindSlice:
    sequence: int
    notional_usd: Decimal
    style: SliceStyle
    max_participation_fraction: Decimal
    slippage_budget_bps: Decimal


@dataclass(frozen=True)
class TransitionUnwindExecutionPlan:
    state: Literal["READY", "HOLD", "BLOCK"]
    requested_reduction_usd: Decimal
    planned_reduction_usd: Decimal
    remaining_reduction_usd: Decimal
    participation_cap: Decimal
    slice_style: SliceStyle
    slices: tuple[UnwindSlice, ...]
    reason: str


def _floor_cents(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_DOWN)


def build_transition_unwind_execution_plan(
    *,
    transition_state: TransitionState,
    reduction_notional_usd: Decimal,
    liquidity: UnwindLiquidity,
    max_slices: int = 12,
    passive_participation_cap: Decimal = Decimal("0.05"),
    unstable_participation_cap: Decimal = Decimal("0.08"),
    emergency_participation_cap: Decimal = Decimal("0.15"),
    normal_slippage_budget_bps: Decimal = Decimal("5"),
    emergency_slippage_budget_bps: Decimal = Decimal("12"),
) -> TransitionUnwindExecutionPlan:
    """Create bounded unwind slices without allowing defensive execution to become the shock.

    Slice notional is capped by both visible depth and recent-volume participation.
    Boundary mode is passive-first. Unstable mode uses IOC because exposure reduction is
    more important than queue priority. Emergency mode increases participation but remains
    bounded. Invalid liquidity provenance blocks execution rather than guessing depth.
    """
    if reduction_notional_usd < 0:
        raise ValueError("reduction_notional_usd must be non-negative")
    if liquidity.visible_depth_usd < 0 or liquidity.recent_volume_usd < 0:
        raise ValueError("liquidity depth/volume must be non-negative")
    if max_slices <= 0:
        raise ValueError("max_slices must be positive")
    if reduction_notional_usd == 0:
        return TransitionUnwindExecutionPlan(
            state="READY", requested_reduction_usd=Decimal("0"), planned_reduction_usd=Decimal("0"),
            remaining_reduction_usd=Decimal("0"), participation_cap=Decimal("0"), slice_style="PASSIVE",
            slices=(), reason="no reduction is required",
        )
    if not liquidity.provenance_valid:
        return TransitionUnwindExecutionPlan(
            state="BLOCK", requested_reduction_usd=reduction_notional_usd, planned_reduction_usd=Decimal("0"),
            remaining_reduction_usd=reduction_notional_usd, participation_cap=Decimal("0"), slice_style="BLOCK",
            slices=(), reason="liquidity provenance is invalid; cannot size unwind safely",
        )
    if liquidity.visible_depth_usd <= 0 or liquidity.recent_volume_usd <= 0:
        return TransitionUnwindExecutionPlan(
            state="HOLD", requested_reduction_usd=reduction_notional_usd, planned_reduction_usd=Decimal("0"),
            remaining_reduction_usd=reduction_notional_usd, participation_cap=Decimal("0"), slice_style="BLOCK",
            slices=(), reason="liquidity is unavailable; preserve protective orders and wait for executable depth",
        )

    if transition_state == "BOUNDARY":
        participation = passive_participation_cap
        style: SliceStyle = "PASSIVE"
        slippage_budget = normal_slippage_budget_bps
        depth_fraction = Decimal("0.10")
    elif transition_state == "UNSTABLE":
        participation = unstable_participation_cap
        style = "IOC"
        slippage_budget = normal_slippage_budget_bps
        depth_fraction = Decimal("0.15")
    else:
        participation = emergency_participation_cap
        style = "EMERGENCY_IOC"
        slippage_budget = emergency_slippage_budget_bps
        depth_fraction = Decimal("0.25")

    # If observed slippage is already beyond the mode's budget, do not amplify the shock.
    if liquidity.expected_slippage_bps > slippage_budget and transition_state != "CONTAMINATED":
        return TransitionUnwindExecutionPlan(
            state="HOLD", requested_reduction_usd=reduction_notional_usd, planned_reduction_usd=Decimal("0"),
            remaining_reduction_usd=reduction_notional_usd, participation_cap=participation, slice_style=style,
            slices=(), reason="expected slippage exceeds unwind budget; wait for safer executable liquidity",
        )

    volume_cap = liquidity.recent_volume_usd * participation
    depth_cap = liquidity.visible_depth_usd * depth_fraction
    slice_cap = _floor_cents(min(volume_cap, depth_cap, reduction_notional_usd))
    if slice_cap <= 0:
        return TransitionUnwindExecutionPlan(
            state="HOLD", requested_reduction_usd=reduction_notional_usd, planned_reduction_usd=Decimal("0"),
            remaining_reduction_usd=reduction_notional_usd, participation_cap=participation, slice_style=style,
            slices=(), reason="calculated safe slice size is zero",
        )

    remaining = reduction_notional_usd
    slices: list[UnwindSlice] = []
    for sequence in range(1, max_slices + 1):
        if remaining <= 0:
            break
        amount = _floor_cents(min(slice_cap, remaining))
        if amount <= 0:
            break
        slices.append(UnwindSlice(
            sequence=sequence,
            notional_usd=amount,
            style=style,
            max_participation_fraction=participation,
            slippage_budget_bps=slippage_budget,
        ))
        remaining -= amount

    planned = reduction_notional_usd - max(Decimal("0"), remaining)
    state: Literal["READY", "HOLD", "BLOCK"] = "READY" if planned > 0 else "HOLD"
    reason = (
        "bounded liquidity-aware unwind slices prepared"
        if remaining <= 0
        else "partial bounded unwind prepared; re-observe liquidity before remaining reduction"
    )
    return TransitionUnwindExecutionPlan(
        state=state,
        requested_reduction_usd=reduction_notional_usd,
        planned_reduction_usd=planned,
        remaining_reduction_usd=max(Decimal("0"), remaining),
        participation_cap=participation,
        slice_style=style,
        slices=tuple(slices),
        reason=reason,
    )
