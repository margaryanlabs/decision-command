from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

import asyncpg

Choice = Literal["SCALP","INTRADAY","NO_TRADE"]


@dataclass(frozen=True)
class StrategyChoice:
    choice: Choice
    reason: str
    sample_size: int
    win_rate: Decimal | None
    avg_net_return_bps: Decimal | None
    confidence: Decimal


class AdaptiveStrategySelector:
    """Select a trading horizon only from VETO's own regime-conditioned evidence.

    It fails closed to NO_TRADE when sample support or realized net edge is weak.
    """

    def __init__(self, pool: asyncpg.Pool, *, min_sample: int = 100, min_win_rate: Decimal = Decimal("0.50"), min_avg_net_bps: Decimal = Decimal("0")):
        self.pool = pool
        self.min_sample = min_sample
        self.min_win_rate = min_win_rate
        self.min_avg_net_bps = min_avg_net_bps

    async def choose(self, *, exchange: str, symbol: str, primary_regime: str) -> StrategyChoice:
        async with self.pool.acquire() as conn:
            rows = await conn.fetch(
                """select strategy_mode,closed_trades,win_rate,avg_net_return_bps,return_volatility_bps
                   from veto.shadow_regime_strategy_performance
                   where exchange=$1 and symbol=$2 and primary_regime=$3
                   order by avg_net_return_bps desc nulls last""",
                exchange, symbol, primary_regime,
            )
        eligible=[]
        for row in rows:
            n=int(row['closed_trades'] or 0); wr=Decimal(str(row['win_rate'])) if row['win_rate'] is not None else None
            avg=Decimal(str(row['avg_net_return_bps'])) if row['avg_net_return_bps'] is not None else None
            if n < self.min_sample or wr is None or avg is None: continue
            if wr < self.min_win_rate or avg <= self.min_avg_net_bps: continue
            vol=Decimal(str(row['return_volatility_bps'] or 0))
            quality = avg / (Decimal('1') + abs(vol))
            eligible.append((quality,row,n,wr,avg))
        if not eligible:
            return StrategyChoice('NO_TRADE','No regime-conditioned strategy has sufficient positive net evidence.',0,None,None,Decimal('0'))
        eligible.sort(key=lambda x:x[0], reverse=True)
        _, row, n, wr, avg = eligible[0]
        confidence=min(Decimal('1'), Decimal(n)/Decimal(max(self.min_sample*5,1))) * max(Decimal('0'), min(Decimal('1'), wr))
        return StrategyChoice(str(row['strategy_mode']),f"Selected from VETO shadow evidence for {primary_regime}.",n,wr,avg,confidence)
