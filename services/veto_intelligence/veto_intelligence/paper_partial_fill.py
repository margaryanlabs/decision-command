from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Iterable

from .execution_control import paper_fill_price


PAPER_PARTIAL_FILL_VERSION = "paper-partial-fill-v1"


@dataclass(frozen=True, slots=True)
class ModeledSliceFill:
    sequence: int
    venue: str
    filled_notional_usd: float
    modeled_execution_cost_bps: float
    fill_price: float
    filled_quantity: float
    version: str = PAPER_PARTIAL_FILL_VERSION


@dataclass(frozen=True, slots=True)
class AggregateFill:
    filled_notional_usd: float
    filled_quantity: float
    average_fill_price: float
    fill_ratio: float
    state: str
    venues: tuple[str, ...]
    version: str = PAPER_PARTIAL_FILL_VERSION


def _number(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def build_modeled_slice_fills(
    *,
    approved_notional_usd: float,
    reference_price: float,
    side: str,
    venue_slices: Iterable[dict[str, Any]],
    fallback_execution_cost_bps: float,
) -> tuple[ModeledSliceFill, ...]:
    """Translate an observed execution plan into deterministic PAPER fills.

    This is intentionally not a stochastic exchange simulator. Each fill is
    bounded by the already-computed route slice and uses the route's modeled cost.
    Invalid or missing route slices fail closed by producing no fills.
    """
    if approved_notional_usd <= 0 or reference_price <= 0:
        return ()
    if fallback_execution_cost_bps < 0:
        return ()

    remaining = float(approved_notional_usd)
    fills: list[ModeledSliceFill] = []
    for raw in venue_slices:
        if remaining <= 1e-9:
            break
        if not isinstance(raw, dict):
            continue
        venue = str(raw.get("venue") or "").strip()
        planned_notional = _number(raw.get("notional_usd"))
        route_cost = _number(raw.get("estimated_cost_bps"))
        if not venue or planned_notional is None or planned_notional <= 0:
            continue
        cost = fallback_execution_cost_bps if route_cost is None else route_cost
        if cost < 0:
            continue
        clip = min(remaining, planned_notional)
        if clip <= 0:
            continue
        modeled_price = paper_fill_price(
            reference_price=reference_price,
            side=side,
            execution_cost_bps=cost,
        )
        if modeled_price <= 0:
            continue
        sequence = len(fills) + 1
        fills.append(
            ModeledSliceFill(
                sequence=sequence,
                venue=venue,
                filled_notional_usd=round(clip, 8),
                modeled_execution_cost_bps=round(cost, 6),
                fill_price=modeled_price,
                filled_quantity=round(clip / modeled_price, 12),
            )
        )
        remaining -= clip
    return tuple(fills)


def aggregate_modeled_fills(
    approved_notional_usd: float,
    fills: Iterable[ModeledSliceFill],
) -> AggregateFill | None:
    if approved_notional_usd <= 0:
        return None
    rows = tuple(fills)
    if not rows:
        return None
    total_notional = sum(row.filled_notional_usd for row in rows)
    total_quantity = sum(row.filled_quantity for row in rows)
    if total_notional <= 0 or total_quantity <= 0:
        return None
    tolerance = max(0.01, approved_notional_usd * 1e-6)
    if total_notional > approved_notional_usd + tolerance:
        state = "OVERFILLED"
    elif approved_notional_usd - total_notional > tolerance:
        state = "PARTIALLY_FILLED"
    else:
        state = "FILLED"
    return AggregateFill(
        filled_notional_usd=round(total_notional, 8),
        filled_quantity=round(total_quantity, 12),
        average_fill_price=round(total_notional / total_quantity, 8),
        fill_ratio=round(max(0.0, min(1.0, total_notional / approved_notional_usd)), 8),
        state=state,
        venues=tuple(dict.fromkeys(row.venue for row in rows)),
    )
