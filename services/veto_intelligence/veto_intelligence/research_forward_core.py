"""Scientific forward PAPER arithmetic — no order transport or live account authority.

Observe one FRESH canonical market snapshot at t; simulate any queued virtual
intent formed at t-1 using the newly observed mark at t. Then (and only then)
compute a new rule signal from observations <= t. Never replay old market data
as if it were prospective paper results. Long-only, no margin, no shorting.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, replace
from datetime import datetime, timedelta, timezone
from typing import Literal, Sequence

FORWARD_PROTOCOL = "veto-research-forward-v1"
STRATEGIES = ("sma", "breakout", "mean-reversion", "buy-hold", "cash")
MAX_SOURCE_AGE_SECONDS = 90.0
MAX_OBSERVATION_GAP_SECONDS = 240.0
MAX_DRAWDOWN_PCT = 25.0
Signal = Literal["BUY", "SELL"]


@dataclass(frozen=True, slots=True)
class ForwardModel:
    strategy: str
    cash: float
    quantity: float = 0.0
    basis: float = 0.0
    fees: float = 0.0
    realized: float = 0.0
    peak_equity: float = 0.0
    pending: Signal | None = None
    pending_at: datetime | None = None
    halted: bool = False


@dataclass(frozen=True, slots=True)
class ForwardFill:
    side: Signal
    signal_ts: datetime
    filled_ts: datetime
    reference_price: float
    filled_price: float
    quantity: float
    fee: float
    notional: float
    realized: float


@dataclass(frozen=True, slots=True)
class ForwardStep:
    model: ForwardModel
    fill: ForwardFill | None
    equity: float
    drawdown_pct: float
    pending_expired: bool
    observation_gap: bool


def _finite_positive(v: float) -> bool:
    return math.isfinite(v) and v > 0


def validate_observation(
    *,
    event_ts: datetime, now: datetime, reference_price: float,
    previous_ts: datetime | None = None,
) -> tuple[bool, str]:
    """Reject stale, future-dated, repeated or impossible observed marks."""
    if not _finite_positive(reference_price):
        return False, "INVALID_REFERENCE_MARK"
    if event_ts.tzinfo is None or now.tzinfo is None:
        return False, "MISSING_TIMEZONE"
    observed = event_ts.astimezone(timezone.utc)
    wall = now.astimezone(timezone.utc)
    age = (wall - observed).total_seconds()
    if age < -5:
        return False, "MARK_FROM_FUTURE"
    if age > MAX_SOURCE_AGE_SECONDS:
        return False, "STALE_MARK"
    if previous_ts is not None:
        if previous_ts.tzinfo is None:
            return False, "MISSING_PREVIOUS_TIMEZONE"
        if observed <= previous_ts.astimezone(timezone.utc):
            return False, "REPLAYED_MARK"
    return True, "FRESH_OBSERVATION"


def forward_signal(strategy: str, prices: Sequence[float], *, quantity: float) -> Signal | None:
    """Uses supplied past+current (never future) observed prices only."""
    if strategy not in STRATEGIES:
        raise ValueError("UNKNOWN_FORWARD_STRATEGY")
    if any(not _finite_positive(x) for x in prices):
        raise ValueError("INVALID_PRICE_HISTORY")
    if quantity < 0 or not math.isfinite(quantity):
        raise ValueError("INVALID_QUANTITY")
    if strategy == "cash":
        return None
    if strategy == "buy-hold":
        return "BUY" if quantity < 1e-10 else None
    if len(prices) < 22:
        return None
    current = prices[-1]
    if strategy == "sma":
        short = sum(prices[-8:]) / 8
        long = sum(prices[-21:]) / 21
        if quantity < 1e-10 and short > long * 1.001:
            return "BUY"
        if quantity >= 1e-10 and short < long * .999:
            return "SELL"
    elif strategy == "breakout":
        upper = max(prices[-21:-1])
        lower = min(prices[-11:-1])
        if quantity < 1e-10 and current > upper * 1.002:
            return "BUY"
        if quantity >= 1e-10 and current < lower * .998:
            return "SELL"
    elif strategy == "mean-reversion":
        mean = sum(prices[-21:]) / 21
        if quantity < 1e-10 and current < mean * .98:
            return "BUY"
        if quantity >= 1e-10 and current > mean * 1.005:
            return "SELL"
    return None


def next_forward_step(
    model: ForwardModel, *,
    prices: Sequence[float],
    event_ts: datetime,
    previous_ts: datetime | None,
    fee_bps: float = 10.,
    slippage_bps: float = 5.,
    max_drawdown_pct: float = MAX_DRAWDOWN_PCT,
) -> ForwardStep:
    """Pure replay-resistant transition for one NEW observation.

    Caller guarantees event_ts is accepted as a fresh source event, and must
    persist the model, observation and optional fill in ONE DB transaction.
    """
    if model.strategy not in STRATEGIES:
        raise ValueError("UNKNOWN_FORWARD_STRATEGY")
    if not prices or any(not _finite_positive(x) for x in prices):
        raise ValueError("INVALID_OBSERVATIONS")
    if event_ts.tzinfo is None:
        raise ValueError("MISSING_TIMEZONE")
    if previous_ts is not None and (previous_ts.tzinfo is None or event_ts <= previous_ts):
        raise ValueError("NON_MONOTONIC_OBSERVATION")
    if any(not math.isfinite(n) or n < 0 for n in (
        model.cash, model.quantity, model.basis, model.fees, model.peak_equity,
    )):
        raise ValueError("INVALID_MODEL_LEDGER")
    if model.pending and (model.pending not in ("BUY", "SELL") or model.pending_at is None):
        raise ValueError("INVALID_PENDING_INTENT")
    if any(not math.isfinite(n) or n < 0 or n > 200 for n in (fee_bps,slippage_bps)):
        raise ValueError("INVALID_COST_ASSUMPTION")
    if not (0 < max_drawdown_pct <= 100):
        raise ValueError("INVALID_DRAWDOWN_LIMIT")
    price = float(prices[-1])
    gap = previous_ts is not None and (event_ts-previous_ts).total_seconds() > MAX_OBSERVATION_GAP_SECONDS
    # A gap voids any previously queued order: a delayed quote is not a fill.
    expired = gap or (
        model.pending_at is not None and
        (event_ts-model.pending_at).total_seconds() > MAX_OBSERVATION_GAP_SECONDS
    )
    m = replace(model,pending=None,pending_at=None)
    fill: ForwardFill | None = None
    if not model.halted and model.pending is not None and not expired:
        rate = fee_bps / 10000.
        slip = slippage_bps / 10000.
        side = model.pending
        execution = price * (1 + slip if side == "BUY" else 1 - slip)
        if side == "BUY" and m.cash > .01:
            gross = m.cash
            fee = gross * rate
            qty = (gross - fee) / execution
            if qty > 0:
                m = replace(m,cash=0.,quantity=m.quantity+qty,basis=m.basis+gross,fees=m.fees+fee)
                fill = ForwardFill(side,model.pending_at,event_ts,price,execution,qty,fee,gross-fee,0.)
        elif side == "SELL" and m.quantity > 1e-10:
            qty = m.quantity
            gross = qty * execution
            fee = gross * rate
            net = gross - fee
            realized = net - m.basis
            m = replace(m,cash=m.cash+net,quantity=0.,basis=0.,fees=m.fees+fee,
                        realized=m.realized+realized)
            fill = ForwardFill(side,model.pending_at,event_ts,price,execution,qty,fee,gross,realized)
    equity = m.cash + m.quantity * price
    peak = max(m.peak_equity,equity)
    drawdown = 100 * (1-equity/peak) if peak>0 else 0.
    halted = m.halted or drawdown >= max_drawdown_pct
    m = replace(m,peak_equity=peak,halted=halted)
    # Require enough consecutive fresh observations; never warm the model from
    # data that existed before the experiment was registered.
    if not halted and not gap:
        side = forward_signal(m.strategy,prices,quantity=m.quantity)
        if side == "BUY" and m.cash > .01:
            m = replace(m,pending=side,pending_at=event_ts)
        elif side == "SELL" and m.quantity > 1e-10:
            m = replace(m,pending=side,pending_at=event_ts)
    return ForwardStep(m,fill,equity,drawdown,expired and model.pending is not None,gap)
