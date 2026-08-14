from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal
from typing import Sequence

import asyncpg

from .walk_forward_validation import TradeOutcome, WalkForwardResult, evaluate_walk_forward


@dataclass(frozen=True)
class WalkForwardKey:
    exchange: str
    symbol: str
    strategy_mode: str
    primary_regime: str


class WalkForwardGovernor:
    """Compute and persist strictly chronological champion/challenger state from shadow outcomes."""

    def __init__(self, pool: asyncpg.Pool, *, train_size: int = 300, eval_size: int = 100):
        self.pool = pool
        self.train_size = max(100, train_size)
        self.eval_size = max(50, eval_size)

    async def evaluate(self, key: WalkForwardKey) -> WalkForwardResult:
        required = self.train_size + self.eval_size
        async with self.pool.acquire() as conn:
            rows = await conn.fetch(
                """select net_return_bps, net_pnl_usd, closed_at
                   from veto.shadow_trade_results
                   where exchange=$1 and symbol=$2 and strategy_mode=$3 and closed_at is not null
                     and coalesce(metadata->'regime'->>'primary', metadata->>'primary_regime', 'UNKNOWN')=$4
                   order by closed_at asc
                   limit $5""",
                key.exchange,key.symbol,key.strategy_mode,key.primary_regime,required,
            )
        outcomes = [TradeOutcome(Decimal(str(r['net_return_bps'] or 0)), Decimal(str(r['net_pnl_usd'] or 0)) > 0) for r in rows]
        result = evaluate_walk_forward(outcomes, train_size=self.train_size, eval_size=self.eval_size)
        await self.persist(key, result, rows[-1]['closed_at'] if rows else None)
        return result

    async def persist(self, key: WalkForwardKey, result: WalkForwardResult, evaluated_through: datetime | None) -> None:
        async with self.pool.acquire() as conn:
            await conn.execute(
                """insert into veto.strategy_walk_forward_status(
                     exchange,symbol,strategy_mode,primary_regime,role,train_n,eval_n,train_mean_bps,
                     eval_mean_bps,eval_win_rate,eval_max_drawdown_bps,stability_ratio,evaluated_through,updated_at)
                   values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,now())
                   on conflict(exchange,symbol,strategy_mode,primary_regime) do update set
                     role=excluded.role,train_n=excluded.train_n,eval_n=excluded.eval_n,
                     train_mean_bps=excluded.train_mean_bps,eval_mean_bps=excluded.eval_mean_bps,
                     eval_win_rate=excluded.eval_win_rate,eval_max_drawdown_bps=excluded.eval_max_drawdown_bps,
                     stability_ratio=excluded.stability_ratio,evaluated_through=excluded.evaluated_through,
                     updated_at=now()""",
                key.exchange,key.symbol,key.strategy_mode,key.primary_regime,result.role,
                result.train.n,result.evaluation.n,result.train.mean_bps,result.evaluation.mean_bps,
                result.evaluation.win_rate,result.evaluation.max_drawdown_bps,result.stability_ratio,
                evaluated_through,
            )

    async def live_eligible(self, key: WalkForwardKey) -> bool:
        async with self.pool.acquire() as conn:
            value = await conn.fetchval(
                """select live_eligible from veto.strategy_live_eligibility
                   where exchange=$1 and symbol=$2 and strategy_mode=$3 and primary_regime=$4""",
                key.exchange,key.symbol,key.strategy_mode,key.primary_regime,
            )
        return bool(value)
