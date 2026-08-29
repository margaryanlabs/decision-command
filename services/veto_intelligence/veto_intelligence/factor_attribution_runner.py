from __future__ import annotations

import asyncio
import hashlib
import json
from typing import Any

import asyncpg

from .factor_attribution import (
    FACTOR_ATTRIBUTION_VERSION,
    FactorSample,
    build_factor_samples,
    summarize_factor_samples,
)


DEFAULT_FACTOR_MINIMUM_SAMPLE = 40


def _json_object(value: Any) -> dict[str, Any]:
    if isinstance(value, dict):
        return value
    if isinstance(value, str):
        try:
            decoded = json.loads(value)
        except (TypeError, ValueError, json.JSONDecodeError):
            return {}
        return decoded if isinstance(decoded, dict) else {}
    return {}


def _segment_key(factor: str, regime: str, strategy_id: str) -> str:
    raw = "|".join((factor, regime, strategy_id, FACTOR_ATTRIBUTION_VERSION))
    return hashlib.sha256(raw.encode()).hexdigest()


async def recompute_factor_attribution(
    pool: asyncpg.Pool,
    *,
    minimum_sample: int = DEFAULT_FACTOR_MINIMUM_SAMPLE,
) -> int:
    """Summarize research-only PAPER outcomes by historical admission factor.

    Factor values come from the immutable historical Trade Admission observation
    matching each closed-loop trace by symbol/direction/source timestamp. This does
    not depend on the latest public read model and never mutates Admission weights,
    strategy promotion, Bot Control or execution authority.
    """
    if minimum_sample <= 0:
        raise ValueError("minimum_sample must be positive")

    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """select t.strategy_id,t.market_regime,
                      t.paper_net_edge_bps::float paper_net_edge_bps,
                      s.evidence->'factors' as factors
               from veto.autonomy_execution_traces t
               join veto.signal_observations s
                 on s.signal_type='trade_admission'
                and upper(s.symbol)=upper(t.symbol)
                and upper(s.direction)=upper(t.direction)
                and s.created_at=t.source_admission_event_ts
               where t.evidence_class='PAPER_EXECUTION_EVIDENCE'
                 and t.sample_authority='RESEARCH_ONLY'
                 and t.strategy_id is not null
                 and t.market_regime is not null
                 and t.paper_net_edge_bps is not null
                 and s.evidence ? 'factors'
               order by t.updated_at asc"""
        )

        buckets: dict[tuple[str, str, str], list[FactorSample]] = {}
        for row in rows:
            factors = _json_object(row["factors"])
            if not factors:
                continue
            strategy_id = str(row["strategy_id"])
            regime = str(row["market_regime"])
            samples = build_factor_samples(
                factors=factors,
                realized_net_edge_bps=float(row["paper_net_edge_bps"]),
                market_regime=regime,
                strategy_id=strategy_id,
            )
            for sample in samples:
                buckets.setdefault((sample.factor, regime, strategy_id), []).append(sample)

        updated = 0
        for (factor, regime, strategy_id), samples in buckets.items():
            summary = summarize_factor_samples(samples, minimum_sample=minimum_sample)
            segment_key = _segment_key(factor, regime, strategy_id)
            await conn.execute(
                """insert into veto.decision_factor_performance(
                     segment_key,factor,market_regime,strategy_id,n,
                     mean_signed_contribution,mean_realized_net_edge_bps,
                     aligned_edge_bps,adverse_edge_bps,directional_accuracy,
                     health,evidence_class,grants_execution_authority,
                     computed_at,methodology_version)
                   values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,
                          'PAPER_EXECUTION_EVIDENCE',false,now(),$12)
                   on conflict(segment_key) do update set
                     n=excluded.n,
                     mean_signed_contribution=excluded.mean_signed_contribution,
                     mean_realized_net_edge_bps=excluded.mean_realized_net_edge_bps,
                     aligned_edge_bps=excluded.aligned_edge_bps,
                     adverse_edge_bps=excluded.adverse_edge_bps,
                     directional_accuracy=excluded.directional_accuracy,
                     health=excluded.health,
                     evidence_class='PAPER_EXECUTION_EVIDENCE',
                     grants_execution_authority=false,
                     computed_at=now(),
                     methodology_version=excluded.methodology_version""",
                segment_key,
                summary.factor,
                summary.market_regime,
                summary.strategy_id,
                summary.n,
                summary.mean_signed_contribution,
                summary.mean_realized_net_edge_bps,
                summary.aligned_edge_bps,
                summary.adverse_edge_bps,
                summary.directional_accuracy,
                summary.health.value,
                summary.version,
            )
            updated += 1
        return updated


async def factor_attribution_loop(
    pool: asyncpg.Pool,
    *,
    interval_seconds: int = 900,
) -> None:
    while True:
        try:
            await recompute_factor_attribution(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"factor-attribution error: {exc}")
        await asyncio.sleep(interval_seconds)
