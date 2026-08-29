from __future__ import annotations

import asyncio
import hashlib
import json
from dataclasses import dataclass
from datetime import datetime
from typing import Any

import asyncpg

from .factor_attribution import FactorSample, build_factor_samples, summarize_factor_samples
from .factor_drift import FACTOR_DRIFT_VERSION, assess_factor_drift


DEFAULT_DRIFT_WINDOW = 40


@dataclass(frozen=True, slots=True)
class TimedFactorSample:
    autonomy_cycle_id: str
    observed_at: datetime
    sample: FactorSample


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


def _assessment_key(
    *,
    factor: str,
    regime: str,
    strategy_id: str,
    baseline_first_cycle: str,
    baseline_last_cycle: str,
    recent_first_cycle: str,
    recent_last_cycle: str,
) -> str:
    raw = "|".join(
        (
            factor,
            regime,
            strategy_id,
            baseline_first_cycle,
            baseline_last_cycle,
            recent_first_cycle,
            recent_last_cycle,
            FACTOR_DRIFT_VERSION,
        )
    )
    return hashlib.sha256(raw.encode()).hexdigest()


async def recompute_factor_drift(
    pool: asyncpg.Pool,
    *,
    window_size: int = DEFAULT_DRIFT_WINDOW,
) -> int:
    """Compare the latest two non-overlapping fixed-size PAPER factor windows.

    The most recent `window_size` samples are compared with the immediately
    preceding `window_size` samples. Drift evidence is advisory only and cannot
    mutate factor weights, strategy status, Bot Control or execution authority.
    """
    if window_size <= 0:
        raise ValueError("window_size must be positive")

    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """select t.autonomy_cycle_id::text autonomy_cycle_id,t.updated_at,
                      t.strategy_id,t.market_regime,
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
               order by t.updated_at asc,t.autonomy_cycle_id asc"""
        )

        buckets: dict[tuple[str, str, str], list[TimedFactorSample]] = {}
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
                buckets.setdefault((sample.factor, regime, strategy_id), []).append(
                    TimedFactorSample(
                        autonomy_cycle_id=str(row["autonomy_cycle_id"]),
                        observed_at=row["updated_at"],
                        sample=sample,
                    )
                )

        inserted = 0
        for (factor, regime, strategy_id), timed in buckets.items():
            if len(timed) < window_size * 2:
                continue
            baseline_rows = timed[-2 * window_size : -window_size]
            recent_rows = timed[-window_size:]
            baseline = summarize_factor_samples(
                (row.sample for row in baseline_rows),
                minimum_sample=window_size,
            )
            recent = summarize_factor_samples(
                (row.sample for row in recent_rows),
                minimum_sample=window_size,
            )
            drift = assess_factor_drift(baseline=baseline, recent=recent)
            key = _assessment_key(
                factor=factor,
                regime=regime,
                strategy_id=strategy_id,
                baseline_first_cycle=baseline_rows[0].autonomy_cycle_id,
                baseline_last_cycle=baseline_rows[-1].autonomy_cycle_id,
                recent_first_cycle=recent_rows[0].autonomy_cycle_id,
                recent_last_cycle=recent_rows[-1].autonomy_cycle_id,
            )
            status = await conn.execute(
                """insert into veto.decision_factor_drift_assessments(
                     assessment_key,factor,market_regime,strategy_id,state,
                     baseline_n,recent_n,baseline_first_cycle_id,baseline_last_cycle_id,
                     recent_first_cycle_id,recent_last_cycle_id,
                     baseline_started_at,baseline_ended_at,recent_started_at,recent_ended_at,
                     directional_accuracy_change,aligned_edge_change_bps,adverse_edge_change_bps,
                     baseline_health,recent_health,reason_codes,
                     grants_weight_mutation_authority,grants_execution_authority,
                     methodology_version,assessed_at)
                   values($1,$2,$3,$4,$5,$6,$7,$8::uuid,$9::uuid,$10::uuid,$11::uuid,
                          $12,$13,$14,$15,$16,$17,$18,$19,$20,$21,false,false,$22,now())
                   on conflict(assessment_key) do nothing""",
                key,
                drift.factor,
                drift.market_regime,
                drift.strategy_id,
                drift.state.value,
                drift.baseline_n,
                drift.recent_n,
                baseline_rows[0].autonomy_cycle_id,
                baseline_rows[-1].autonomy_cycle_id,
                recent_rows[0].autonomy_cycle_id,
                recent_rows[-1].autonomy_cycle_id,
                baseline_rows[0].observed_at,
                baseline_rows[-1].observed_at,
                recent_rows[0].observed_at,
                recent_rows[-1].observed_at,
                drift.directional_accuracy_change,
                drift.aligned_edge_change_bps,
                drift.adverse_edge_change_bps,
                drift.baseline_health.value,
                drift.recent_health.value,
                list(drift.reason_codes),
                drift.version,
            )
            inserted += int(status.endswith("1"))
        return inserted


async def factor_drift_loop(
    pool: asyncpg.Pool,
    *,
    interval_seconds: int = 900,
) -> None:
    while True:
        try:
            await recompute_factor_drift(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"factor-drift error: {exc}")
        await asyncio.sleep(interval_seconds)
