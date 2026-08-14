from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

from .shadow_execution import BookSnapshot, simulate_market_fill

LiquidityAction = Literal["ALLOW", "REDUCE", "NO_TRADE"]


@dataclass(frozen=True)
class LiquidityStressAssessment:
    action: LiquidityAction
    size_multiplier: Decimal
    stressed_fill_fraction: Decimal
    stressed_slippage_bps: Decimal
    depth_multiple: Decimal
    stop_gap_bps: Decimal
    liquidation_buffer_bps: Decimal | None
    reasons: tuple[str, ...]


def assess_liquidity_stress(
    *,
    book: BookSnapshot,
    entry_side: Literal["BUY", "SELL"],
    quantity: Decimal,
    stop_price: Decimal,
    reference_price: Decimal,
    expected_liquidation_price: Decimal | None,
    visible_depth_haircut: Decimal = Decimal("0.35"),
    max_stressed_slippage_bps: Decimal = Decimal("35"),
    hard_stressed_slippage_bps: Decimal = Decimal("75"),
    min_fill_fraction: Decimal = Decimal("0.90"),
    min_liquidation_buffer_bps: Decimal = Decimal("150"),
) -> LiquidityStressAssessment:
    """Stress emergency exit against a haircut version of visible order-book depth.

    The stress assumes only a fraction of displayed size remains when the position
    must be flattened. This is deliberately more conservative than entry simulation.
    """
    if quantity <= 0 or reference_price <= 0 or stop_price <= 0:
        return LiquidityStressAssessment("NO_TRADE", Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), None, ("invalid trade geometry",))
    haircut = min(Decimal("1"), max(Decimal("0.05"), visible_depth_haircut))
    stressed = BookSnapshot(
        bids=tuple(type(x)(x.price, x.qty * haircut) for x in book.bids),
        asks=tuple(type(x)(x.price, x.qty * haircut) for x in book.asks),
    )
    exit_side = "SELL" if entry_side == "BUY" else "BUY"
    fill = simulate_market_fill(stressed, side=exit_side, quantity=quantity)
    fill_fraction = fill.filled_qty / quantity if quantity > 0 else Decimal("0")
    slippage = abs(fill.slippage_bps_vs_mid or Decimal("0"))
    visible_exit_qty = sum((x.qty for x in (book.bids if exit_side == "SELL" else book.asks)), Decimal("0"))
    depth_multiple = visible_exit_qty / quantity if quantity > 0 else Decimal("0")
    stop_gap_bps = abs(reference_price - stop_price) / reference_price * Decimal("10000")
    liquidation_buffer = None
    if expected_liquidation_price is not None and expected_liquidation_price > 0:
        liquidation_buffer = abs(stop_price - expected_liquidation_price) / reference_price * Decimal("10000")

    reasons: list[str] = []
    hard = False
    reduce = False
    if fill_fraction < min_fill_fraction:
        hard = True; reasons.append("stressed book cannot fill enough of emergency exit")
    if slippage >= hard_stressed_slippage_bps:
        hard = True; reasons.append("emergency exit slippage exceeds hard limit")
    elif slippage > max_stressed_slippage_bps:
        reduce = True; reasons.append("emergency exit slippage is elevated")
    if depth_multiple < Decimal("2"):
        reduce = True; reasons.append("visible exit depth is thin relative to position")
    if liquidation_buffer is not None and liquidation_buffer < min_liquidation_buffer_bps:
        hard = True; reasons.append("stop is too close to estimated liquidation under stress")
    if stop_gap_bps < max(Decimal("5"), slippage * Decimal("1.5")):
        reduce = True; reasons.append("stressed execution noise is large relative to stop distance")

    if hard:
        return LiquidityStressAssessment("NO_TRADE", Decimal("0"), fill_fraction, slippage, depth_multiple, stop_gap_bps, liquidation_buffer, tuple(reasons))
    if reduce:
        multiplier = Decimal("0.50") if len(reasons) == 1 else Decimal("0.25")
        return LiquidityStressAssessment("REDUCE", multiplier, fill_fraction, slippage, depth_multiple, stop_gap_bps, liquidation_buffer, tuple(reasons))
    return LiquidityStressAssessment("ALLOW", Decimal("1"), fill_fraction, slippage, depth_multiple, stop_gap_bps, liquidation_buffer, ())
