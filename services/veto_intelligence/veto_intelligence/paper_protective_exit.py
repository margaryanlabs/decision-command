from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Iterable

from .execution_control import paper_fill_price


PAPER_PROTECTIVE_EXIT_VERSION = "paper-protective-exit-v1"


@dataclass(frozen=True, slots=True)
class ProtectiveTrigger:
    kind: str
    exit_side: str
    trigger_price_usd: float
    observed_price_usd: float
    version: str = PAPER_PROTECTIVE_EXIT_VERSION


@dataclass(frozen=True, slots=True)
class ProtectiveSliceFill:
    sequence: int
    venue: str
    filled_quantity: float
    filled_notional_usd: float
    modeled_execution_cost_bps: float
    fill_price: float
    version: str = PAPER_PROTECTIVE_EXIT_VERSION


def _number(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def evaluate_protective_trigger(
    *,
    entry_side: str,
    stop_price_usd: float,
    target_price_usd: float,
    observed_price_usd: float,
) -> ProtectiveTrigger | None:
    side = entry_side.strip().upper()
    if side not in {"BUY", "SELL"}:
        raise ValueError("entry_side must be BUY or SELL")
    if min(stop_price_usd, target_price_usd, observed_price_usd) <= 0:
        raise ValueError("protective prices must be positive")
    if side == "BUY":
        if stop_price_usd >= target_price_usd:
            raise ValueError("LONG stop must be below target")
        if observed_price_usd <= stop_price_usd:
            return ProtectiveTrigger("STOP_LOSS", "SELL", stop_price_usd, observed_price_usd)
        if observed_price_usd >= target_price_usd:
            return ProtectiveTrigger("TAKE_PROFIT", "SELL", target_price_usd, observed_price_usd)
    else:
        if target_price_usd >= stop_price_usd:
            raise ValueError("SHORT target must be below stop")
        if observed_price_usd >= stop_price_usd:
            return ProtectiveTrigger("STOP_LOSS", "BUY", stop_price_usd, observed_price_usd)
        if observed_price_usd <= target_price_usd:
            return ProtectiveTrigger("TAKE_PROFIT", "BUY", target_price_usd, observed_price_usd)
    return None


def build_protective_quantity_fills(
    *,
    requested_quantity: float,
    reference_price: float,
    side: str,
    venue_slices: Iterable[dict[str, Any]],
    fallback_execution_cost_bps: float,
) -> tuple[ProtectiveSliceFill, ...]:
    """Build reduce-only modeled fills while preserving exact exit quantity.

    Venue slices express notional capacity. Capacity is converted to base quantity
    at the trigger reference price, then each fill's notional is derived from its
    adverse modeled fill price. This prevents slippage from changing exit quantity.
    """
    if requested_quantity <= 0 or reference_price <= 0 or fallback_execution_cost_bps < 0:
        return ()
    normalized_side = side.strip().upper()
    if normalized_side not in {"BUY", "SELL"}:
        return ()

    remaining = float(requested_quantity)
    output: list[ProtectiveSliceFill] = []
    for raw in venue_slices:
        if remaining <= 1e-12:
            break
        if not isinstance(raw, dict):
            continue
        venue = str(raw.get("venue") or "").strip()
        capacity_notional = _number(raw.get("notional_usd"))
        route_cost = _number(raw.get("estimated_cost_bps"))
        if not venue or capacity_notional is None or capacity_notional <= 0:
            continue
        cost = fallback_execution_cost_bps if route_cost is None else route_cost
        if cost < 0:
            continue
        capacity_quantity = capacity_notional / reference_price
        quantity = min(remaining, capacity_quantity)
        if quantity <= 0:
            continue
        fill_price = paper_fill_price(
            reference_price=reference_price,
            side=normalized_side,
            execution_cost_bps=cost,
        )
        output.append(ProtectiveSliceFill(
            sequence=len(output) + 1,
            venue=venue,
            filled_quantity=round(quantity, 12),
            filled_notional_usd=round(quantity * fill_price, 8),
            modeled_execution_cost_bps=round(cost, 6),
            fill_price=fill_price,
        ))
        remaining -= quantity
    return tuple(output)


def protective_fill_ratio(requested_quantity: float, fills: Iterable[ProtectiveSliceFill]) -> float:
    if requested_quantity <= 0:
        return 0.0
    filled = sum(row.filled_quantity for row in fills)
    return round(max(0.0, min(1.0, filled / requested_quantity)), 8)
