from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable


ORDERBOOK_IMPACT_VERSION = "orderbook-impact-v1"


@dataclass(slots=True, frozen=True)
class BookLevel:
    price: float
    quantity: float


@dataclass(slots=True, frozen=True)
class BookSnapshot:
    venue: str
    instrument_id: str
    bids: tuple[BookLevel, ...]
    asks: tuple[BookLevel, ...]
    # Quote notional per base unit is price for linear/spot books. For inverse
    # contracts, pass contract_value_usd explicitly and quantity is contracts.
    contract_value_usd: float | None = None


@dataclass(slots=True, frozen=True)
class FillEstimate:
    venue: str
    side: str
    requested_notional_usd: float
    filled_notional_usd: float
    fill_ratio: float
    vwap: float | None
    best_price: float | None
    slippage_bps: float | None
    levels_consumed: int
    version: str = ORDERBOOK_IMPACT_VERSION


def _level_notional(level: BookLevel, contract_value_usd: float | None) -> float:
    if level.price <= 0 or level.quantity <= 0:
        return 0.0
    if contract_value_usd is not None:
        return level.quantity * contract_value_usd
    return level.price * level.quantity


def estimate_fill(snapshot: BookSnapshot, *, side: str, notional_usd: float) -> FillEstimate:
    side = side.upper()
    if side not in {"BUY", "SELL"}:
        raise ValueError("side must be BUY or SELL")
    if notional_usd <= 0:
        raise ValueError("notional_usd must be positive")
    levels = snapshot.asks if side == "BUY" else snapshot.bids
    if not levels:
        return FillEstimate(snapshot.venue,side,notional_usd,0.0,0.0,None,None,None,0)
    best = levels[0].price if levels[0].price > 0 else None
    remaining = notional_usd
    filled = 0.0
    quote_value = 0.0
    base_or_contract_qty = 0.0
    consumed = 0
    for level in levels:
        available = _level_notional(level,snapshot.contract_value_usd)
        if available <= 0:
            continue
        take = min(remaining, available)
        if snapshot.contract_value_usd is not None:
            units = take / snapshot.contract_value_usd
        else:
            units = take / level.price
        quote_value += take
        base_or_contract_qty += units
        filled += take
        remaining -= take
        consumed += 1
        if remaining <= 1e-9:
            break
    vwap = None
    if base_or_contract_qty > 0:
        if snapshot.contract_value_usd is None:
            vwap = quote_value / base_or_contract_qty
        else:
            # For inverse contract books, price VWAP is quantity-weighted while
            # USD fill capacity comes from contract_value_usd.
            qty_used = 0.0
            px_qty = 0.0
            left = filled
            for level in levels[:consumed]:
                avail = _level_notional(level,snapshot.contract_value_usd)
                take = min(left,avail)
                qty = take/snapshot.contract_value_usd
                qty_used += qty; px_qty += qty*level.price; left -= take
                if left <= 1e-9: break
            vwap = px_qty/qty_used if qty_used>0 else None
    slip = None
    if best and vwap:
        raw = (vwap-best)/best*10_000 if side=="BUY" else (best-vwap)/best*10_000
        slip = max(0.0,raw)
    return FillEstimate(
        snapshot.venue,side,round(notional_usd,2),round(filled,2),
        round(min(1.0,filled/notional_usd),4),None if vwap is None else round(vwap,8),
        best,None if slip is None else round(slip,3),consumed,
    )


def capacity_at_slippage(
    snapshot: BookSnapshot,
    *,
    side: str,
    maximum_slippage_bps: float,
) -> float:
    if maximum_slippage_bps < 0:
        raise ValueError("maximum_slippage_bps must be non-negative")
    levels = snapshot.asks if side.upper()=="BUY" else snapshot.bids
    if not levels:
        return 0.0
    best=levels[0].price
    if best <= 0:
        return 0.0
    total=0.0
    for level in levels:
        if level.price <= 0:
            continue
        slip=(level.price-best)/best*10_000 if side.upper()=="BUY" else (best-level.price)/best*10_000
        if slip > maximum_slippage_bps:
            break
        total += _level_notional(level,snapshot.contract_value_usd)
    return round(total,2)


def parse_levels(rows: Iterable[object]) -> tuple[BookLevel, ...]:
    out=[]
    for row in rows:
        try:
            if isinstance(row,dict):
                price=float(row.get("px") or row.get("price") or row.get("p") or 0)
                qty=float(row.get("sz") or row.get("size") or row.get("qty") or row.get("q") or 0)
            else:
                values=list(row)  # type: ignore[arg-type]
                price=float(values[0]); qty=float(values[1])
            if price>0 and qty>0:
                out.append(BookLevel(price,qty))
        except (TypeError,ValueError,IndexError):
            continue
    return tuple(out)
