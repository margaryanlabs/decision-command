"""Prospective public Decision Memory from measured admission replay history.

This projection is deliberately descriptive-only. It never writes canonical trade decisions
or grants decision, risk or execution authority. Similarity is computed from persisted
admission factor impacts plus the categorical canonical regime; historical outcomes and
MFE/MAE are derived from observed 5-minute price paths.
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import math
import time
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from statistics import median
from typing import Any, Mapping, Sequence

import asyncpg

from .decision_memory import build_decision_memory_snapshot
from .outcome_core import OUTCOME_CALCULATION_VERSION
from .similarity import HistoricalAnalogue, SimilarityResult


REPLAY_SIMILARITY_VERSION = "admission-replay-similarity-v1"
MEMORY_VALIDITY = timedelta(minutes=2)
MAX_PERIODS = 3
ROWS_PER_PERIOD = 100
TOP_K = 100
ANALOGUE_LIMIT = 5
MINIMUM_SAMPLE = 30
MINIMUM_SIMILARITY = 0.60
FACTOR_KEYS = (
    "microstructure",
    "crowding",
    "macro",
    "positioning",
    "liquidity_penalty",
    "event_penalty",
)
_DECISION_NAMESPACE = uuid.UUID("fe6db821-4557-5b3d-bd6b-2c82c94d6058")


@dataclass(frozen=True, slots=True)
class ReplayState:
    replay_id: int
    symbol: str
    event_ts: datetime
    resolved_at: datetime | None
    decision: str
    direction: str
    model_version: str
    feature_schema_version: str
    canonical_regime: str
    factors: Mapping[str, float]
    forward_return_bps: float | None
    source_feature_snapshot: str


@dataclass(frozen=True, slots=True)
class PathStats:
    entry_price: float
    minimum_price: float
    maximum_price: float


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _json_object(value: Any) -> Mapping[str, Any]:
    if isinstance(value, Mapping):
        return value
    if isinstance(value, str):
        try:
            decoded = json.loads(value)
        except (TypeError, ValueError):
            return {}
        return decoded if isinstance(decoded, Mapping) else {}
    return {}


def _finite_number(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def _factor_vector(evidence: Mapping[str, Any]) -> dict[str, float] | None:
    source = _json_object(evidence.get("factors"))
    result: dict[str, float] = {}
    for key in FACTOR_KEYS:
        number = _finite_number(source.get(key))
        if number is None:
            return None
        result[key] = max(-100.0, min(100.0, number))
    return result


def _parse_state(row: Mapping[str, Any]) -> ReplayState | None:
    evidence = _json_object(row.get("evidence"))
    direction = str(evidence.get("candidate_direction") or "").upper()
    decision = str(row.get("decision") or "").upper()
    model_version = str(row.get("model_version") or "")
    feature_schema_version = str(evidence.get("feature_schema_version") or "")
    source_feature_snapshot = str(evidence.get("source_feature_snapshot") or "")
    canonical_regime = str(evidence.get("canonical_regime") or row.get("regime") or "").upper()
    event_ts = row.get("event_ts")
    resolved_at = row.get("resolved_at")
    factors = _factor_vector(evidence)
    if (
        direction not in {"LONG", "SHORT"}
        or decision not in {"WAIT", "VETO"}
        or not model_version
        or not feature_schema_version
        or not source_feature_snapshot
        or not canonical_regime
        or not isinstance(event_ts, datetime)
        or (resolved_at is not None and not isinstance(resolved_at, datetime))
        or factors is None
    ):
        return None
    try:
        replay_id = int(row["id"])
    except (KeyError, TypeError, ValueError):
        return None
    return ReplayState(
        replay_id=replay_id,
        symbol=str(row.get("symbol") or "").upper(),
        event_ts=_utc(event_ts),
        resolved_at=None if resolved_at is None else _utc(resolved_at),
        decision=decision,
        direction=direction,
        model_version=model_version,
        feature_schema_version=feature_schema_version,
        canonical_regime=canonical_regime,
        factors=factors,
        forward_return_bps=_finite_number(row.get("forward_return_bps")),
        source_feature_snapshot=source_feature_snapshot,
    )


def _cosine(left: Mapping[str, float], right: Mapping[str, float]) -> float:
    dot = sum(float(left[key]) * float(right[key]) for key in FACTOR_KEYS)
    left_norm = math.sqrt(sum(float(left[key]) ** 2 for key in FACTOR_KEYS))
    right_norm = math.sqrt(sum(float(right[key]) ** 2 for key in FACTOR_KEYS))
    if left_norm <= 0 or right_norm <= 0:
        return 0.0
    return max(0.0, min(1.0, dot / (left_norm * right_norm)))


def replay_similarity(current: ReplayState, historical: ReplayState) -> float:
    """Similarity over persisted admission factors plus exact canonical-regime agreement."""
    factor_similarity = _cosine(current.factors, historical.factors)
    regime_similarity = 1.0 if current.canonical_regime == historical.canonical_regime else 0.0
    return round(0.80 * factor_similarity + 0.20 * regime_similarity, 6)


def _directional_path(
    *,
    direction: str,
    raw_outcome_bps: float,
    path: PathStats,
) -> tuple[float, float, float] | None:
    if path.entry_price <= 0 or path.minimum_price <= 0 or path.maximum_price <= 0:
        return None
    raw_min = (path.minimum_price / path.entry_price - 1.0) * 10_000.0
    raw_max = (path.maximum_price / path.entry_price - 1.0) * 10_000.0
    if direction == "LONG":
        signed_outcome = raw_outcome_bps
        favorable = raw_max
        adverse = raw_min
    elif direction == "SHORT":
        signed_outcome = -raw_outcome_bps
        favorable = -raw_min
        adverse = -raw_max
    else:
        return None
    return (
        round(signed_outcome, 4),
        round(max(0.0, favorable), 4),
        round(max(0.0, -adverse), 4),
    )


def _state_id(row: ReplayState) -> str:
    payload = f"{row.symbol}|{row.replay_id}|{row.event_ts.isoformat()}|{row.direction}|{row.model_version}"
    return "analogue:" + hashlib.sha256(payload.encode()).hexdigest()[:20]


def _lineage_reference(row: ReplayState) -> str:
    payload = "|".join(
        (
            str(row.replay_id),
            row.symbol,
            row.event_ts.isoformat(),
            row.resolved_at.isoformat() if row.resolved_at else "",
            row.direction,
            row.decision,
            row.model_version,
            row.feature_schema_version,
            row.source_feature_snapshot,
            OUTCOME_CALCULATION_VERSION,
        )
    )
    return "sha256:" + hashlib.sha256(payload.encode()).hexdigest()


def build_replay_similarity(
    current: ReplayState,
    historical: Sequence[ReplayState],
    paths: Mapping[int, PathStats],
) -> SimilarityResult:
    scored: list[tuple[float, ReplayState, tuple[float, float, float]]] = []
    for row in historical:
        if (
            row.symbol != current.symbol
            or row.direction != current.direction
            or row.decision != current.decision
            or row.model_version != current.model_version
            or row.feature_schema_version != current.feature_schema_version
            or row.resolved_at is None
            or row.forward_return_bps is None
            or row.event_ts >= current.event_ts
        ):
            continue
        similarity = replay_similarity(current, row)
        if similarity < MINIMUM_SIMILARITY:
            continue
        path = paths.get(row.replay_id)
        if path is None:
            continue
        directional = _directional_path(
            direction=row.direction,
            raw_outcome_bps=row.forward_return_bps,
            path=path,
        )
        if directional is None:
            continue
        scored.append((similarity, row, directional))

    selected = sorted(
        scored,
        key=lambda item: (-item[0], -item[1].event_ts.timestamp(), item[1].replay_id),
    )[:TOP_K]
    periods = tuple(sorted({row.event_ts.date().isoformat() for _, row, _ in selected}))
    average_similarity = (
        None if not selected else sum(score for score, _, _ in selected) / len(selected)
    )
    if len(selected) < MINIMUM_SAMPLE or len(periods) < 2:
        return SimilarityResult(
            available=False,
            sample_size=len(selected),
            positive_rate=None,
            negative_rate=None,
            median_outcome_bps=None,
            median_mfe_bps=None,
            median_mae_bps=None,
            expected_outcome_bps=None,
            confidence="INSUFFICIENT_SAMPLE",
            average_similarity=None if average_similarity is None else round(average_similarity, 4),
            data_periods=periods,
            methodology_version=REPLAY_SIMILARITY_VERSION,
            analogues=(),
            suppression_reason=(
                "INSUFFICIENT_SAMPLE" if len(selected) < MINIMUM_SAMPLE
                else "INSUFFICIENT_PERIOD_DIVERSITY"
            ),
            unique_periods=len(periods),
        )

    outcomes = [metrics[0] for _, _, metrics in selected]
    mfes = [metrics[1] for _, _, metrics in selected]
    maes = [metrics[2] for _, _, metrics in selected]
    positives = sum(1 for value in outcomes if value > 0)
    negatives = sum(1 for value in outcomes if value < 0)
    weights = [score for score, _, _ in selected]
    total_weight = sum(weights)
    expected = (
        None
        if total_weight <= 0
        else sum(weight * metrics[0] for weight, (_, _, metrics) in zip(weights, selected))
        / total_weight
    )
    average = float(average_similarity or 0.0)
    confidence = "HIGH" if len(selected) >= 75 and average >= 0.78 else "MODERATE"
    analogues = tuple(
        HistoricalAnalogue(
            state_id=_state_id(row),
            rank=rank,
            similarity=round(score, 4),
            period=row.event_ts.date().isoformat(),
            signed_outcome_bps=metrics[0],
            mfe_bps=metrics[1],
            mae_bps=metrics[2],
            observed_at=row.event_ts,
            outcome_horizon="5m",
            calculation_version=OUTCOME_CALCULATION_VERSION,
            lineage_reference=_lineage_reference(row),
        )
        for rank, (score, row, metrics) in enumerate(selected[:ANALOGUE_LIMIT], start=1)
    )
    return SimilarityResult(
        available=True,
        sample_size=len(selected),
        positive_rate=round(100.0 * positives / len(selected), 1),
        negative_rate=round(100.0 * negatives / len(selected), 1),
        median_outcome_bps=round(median(outcomes), 4),
        median_mfe_bps=round(median(mfes), 4),
        median_mae_bps=round(median(maes), 4),
        expected_outcome_bps=None if expected is None else round(expected, 4),
        confidence=confidence,
        average_similarity=round(average, 4),
        data_periods=periods,
        methodology_version=REPLAY_SIMILARITY_VERSION,
        analogues=analogues,
        suppression_reason=None,
        unique_periods=len(periods),
    )


async def _load_current(conn: asyncpg.Connection, symbol: str) -> ReplayState | None:
    row = await conn.fetchrow(
        """select id,symbol,event_ts,resolved_at,decision,score,confidence,model_version,
                  forward_return_bps,regime,evidence
             from veto.admission_replay_snapshots
            where upper(symbol)=upper($1)
            order by event_ts desc,score desc,
                     coalesce(evidence->>'candidate_direction','') asc,id desc
            limit 1""",
        symbol,
    )
    return None if row is None else _parse_state(dict(row))


async def _memory_still_current(
    conn: asyncpg.Connection,
    current: ReplayState,
    now: datetime,
) -> bool:
    row = await conn.fetchrow(
        """select valid_until,decision,direction
             from public.veto_decision_memory
            where upper(symbol)=upper($1)
            order by observed_at desc limit 1""",
        current.symbol,
    )
    return bool(
        row
        and isinstance(row["valid_until"], datetime)
        and _utc(row["valid_until"]) > now
        and str(row["decision"]).upper() == current.decision
        and str(row["direction"]).upper() == current.direction
    )


async def _load_history(
    conn: asyncpg.Connection,
    current: ReplayState,
) -> tuple[ReplayState, ...]:
    rows = await conn.fetch(
        """with base as (
             select id,symbol,event_ts,resolved_at,decision,score,confidence,model_version,
                    forward_return_bps,regime,evidence,
                    dense_rank() over(order by event_ts::date desc) as period_rank,
                    row_number() over(
                      partition by event_ts::date
                      order by event_ts desc,id desc
                    ) as period_row
               from veto.admission_replay_snapshots
              where upper(symbol)=upper($1)
                and event_ts < $2
                and resolved_at is not null
                and forward_return_bps is not null
                and decision=$3
                and model_version=$4
                and lower(coalesce(evidence->>'candidate_direction',''))=$5
                and coalesce(evidence->>'feature_schema_version','')=$6
           )
           select id,symbol,event_ts,resolved_at,decision,score,confidence,model_version,
                  forward_return_bps,regime,evidence
             from base
            where period_rank <= $7 and period_row <= $8
            order by event_ts desc,id desc""",
        current.symbol,
        current.event_ts,
        current.decision,
        current.model_version,
        current.direction.lower(),
        current.feature_schema_version,
        MAX_PERIODS,
        ROWS_PER_PERIOD,
    )
    parsed = (_parse_state(dict(row)) for row in rows)
    return tuple(row for row in parsed if row is not None)


async def _load_paths(
    conn: asyncpg.Connection,
    rows: Sequence[ReplayState],
) -> dict[int, PathStats]:
    if not rows:
        return {}
    ids = [row.replay_id for row in rows]
    results = await conn.fetch(
        """select a.id,
                  (select f0.mid_price::float8
                     from veto.feature_snapshots f0
                    where upper(f0.symbol)=upper(a.symbol)
                      and f0.event_ts between a.event_ts - interval '20 seconds'
                                          and a.event_ts + interval '20 seconds'
                      and f0.mid_price > 0
                    order by abs(extract(epoch from (f0.event_ts-a.event_ts))),f0.event_ts
                    limit 1) as entry_price,
                  min(f.mid_price)::float8 as minimum_price,
                  max(f.mid_price)::float8 as maximum_price
             from veto.admission_replay_snapshots a
             join veto.feature_snapshots f
               on upper(f.symbol)=upper(a.symbol)
              and f.event_ts between a.event_ts and a.resolved_at
              and f.mid_price > 0
            where a.id=any($1::bigint[])
            group by a.id,a.symbol,a.event_ts""",
        ids,
    )
    paths: dict[int, PathStats] = {}
    for row in results:
        entry = _finite_number(row["entry_price"])
        minimum = _finite_number(row["minimum_price"])
        maximum = _finite_number(row["maximum_price"])
        if entry and minimum and maximum and min(entry, minimum, maximum) > 0:
            paths[int(row["id"])] = PathStats(entry, minimum, maximum)
    return paths


def _decision_id(current: ReplayState) -> str:
    value = "|".join(
        (
            current.symbol,
            str(current.replay_id),
            current.event_ts.isoformat(),
            current.direction,
            current.decision,
            current.model_version,
        )
    )
    return str(uuid.uuid5(_DECISION_NAMESPACE, value))


def _analogue_payload(snapshot: Any) -> str:
    payload = [
        {
            "state_id": row.state_id,
            "rank": row.rank,
            "similarity": row.similarity,
            "period": row.period,
            "signed_outcome_bps": row.signed_outcome_bps,
            "mfe_bps": row.mfe_bps,
            "mae_bps": row.mae_bps,
            "observed_at": row.observed_at.isoformat(),
            "outcome_horizon": row.outcome_horizon,
            "calculation_version": row.calculation_version,
            "lineage_reference": row.lineage_reference,
        }
        for row in snapshot.analogues
    ]
    return json.dumps(payload, separators=(",", ":"))


def _memory_fingerprint(current: ReplayState, snapshot: Any) -> str:
    payload = "|".join(
        (
            current.symbol,
            str(current.replay_id),
            current.event_ts.isoformat(),
            current.direction,
            current.decision,
            current.model_version,
            snapshot.similarity_methodology_version,
            snapshot.methodology_version,
        )
    )
    return hashlib.sha256(payload.encode()).hexdigest()


async def publish_replay_memory_for_symbol(
    conn: asyncpg.Connection,
    symbol: str,
    *,
    now: datetime | None = None,
) -> bool:
    observed_now = _utc(now or datetime.now(timezone.utc))
    if not await conn.fetchval("select to_regclass('public.veto_decision_memory')"):
        return False
    current = await _load_current(conn, symbol)
    if current is None:
        return False
    if await _memory_still_current(conn, current, observed_now):
        return False
    history = await _load_history(conn, current)
    if len(history) < MINIMUM_SAMPLE:
        return False

    scored = [(replay_similarity(current, row), row) for row in history]
    prelim = sorted(
        ((score, row) for score, row in scored if score >= MINIMUM_SIMILARITY),
        key=lambda item: (-item[0], -item[1].event_ts.timestamp(), item[1].replay_id),
    )[:TOP_K]
    candidate_rows = [row for _, row in prelim]
    paths = await _load_paths(conn, candidate_rows)
    similarity = build_replay_similarity(current, candidate_rows, paths)
    if not similarity.available:
        return False

    valid_until = max(observed_now + timedelta(seconds=30), current.event_ts + MEMORY_VALIDITY)
    snapshot = build_decision_memory_snapshot(
        decision_id=_decision_id(current),
        symbol=current.symbol,
        observed_at=current.event_ts,
        valid_until=valid_until,
        decision=current.decision,
        direction=current.direction,
        trade_horizon="5m",
        outcome_horizon="5m",
        similarity=similarity,
    )
    if snapshot is None:
        return False
    source_reference = (
        f"admission-replay-memory:{current.symbol}:{current.replay_id}:"
        f"{current.event_ts.isoformat()}:{current.direction}:{current.model_version}"
    )
    status = await conn.execute(
        """insert into public.veto_decision_memory(
             memory_fingerprint,decision_id,symbol,observed_at,valid_until,decision,direction,
             trade_horizon,outcome_horizon,sample_size,positive_outcome_share,
             negative_outcome_share,median_outcome_bps,median_mfe_bps,median_mae_bps,
             expected_outcome_bps,average_similarity,confidence,data_periods,analogues,
             similarity_methodology_version,methodology_version,semantic_scope,
             source_reference,grants_decision_authority,grants_risk_authority,
             grants_execution_authority
           ) values(
             $1,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,
             $19,$20::jsonb,$21,$22,$23,$24,false,false,false
           ) on conflict(memory_fingerprint) do nothing""",
        _memory_fingerprint(current, snapshot),
        snapshot.decision_id,
        snapshot.symbol,
        snapshot.observed_at,
        snapshot.valid_until,
        snapshot.decision,
        snapshot.direction,
        snapshot.trade_horizon,
        snapshot.outcome_horizon,
        snapshot.sample_size,
        snapshot.positive_outcome_share,
        snapshot.negative_outcome_share,
        snapshot.median_outcome_bps,
        snapshot.median_mfe_bps,
        snapshot.median_mae_bps,
        snapshot.expected_outcome_bps,
        snapshot.average_similarity,
        snapshot.confidence,
        list(snapshot.data_periods),
        _analogue_payload(snapshot),
        snapshot.similarity_methodology_version,
        snapshot.methodology_version,
        snapshot.semantic_scope,
        source_reference,
    )
    return status.endswith("1")


async def replay_memory_projection_loop(
    pool: asyncpg.Pool,
    symbols: Sequence[str],
    *,
    interval_seconds: float = 30,
) -> None:
    while True:
        started = time.monotonic()
        written = 0
        try:
            async with pool.acquire() as conn:
                for symbol in symbols:
                    if await publish_replay_memory_for_symbol(conn, symbol):
                        written += 1
            if written:
                print(json.dumps({
                    "pipeline": "decision_memory_replay",
                    "state": "LIVE",
                    "written": written,
                    "latency_ms": round((time.monotonic() - started) * 1000),
                }))
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(json.dumps({
                "pipeline": "decision_memory_replay",
                "state": "DEGRADED",
                "error": type(exc).__name__,
                "detail": str(exc),
                "latency_ms": round((time.monotonic() - started) * 1000),
            }))
        await asyncio.sleep(interval_seconds)


async def replay_memory_projection_worker(
    dsn: str,
    symbols: Sequence[str],
    *,
    interval_seconds: float = 30,
) -> None:
    """Run historical memory on a dedicated connection so LIVE projections cannot queue behind it."""
    while True:
        try:
            async with asyncpg.create_pool(
                dsn,
                min_size=1,
                max_size=1,
                command_timeout=30,
            ) as pool:
                await replay_memory_projection_loop(
                    pool,
                    symbols,
                    interval_seconds=interval_seconds,
                )
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(json.dumps({
                "pipeline": "decision_memory_replay",
                "state": "UNAVAILABLE",
                "error": type(exc).__name__,
                "retry_seconds": 5,
            }))
            await asyncio.sleep(5)
