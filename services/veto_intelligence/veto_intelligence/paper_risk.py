from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable


PAPER_ACCOUNTING_VERSION = "paper-accounting-v1"
PAPER_RISK_VERSION = "paper-risk-v1"


@dataclass(frozen=True, slots=True)
class PaperPosition:
    symbol: str
    side: str
    size_base: float
    entry_price: float
    mark_price: float
    leverage: float
    instrument_mode: str = "PERPETUAL"
    margin_mode: str = "ISOLATED"

    def __post_init__(self) -> None:
        if self.side not in {"LONG", "SHORT"}:
            raise ValueError("side must be LONG or SHORT")
        if self.size_base <= 0:
            raise ValueError("size_base must be positive")
        if self.entry_price <= 0 or self.mark_price <= 0:
            raise ValueError("prices must be positive")
        if not 1 <= self.leverage <= 20:
            raise ValueError("leverage must be between 1x and 20x")
        if self.instrument_mode != "PERPETUAL":
            raise ValueError("PAPER accounting v1 supports PERPETUAL only")
        if self.margin_mode not in {"ISOLATED", "CROSS"}:
            raise ValueError("unsupported margin mode")

    @property
    def signed_quantity(self) -> float:
        return self.size_base if self.side == "LONG" else -self.size_base

    @property
    def notional_usd(self) -> float:
        return self.size_base * self.mark_price

    @property
    def initial_margin_usd(self) -> float:
        return self.notional_usd / self.leverage

    @property
    def unrealized_pnl_usd(self) -> float:
        direction = 1.0 if self.side == "LONG" else -1.0
        return direction * (self.mark_price - self.entry_price) * self.size_base


@dataclass(frozen=True, slots=True)
class PaperFill:
    symbol: str
    side: str
    quantity: float
    reference_price: float
    fill_price: float
    leverage: float
    instrument_mode: str = "PERPETUAL"
    margin_mode: str = "ISOLATED"

    def __post_init__(self) -> None:
        if self.side not in {"BUY", "SELL"}:
            raise ValueError("fill side must be BUY or SELL")
        if self.quantity <= 0:
            raise ValueError("fill quantity must be positive")
        if self.reference_price <= 0 or self.fill_price <= 0:
            raise ValueError("fill prices must be positive")
        if not 1 <= self.leverage <= 20:
            raise ValueError("leverage must be between 1x and 20x")
        if self.instrument_mode != "PERPETUAL":
            raise ValueError("PAPER accounting v1 supports PERPETUAL only")

    @property
    def signed_quantity(self) -> float:
        return self.quantity if self.side == "BUY" else -self.quantity

    @property
    def modeled_transaction_cost_usd(self) -> float:
        return abs(self.fill_price - self.reference_price) * self.quantity


@dataclass(frozen=True, slots=True)
class PaperFillApplication:
    position: PaperPosition | None
    realized_pnl_delta_usd: float
    modeled_transaction_cost_usd: float
    closed_quantity: float
    opened_quantity: float
    flipped: bool
    version: str = PAPER_ACCOUNTING_VERSION


def apply_perpetual_fill(existing: PaperPosition | None, fill: PaperFill) -> PaperFillApplication:
    if existing is not None:
        if existing.symbol != fill.symbol:
            raise ValueError("fill symbol does not match existing position")
        if existing.instrument_mode != "PERPETUAL" or fill.instrument_mode != "PERPETUAL":
            raise ValueError("PAPER accounting v1 supports PERPETUAL only")
        if existing.margin_mode != fill.margin_mode:
            raise ValueError("margin mode changes require an explicit flat transition")

    old_signed = existing.signed_quantity if existing else 0.0
    fill_signed = fill.signed_quantity

    if abs(old_signed) < 1e-12:
        opened = abs(fill_signed)
        position = PaperPosition(
            symbol=fill.symbol,
            side="LONG" if fill_signed > 0 else "SHORT",
            size_base=opened,
            entry_price=fill.fill_price,
            mark_price=fill.fill_price,
            leverage=fill.leverage,
            instrument_mode=fill.instrument_mode,
            margin_mode=fill.margin_mode,
        )
        return PaperFillApplication(position, 0.0, fill.modeled_transaction_cost_usd, 0.0, opened, False)

    if old_signed * fill_signed > 0:
        old_qty = abs(old_signed)
        add_qty = abs(fill_signed)
        total_qty = old_qty + add_qty
        weighted_entry = (existing.entry_price * old_qty + fill.fill_price * add_qty) / total_qty
        position = PaperPosition(
            symbol=fill.symbol,
            side=existing.side,
            size_base=total_qty,
            entry_price=weighted_entry,
            mark_price=fill.fill_price,
            leverage=max(existing.leverage, fill.leverage),
            instrument_mode="PERPETUAL",
            margin_mode=existing.margin_mode,
        )
        return PaperFillApplication(position, 0.0, fill.modeled_transaction_cost_usd, 0.0, add_qty, False)

    old_qty = abs(old_signed)
    fill_qty = abs(fill_signed)
    closed = min(old_qty, fill_qty)
    direction = 1.0 if existing.side == "LONG" else -1.0
    realized = direction * (fill.fill_price - existing.entry_price) * closed
    remainder = old_qty - closed
    excess = fill_qty - closed
    flipped = False
    opened = 0.0

    if remainder > 1e-12:
        position = PaperPosition(
            symbol=fill.symbol,
            side=existing.side,
            size_base=remainder,
            entry_price=existing.entry_price,
            mark_price=fill.fill_price,
            leverage=existing.leverage,
            instrument_mode="PERPETUAL",
            margin_mode=existing.margin_mode,
        )
    elif excess > 1e-12:
        flipped = True
        opened = excess
        position = PaperPosition(
            symbol=fill.symbol,
            side="LONG" if fill_signed > 0 else "SHORT",
            size_base=excess,
            entry_price=fill.fill_price,
            mark_price=fill.fill_price,
            leverage=fill.leverage,
            instrument_mode="PERPETUAL",
            margin_mode=fill.margin_mode,
        )
    else:
        position = None

    return PaperFillApplication(
        position=position,
        realized_pnl_delta_usd=round(realized, 12),
        modeled_transaction_cost_usd=fill.modeled_transaction_cost_usd,
        closed_quantity=closed,
        opened_quantity=opened,
        flipped=flipped,
    )


@dataclass(frozen=True, slots=True)
class PaperRiskPolicy:
    daily_loss_throttle_pct: float = 0.015
    daily_loss_halt_pct: float = 0.025
    drawdown_throttle_pct: float = 0.05
    drawdown_halt_pct: float = 0.08
    maximum_gross_leverage: float = 2.0
    maximum_margin_utilization_pct: float = 35.0
    maximum_position_pct_equity: float = 0.25
    max_consecutive_losses_before_throttle: int = 3
    max_consecutive_losses_before_halt: int = 5

    def __post_init__(self) -> None:
        if not 0 < self.daily_loss_throttle_pct < self.daily_loss_halt_pct < 1:
            raise ValueError("invalid daily-loss thresholds")
        if not 0 < self.drawdown_throttle_pct < self.drawdown_halt_pct < 1:
            raise ValueError("invalid drawdown thresholds")
        if self.maximum_gross_leverage <= 0:
            raise ValueError("maximum_gross_leverage must be positive")
        if not 0 < self.maximum_margin_utilization_pct <= 100:
            raise ValueError("maximum_margin_utilization_pct must be in (0,100]")
        if not 0 < self.maximum_position_pct_equity <= 1:
            raise ValueError("maximum_position_pct_equity must be in (0,1]")


@dataclass(frozen=True, slots=True)
class PaperRiskSnapshot:
    equity_usd: float
    session_start_equity_usd: float
    high_watermark_equity_usd: float
    gross_notional_usd: float
    margin_used_usd: float
    consecutive_losses: int
    kill_switch: bool
    source_fresh: bool = True

    def __post_init__(self) -> None:
        if self.equity_usd <= 0:
            raise ValueError("equity must be positive")
        if self.session_start_equity_usd <= 0 or self.high_watermark_equity_usd <= 0:
            raise ValueError("risk anchors must be positive")
        if self.high_watermark_equity_usd + 1e-9 < self.equity_usd:
            raise ValueError("high-watermark cannot be below equity")
        if self.gross_notional_usd < 0 or self.margin_used_usd < 0:
            raise ValueError("exposure values cannot be negative")
        if self.consecutive_losses < 0:
            raise ValueError("consecutive_losses cannot be negative")


@dataclass(frozen=True, slots=True)
class PaperRiskDecision:
    state: str
    allow_new_entries: bool
    risk_multiplier: float
    maximum_new_notional_usd: float
    reasons: tuple[str, ...]
    version: str = PAPER_RISK_VERSION


def evaluate_paper_risk(
    snapshot: PaperRiskSnapshot,
    *,
    proposed_notional_usd: float,
    policy: PaperRiskPolicy | None = None,
) -> PaperRiskDecision:
    policy = policy or PaperRiskPolicy()
    requested = max(0.0, float(proposed_notional_usd))
    reasons: list[str] = []
    daily_loss_pct = max(0.0, -(snapshot.equity_usd - snapshot.session_start_equity_usd) / snapshot.session_start_equity_usd)
    drawdown_pct = max(0.0, (snapshot.high_watermark_equity_usd - snapshot.equity_usd) / snapshot.high_watermark_equity_usd)
    gross_headroom = max(0.0, snapshot.equity_usd * policy.maximum_gross_leverage - snapshot.gross_notional_usd)
    margin_limit = snapshot.equity_usd * policy.maximum_margin_utilization_pct / 100.0
    margin_headroom = max(0.0, margin_limit - snapshot.margin_used_usd)
    position_limit = snapshot.equity_usd * policy.maximum_position_pct_equity

    if snapshot.kill_switch:
        reasons.append("PAPER_KILL_SWITCH")
    if not snapshot.source_fresh:
        reasons.append("PAPER_CONTEXT_STALE")
    if daily_loss_pct >= policy.daily_loss_halt_pct:
        reasons.append("PAPER_DAILY_LOSS_HALT")
    if drawdown_pct >= policy.drawdown_halt_pct:
        reasons.append("PAPER_DRAWDOWN_HALT")
    if snapshot.consecutive_losses >= policy.max_consecutive_losses_before_halt:
        reasons.append("PAPER_LOSS_STREAK_HALT")
    if gross_headroom <= 0:
        reasons.append("PAPER_GROSS_EXPOSURE_HALT")
    if margin_headroom <= 0:
        reasons.append("PAPER_MARGIN_UTILIZATION_HALT")
    if reasons:
        return PaperRiskDecision("VETO", False, 0.0, 0.0, tuple(reasons))

    multiplier = 1.0
    throttle_reasons: list[str] = []
    if daily_loss_pct >= policy.daily_loss_throttle_pct:
        multiplier *= 0.5
        throttle_reasons.append("PAPER_DAILY_LOSS_THROTTLE")
    if drawdown_pct >= policy.drawdown_throttle_pct:
        multiplier *= 0.5
        throttle_reasons.append("PAPER_DRAWDOWN_THROTTLE")
    if snapshot.consecutive_losses >= policy.max_consecutive_losses_before_throttle:
        multiplier *= 0.5
        throttle_reasons.append("PAPER_LOSS_STREAK_THROTTLE")

    # Exact leverage-specific margin checks remain a separate derivatives gate.
    structural_limit = min(gross_headroom, position_limit, margin_headroom)
    maximum = max(0.0, min(requested, structural_limit) * multiplier)
    if maximum <= 0:
        return PaperRiskDecision("VETO", False, 0.0, 0.0, ("PAPER_CAPACITY_EXHAUSTED",))
    state = "REDUCE" if maximum + 1e-9 < requested or throttle_reasons else "ALLOW"
    return PaperRiskDecision(state, True, multiplier, round(maximum, 2), tuple(throttle_reasons))


def aggregate_risk_snapshot(
    *,
    cash_usd: float,
    session_start_equity_usd: float,
    high_watermark_equity_usd: float,
    positions: Iterable[PaperPosition],
    consecutive_losses: int,
    kill_switch: bool,
    source_fresh: bool = True,
) -> PaperRiskSnapshot:
    rows = tuple(positions)
    unrealized = sum(row.unrealized_pnl_usd for row in rows)
    equity = float(cash_usd) + unrealized
    return PaperRiskSnapshot(
        equity_usd=equity,
        session_start_equity_usd=float(session_start_equity_usd),
        high_watermark_equity_usd=max(float(high_watermark_equity_usd), equity),
        gross_notional_usd=sum(row.notional_usd for row in rows),
        margin_used_usd=sum(row.initial_margin_usd for row in rows),
        consecutive_losses=int(consecutive_losses),
        kill_switch=bool(kill_switch),
        source_fresh=bool(source_fresh),
    )
