from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

import asyncpg

RegretAction = Literal["ALLOW", "REDUCE", "NO_TRADE"]


@dataclass(frozen=True)
class RegretAdmission:
    action: RegretAction
    size_multiplier: Decimal
    reason: str
    samples: int
    no_trade_best_share: Decimal
    size_best_share: Decimal
    avg_actual_regret_usd: Decimal


class CounterfactualRegretGate:
    """Use repeated offline counterfactual evidence to reduce shadow risk, never increase it.

    Counterfactual outcomes are hindsight diagnostics. They may block or reduce a
    strategy slice after sufficient repeated evidence, but cannot promote a strategy,
    raise leverage or bypass walk-forward evaluation.
    """

    def __init__(
        self,
        pool: asyncpg.Pool,
        *,
        min_samples: int = 100,
        no_trade_block_share: Decimal = Decimal("0.60"),
        size_reduce_share: Decimal = Decimal("0.55"),
    ):
        self.pool = pool
        self.min_samples = min_samples
        self.no_trade_block_share = no_trade_block_share
        self.size_reduce_share = size_reduce_share

    async def assess(self, *, exchange: str, symbol: str, strategy_mode: str, primary_regime: str) -> RegretAdmission:
        async with self.pool.acquire() as conn:
            row = await conn.fetchrow(
                """with trades as (
                     select r.replay_id,r.decision_regret_usd,
                            t.exchange,t.symbol,t.strategy_mode,
                            coalesce(t.metadata->'regime'->>'primary',t.metadata->>'primary_regime','UNKNOWN') primary_regime
                     from veto.shadow_counterfactual_replays r
                     join veto.shadow_trade_results t on t.shadow_trade_id=r.shadow_trade_id
                     where t.exchange=$1 and t.symbol=$2 and t.strategy_mode=$3
                       and coalesce(t.metadata->'regime'->>'primary',t.metadata->>'primary_regime','UNKNOWN')=$4
                   ), bests as (
                     select tr.replay_id,tr.decision_regret_usd,
                            max(case when o.scenario_kind='NO_TRADE' and o.regret_usd_vs_best=0 then 1 else 0 end) no_trade_best,
                            max(case when o.scenario_kind='SIZE' and o.regret_usd_vs_best=0 then 1 else 0 end) size_best
                     from trades tr join veto.shadow_counterfactual_outcomes o on o.replay_id=tr.replay_id
                     group by tr.replay_id,tr.decision_regret_usd
                   )
                   select count(*) samples,
                          avg(no_trade_best::numeric) no_trade_best_share,
                          avg(size_best::numeric) size_best_share,
                          avg(decision_regret_usd) avg_actual_regret_usd
                   from bests""",
                exchange, symbol, strategy_mode, primary_regime,
            )
        n = int((row["samples"] if row else 0) or 0)
        no_trade = Decimal(str((row["no_trade_best_share"] if row else 0) or 0))
        size = Decimal(str((row["size_best_share"] if row else 0) or 0))
        regret = Decimal(str((row["avg_actual_regret_usd"] if row else 0) or 0))
        if n < self.min_samples:
            return RegretAdmission("ALLOW", Decimal("1"), "Insufficient counterfactual sample; no hindsight-based penalty applied.", n, no_trade, size, regret)
        if no_trade >= self.no_trade_block_share:
            return RegretAdmission("NO_TRADE", Decimal("0"), "NO_TRADE repeatedly dominates this shadow slice in counterfactual replay; require fresh walk-forward evidence.", n, no_trade, size, regret)
        if size >= self.size_reduce_share:
            return RegretAdmission("REDUCE", Decimal("0.50"), "Reduced-size counterfactual repeatedly dominates; cap shadow risk until revalidated.", n, no_trade, size, regret)
        return RegretAdmission("ALLOW", Decimal("1"), "No persistent counterfactual regret pattern requires a penalty.", n, no_trade, size, regret)
