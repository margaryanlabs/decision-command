from __future__ import annotations

from dataclasses import dataclass
from math import sqrt
from statistics import mean, pstdev
from typing import Iterable


PAPER_PERFORMANCE_VERSION = "paper-performance-v1"


@dataclass(slots=True, frozen=True)
class PaperTradeResult:
    decision_id: str
    asset: str
    regime: str
    gross_pnl_usd: float
    fees_usd: float
    slippage_usd: float
    funding_usd: float
    risk_usd: float
    holding_minutes: float

    @property
    def net_pnl_usd(self) -> float:
        return self.gross_pnl_usd - self.fees_usd - self.slippage_usd - self.funding_usd

    @property
    def r_multiple(self) -> float:
        return 0.0 if self.risk_usd <= 0 else self.net_pnl_usd / self.risk_usd


@dataclass(slots=True, frozen=True)
class PerformanceSummary:
    trades: int
    wins: int
    losses: int
    win_rate: float
    net_pnl_usd: float
    average_r: float
    expectancy_r: float
    profit_factor: float | None
    max_drawdown_usd: float
    max_drawdown_pct: float
    sharpe_like: float | None
    average_holding_minutes: float
    fees_slippage_funding_usd: float
    version: str = PAPER_PERFORMANCE_VERSION


def summarize_paper_performance(
    trades: Iterable[PaperTradeResult],
    *,
    starting_equity_usd: float,
) -> PerformanceSummary:
    rows = list(trades)
    if starting_equity_usd <= 0:
        raise ValueError("Starting equity must be positive")
    if not rows:
        return PerformanceSummary(0, 0, 0, 0.0, 0.0, 0.0, 0.0, None, 0.0, 0.0, None, 0.0, 0.0)

    net = [row.net_pnl_usd for row in rows]
    r_values = [row.r_multiple for row in rows]
    wins = [value for value in net if value > 0]
    losses = [value for value in net if value < 0]
    gross_profit = sum(wins)
    gross_loss = abs(sum(losses))
    profit_factor = None if gross_loss == 0 else gross_profit / gross_loss

    equity = starting_equity_usd
    peak = equity
    max_drawdown = 0.0
    max_drawdown_pct = 0.0
    returns: list[float] = []
    for pnl in net:
        previous = equity
        equity += pnl
        if previous > 0:
            returns.append(pnl / previous)
        peak = max(peak, equity)
        drawdown = peak - equity
        max_drawdown = max(max_drawdown, drawdown)
        if peak > 0:
            max_drawdown_pct = max(max_drawdown_pct, drawdown / peak)

    sharpe_like = None
    if len(returns) >= 2:
        sigma = pstdev(returns)
        if sigma > 0:
            sharpe_like = mean(returns) / sigma * sqrt(len(returns))

    total_costs = sum(row.fees_usd + row.slippage_usd + row.funding_usd for row in rows)
    return PerformanceSummary(
        trades=len(rows),
        wins=len(wins),
        losses=len(losses),
        win_rate=round(len(wins) / len(rows), 4),
        net_pnl_usd=round(sum(net), 2),
        average_r=round(mean(r_values), 4),
        expectancy_r=round(mean(r_values), 4),
        profit_factor=None if profit_factor is None else round(profit_factor, 4),
        max_drawdown_usd=round(max_drawdown, 2),
        max_drawdown_pct=round(max_drawdown_pct, 6),
        sharpe_like=None if sharpe_like is None else round(sharpe_like, 4),
        average_holding_minutes=round(mean(row.holding_minutes for row in rows), 2),
        fees_slippage_funding_usd=round(total_costs, 2),
    )


def summarize_by_regime(
    trades: Iterable[PaperTradeResult],
    *,
    starting_equity_usd: float,
) -> dict[str, PerformanceSummary]:
    grouped: dict[str, list[PaperTradeResult]] = {}
    for trade in trades:
        grouped.setdefault(trade.regime, []).append(trade)
    return {
        regime: summarize_paper_performance(rows, starting_equity_usd=starting_equity_usd)
        for regime, rows in grouped.items()
    }
