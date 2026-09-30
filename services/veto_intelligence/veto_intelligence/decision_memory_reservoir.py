"""Incrementally materialize compact, measured Decision Memory outcome states.

The reservoir is an internal descriptive cache. It never grants decision, risk, or
execution authority. Candidates are anchored by the compact public decision history and
resolved back to their exact directional ``trade_admission`` source timestamps. The
5-minute price path is measured once, persisted once, and reused by the live memory
publisher instead of rescanning wide historical heaps on every request.
"""
from __future__ import annotations

import asyncio
import json
import time
from datetime import datetime, timezone
from typing import Sequence

import asyncpg

from .db import _transaction_pool_dsn
from .outcome_core import OUTCOME_CALCULATION_VERSION
from .signal_memory_publisher import (
    SignalState,
    _directional_path,
    _lineage_reference,
    _load_paths,
    _parse_signal_state,
)

RESERVOIR_STARTUP_DELAY_SECONDS = 150.0
RESERVOIR_INTERVAL_SECONDS = 8.0
RESERVOIR_QUERY_TIMEOUT_SECONDS = 20.0
RESERVOIR_BURST_TIMEOUT_SECONDS = 45.0
RESERVOIR_PATH_CHUNK_SIZE = 8
RESERVOIR_DAYS = 3
RESERVOIR_ROWS_PER_DAY_DIRECTION = 4
RESERVOIR_ANCHOR_MULTIPLIER = 6
RESERVOIR_MAX_CANDIDATES = RESERVOIR_DAYS * RESERVOIR_ROWS_PER_DAY_DIRECTION * 2


async def _load_reservoir_candidates(
    conn: asyncpg.Connection,
    symbol: str,
    *,
    days: int = RESERVOIR_DAYS,
    rows_per_day_direction: int = RESERVOIR_ROWS_PER_DAY_DIRECTION,
) -> tuple[SignalState, ...]:
    """Return a small, temporally diverse set of unmaterialized admission states.

    ``veto_live_decision_history`` is intentionally used only as a compact timestamp
    anchor index. The public history row's ``model_version`` is not authoritative and
    can be null in production, so model/schema/regime are always taken from the exact
    immutable ``trade_admission`` observation resolved by symbol + direction + source
    timestamp.

    Anchor selection is bounded per calendar day before joining ``signal_observations``.
    This preserves the indexed ``(symbol, observed_at desc)`` and ``(symbol, created_at
    desc)`` access paths and avoids the previous wide history join.
    """
    if days < 1 or rows_per_day_direction < 1:
        raise ValueError("reservoir sampling bounds must be positive")
    anchor_limit = rows_per_day_direction * RESERVOIR_ANCHOR_MULTIPLIER
    rows = await conn.fetch(
        """with days as (
             select gs as day_no,
                    date_trunc('day', now()) - (gs * interval '1 day') as day_start
               from generate_series(0,$2::int - 1) gs
           ), anchors as (
             select h.symbol,
                    h.observed_at,
                    d.direction,
                    case when d.direction='long'
                         then h.source_long_event_ts
                         else h.source_short_event_ts end as source_ts
               from days x
               cross join (values ('long'),('short')) as d(direction)
               cross join lateral (
                 select h.symbol,h.observed_at,
                        h.source_long_event_ts,h.source_short_event_ts
                   from public.veto_live_decision_history h
                  where h.symbol=$1
                    and h.observed_at >= x.day_start
                    and h.observed_at < x.day_start + interval '1 day'
                    and h.observed_at <= now() - interval '5 minutes 20 seconds'
                    and (case when d.direction='long'
                              then h.source_long_event_ts
                              else h.source_short_event_ts end) is not null
                  order by h.observed_at desc
                  limit $4
               ) h
           ), matched as (
             select distinct on (s.id)
                    s.id,s.symbol,s.created_at as event_ts,s.action as decision,
                    s.score,s.confidence,s.model_version,s.direction,s.evidence
               from anchors a
               join veto.signal_observations s
                 on s.symbol=a.symbol
                and s.signal_type='trade_admission'
                and s.direction=a.direction
                and s.created_at=a.source_ts
               left join veto.decision_memory_outcome_states r
                 on r.source_signal_id=s.id
              where s.action in ('WAIT','VETO')
                and r.source_signal_id is null
              order by s.id,a.observed_at desc
           ), ranked as (
             select matched.*,
                    row_number() over(
                      partition by direction,event_ts::date
                      order by event_ts desc,id desc
                    ) as day_row
               from matched
           )
           select id,symbol,event_ts,decision,score,confidence,model_version,direction,evidence
             from ranked
            where day_row <= $3
            order by event_ts desc,id desc
            limit $5""",
        symbol.upper(),
        days,
        rows_per_day_direction,
        anchor_limit,
        days * rows_per_day_direction * 2,
    )
    parsed = (_parse_signal_state(dict(row), historical=True) for row in rows)
    return tuple(row for row in parsed if row is not None)


async def materialize_reservoir_for_symbol(
    conn: asyncpg.Connection,
    symbol: str,
    *,
    days: int = RESERVOIR_DAYS,
    rows_per_day_direction: int = RESERVOIR_ROWS_PER_DAY_DIRECTION,
) -> int:
    states = await _load_reservoir_candidates(
        conn,
        symbol,
        days=days,
        rows_per_day_direction=rows_per_day_direction,
    )
    if not states:
        return 0

    # Keep each feature-path statement comfortably below the existing command timeout.
    # Production profiling showed 12-state cold BTC reads could still cross 20 seconds;
    # 8-state chunks preserve one-session execution while retaining the same per-statement
    # timeout and outcome methodology.
    paths: dict[str, object] = {}
    for offset in range(0, len(states), RESERVOIR_PATH_CHUNK_SIZE):
        chunk = states[offset:offset + RESERVOIR_PATH_CHUNK_SIZE]
        paths.update(await _load_paths(conn, chunk))

    written = 0
    for state in states:
        path = paths.get(state.source_id)
        if path is None or state.resolved_at is None:
            continue
        directional = _directional_path(direction=state.direction, path=path)  # type: ignore[arg-type]
        if directional is None:
            continue
        signed_outcome_bps, mfe_bps, mae_bps = directional
        status = await conn.execute(
            """insert into veto.decision_memory_outcome_states(
                 source_signal_id,symbol,event_ts,outcome_available_at,decision,direction,
                 model_version,feature_schema_version,canonical_regime,factors,
                 entry_price,exit_price,signed_outcome_bps,mfe_bps,mae_bps,
                 outcome_horizon,calculation_version,source_feature_snapshot,
                 lineage_reference,semantic_scope,grants_decision_authority,
                 grants_risk_authority,grants_execution_authority
               ) values(
                 $1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,
                 $11,$12,$13,$14,$15,'5m',$16,$17,$18,
                 'DESCRIPTIVE_ONLY',false,false,false
               ) on conflict(source_signal_id) do nothing""",
            state.source_id,
            state.symbol,
            state.event_ts,
            state.resolved_at,
            state.decision,
            state.direction,
            state.model_version,
            state.feature_schema_version,
            state.canonical_regime,
            json.dumps(dict(state.factors), separators=(",", ":")),
            path.entry_price,  # type: ignore[union-attr]
            path.exit_price,  # type: ignore[union-attr]
            signed_outcome_bps,
            mfe_bps,
            mae_bps,
            OUTCOME_CALCULATION_VERSION,
            state.source_feature_snapshot,
            _lineage_reference(state),
        )
        if status.endswith("1"):
            written += 1
    return written


async def decision_memory_reservoir_worker(
    dsn: str,
    symbols: Sequence[str],
    *,
    startup_delay_seconds: float = RESERVOIR_STARTUP_DELAY_SECONDS,
    interval_seconds: float = RESERVOIR_INTERVAL_SECONDS,
    query_timeout_seconds: float = RESERVOIR_QUERY_TIMEOUT_SECONDS,
    burst_timeout_seconds: float = RESERVOIR_BURST_TIMEOUT_SECONDS,
) -> None:
    """Backfill one symbol at a time after rolling-deploy handoff.

    The worker owns at most one Supavisor session and keeps every individual SQL statement
    under ``query_timeout_seconds``. The larger outer burst budget only permits several
    small sequential path chunks plus inserts; it does not increase query timeout,
    concurrency, or historical scan width.
    """
    if not symbols:
        return
    if (
        startup_delay_seconds < 0
        or interval_seconds <= 0
        or query_timeout_seconds <= 0
        or burst_timeout_seconds <= query_timeout_seconds
    ):
        raise ValueError("reservoir worker timing bounds are invalid")
    if startup_delay_seconds:
        await asyncio.sleep(startup_delay_seconds)

    runtime_dsn, transaction_pooler = _transaction_pool_dsn(dsn)
    cursor = 0
    async with asyncpg.create_pool(
        runtime_dsn,
        min_size=0,
        max_size=1,
        command_timeout=query_timeout_seconds,
        statement_cache_size=0 if transaction_pooler else 100,
        max_inactive_connection_lifetime=15,
        server_settings={"application_name": "veto-decision-memory-reservoir"},
    ) as pool:
        while True:
            symbol = symbols[cursor % len(symbols)].upper()
            cursor += 1
            started = time.monotonic()
            try:
                async with asyncio.timeout(burst_timeout_seconds):
                    async with pool.acquire() as conn:
                        written = await materialize_reservoir_for_symbol(conn, symbol)
                print(json.dumps({
                    "pipeline": "decision_memory_reservoir",
                    "state": "LIVE",
                    "symbol": symbol,
                    "written": written,
                    "latency_ms": round((time.monotonic() - started) * 1000),
                    "decision_authority": False,
                    "risk_authority": False,
                    "execution_authority": False,
                }))
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                print(json.dumps({
                    "pipeline": "decision_memory_reservoir",
                    "state": "DEGRADED",
                    "symbol": symbol,
                    "error": type(exc).__name__,
                    "detail": str(exc),
                    "latency_ms": round((time.monotonic() - started) * 1000),
                }))
            elapsed = time.monotonic() - started
            await asyncio.sleep(max(1.0, interval_seconds - elapsed))
