from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

from .controlled_unwind import UnwindPlan, UnwindPosition, build_unwind_plan

TransitionState = Literal["STABLE", "BOUNDARY", "UNSTABLE", "CONTAMINATED"]
LifecycleAction = Literal["KEEP", "DEFEND", "DE_RISK", "EMERGENCY_UNWIND", "BLOCK"]
RestingOrderRole = Literal["ENTRY", "ADD", "EXIT", "STOP_LOSS", "TAKE_PROFIT"]
Aggressiveness = Literal["PASSIVE", "AGGRESSIVE"]


@dataclass(frozen=True)
class RestingOrder:
    order_id: str
    symbol: str
    role: RestingOrderRole
    aggressiveness: Aggressiveness
    reduce_only: bool


@dataclass(frozen=True)
class TransitionOrderLifecycleDecision:
    action: LifecycleAction
    allow_new_entries: bool
    allow_add_to_position: bool
    cancel_order_ids: tuple[str, ...]
    preserve_protective_order_ids: tuple[str, ...]
    target_effective_leverage: Decimal | None
    unwind_plan: UnwindPlan | None
    reason: str


def _validate_orders(orders: Sequence[RestingOrder]) -> None:
    ids = [o.order_id for o in orders]
    if len(ids) != len(set(ids)):
        raise ValueError("duplicate resting order ids are not allowed")


def govern_transition_order_lifecycle(
    *,
    transition_state: TransitionState,
    resting_orders: Sequence[RestingOrder],
    positions: Sequence[UnwindPosition],
    equity_usd: Decimal,
    current_effective_leverage: Decimal,
    provenance_valid: bool = True,
    boundary_target_leverage: Decimal = Decimal("1.10"),
    unstable_target_leverage: Decimal = Decimal("0.75"),
) -> TransitionOrderLifecycleDecision:
    """Govern already-open exposure when market context transitions.

    Protective orders are never cancelled by this layer. Boundary conditions cancel
    aggressive/new-risk resting orders and prohibit pyramiding. Unstable conditions
    additionally request controlled deleveraging. Contaminated classifier state fails
    closed and requests an emergency unwind because the routing context itself is not
    trustworthy.
    """
    if equity_usd <= 0:
        raise ValueError("equity_usd must be positive")
    if current_effective_leverage < 0:
        raise ValueError("current_effective_leverage must be non-negative")
    _validate_orders(resting_orders)

    protective = tuple(
        o.order_id for o in resting_orders if o.role in {"STOP_LOSS", "TAKE_PROFIT"}
    )

    if not provenance_valid or transition_state == "CONTAMINATED":
        cancel = tuple(
            o.order_id
            for o in resting_orders
            if o.order_id not in protective and not o.reduce_only
        )
        plan = build_unwind_plan(
            equity_usd=equity_usd,
            positions=positions,
            target_effective_leverage=Decimal("0"),
            emergency=True,
        ) if positions else None
        return TransitionOrderLifecycleDecision(
            action="EMERGENCY_UNWIND",
            allow_new_entries=False,
            allow_add_to_position=False,
            cancel_order_ids=cancel,
            preserve_protective_order_ids=protective,
            target_effective_leverage=Decimal("0"),
            unwind_plan=plan,
            reason="classifier provenance is invalid/contaminated; preserve protection and flatten exposure safely",
        )

    if transition_state == "UNSTABLE":
        cancel = tuple(
            o.order_id
            for o in resting_orders
            if o.order_id not in protective and (o.role in {"ENTRY", "ADD"} or not o.reduce_only)
        )
        plan = build_unwind_plan(
            equity_usd=equity_usd,
            positions=positions,
            target_effective_leverage=unstable_target_leverage,
            emergency=False,
        ) if positions else None
        return TransitionOrderLifecycleDecision(
            action="DE_RISK",
            allow_new_entries=False,
            allow_add_to_position=False,
            cancel_order_ids=cancel,
            preserve_protective_order_ids=protective,
            target_effective_leverage=unstable_target_leverage,
            unwind_plan=plan,
            reason="unstable regime: cancel new-risk orders and deleverage existing exposure",
        )

    if transition_state == "BOUNDARY":
        cancel = tuple(
            o.order_id
            for o in resting_orders
            if o.order_id not in protective
            and (
                o.role == "ADD"
                or (o.role == "ENTRY" and o.aggressiveness == "AGGRESSIVE")
            )
        )
        plan = None
        if positions and current_effective_leverage > boundary_target_leverage:
            plan = build_unwind_plan(
                equity_usd=equity_usd,
                positions=positions,
                target_effective_leverage=boundary_target_leverage,
                emergency=False,
            )
        return TransitionOrderLifecycleDecision(
            action="DEFEND",
            allow_new_entries=True,
            allow_add_to_position=False,
            cancel_order_ids=cancel,
            preserve_protective_order_ids=protective,
            target_effective_leverage=boundary_target_leverage,
            unwind_plan=plan,
            reason="boundary regime: no pyramiding, no aggressive resting entry, optional controlled deleveraging",
        )

    return TransitionOrderLifecycleDecision(
        action="KEEP",
        allow_new_entries=True,
        allow_add_to_position=True,
        cancel_order_ids=(),
        preserve_protective_order_ids=protective,
        target_effective_leverage=None,
        unwind_plan=None,
        reason="stable regime: preserve existing order/position lifecycle",
    )
