"""Bounded Decision Memory built from live admission signals and measured 5-minute paths.

This projection is descriptive-only. It deliberately avoids the wide
``admission_replay_snapshots`` heap in the live path: historical candidates come from
indexed ``signal_observations`` hourly buckets, while outcomes/MFE/MAE are measured from
``feature_snapshots``. No decision, risk or execution authority is granted.
"""
from __future__ import annotations

import hashlib
import json
import math
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from statistics import median
from typing import Any, Mapping, Sequence

import asyncpg

from .decision_memory import build_decision_memory_snapshot
from .outcome_core import OUTCOME_CALCULATION_VERSION
from .similarity import HistoricalAnalogue, SimilarityResult


SIGNAL_MEMORY_SIMILARITY_VERSION = "admission-signal-hourly-similarity-v2"
MEMORY_VALIDITY = timedelta(minutes=2)
HISTORY_BUCKETS = 5
ROWS_PER_BUCKET = 8
HISTORY_BUCKET = timedelta(hours=1)
TOP_K = 100
ANALOGUE_LIMIT = 5
MINIMUM_SAMPLE = 30
MINIMUM_PERIODS = 3
MINIMUM_SIMILARITY = 0.60
FACTOR_KEYS = (
    "microstructure",
    "crowding",
    "macro",
    "positioning",
    "liquidity_penalty",
    "event_penalty",
)
_DECISION_NAMESPACE = uuid.UUID("a0f776ea-9464-4e10-9e25-471e49b08e85")


@dataclass(frozen=True, slots=True)
class SignalState:
    source_id: str
    symbol: str
    event_ts: datetime
    resolved_at: datetime | None
    decision: str
    direction: str
    model_version: str
    feature_schema_version: str
    canonical_regime: str
    factors: Mapping[str, float]
    source_feature_snapshot: str


@dataclass(frozen=True, slots=True)
class PathStats:
    entry_price: float
    exit_price: float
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


def _parse_signal_state(row: Mapping[str, Any], *, historical: bool) -> SignalState | None:
    evidence = _json_object(row.get("evidence"))
    direction = str(row.get("direction") or evidence.get("candidate_direction") or "").upper()
    decision = str(row.get("decision") or row.get("action") or "").upper()
    model_version = str(row.get("model_version") or "")
    feature_schema_version = str(evidence.get("feature_schema_version") or "")
    source_feature_snapshot = str(evidence.get("source_feature_snapshot") or "")
    canonical_regime = str(evidence.get("canonical_regime") or evidence.get("regime") or "").upper()
    event_ts = row.get("event_ts") or row.get("created_at")
    factors = _factor_vector(evidence)
    source_id = str(row.get("id") or "")
    if (
        not source_id
        or direction not in {"LONG", "SHORT"}
        or decision not in {"WAIT", "VETO"}
        or not model_version
        or not feature_schema_version
        or not source_feature_snapshot
        or not canonical_regime
        or not isinstance(event_ts, datetime)
        or factors is None
    ):
        return None
    observed = _utc(event_ts)
    return SignalState(
        source_id=source_id,
        symbol=str(row.get("symbol") or "").upper(),
        event_ts=observed,
        resolved_at=observed + timedelta(minutes=5) if historical else None,
        decision=decision,
        direction=direction,
        model_version=model_version,
        feature_schema_version=feature_schema_version,
        canonical_regime=canonical_regime,
        factors=factors,
        source_feature_snapshot=source_feature_snapshot,
    )


def _cosine(left: Mapping[str, float], right: Mapping[str, float]) -> float:
    dot = sum(float(left[key]) * float(right[key]) for key in FACTOR_KEYS)
    left_norm = math.sqrt(sum(float(left[key]) ** 2 for key in FACTOR_KEYS))
    right_norm = math.sqrt(sum(float(right[key]) ** 2 for key in FACTOR_KEYS))
    if left_norm <= 0 or right_norm <= 0:
        return 0.0
    return max(0.0, min(1.0, dot / (left_norm * right_norm)))


def signal_similarity(current: SignalState, historical: SignalState) -> float:
    factor_similarity = _cosine(current.factors, historical.factors)
    regime_similarity = 1.0 if current.canonical_regime == historical.canonical_regime else 0.0
    return round(0.80 * factor_similarity + 0.20 * regime_similarity, 6)


def _period(value: datetime) -> str:
    observed = _utc(value)
    return observed.strftime("%Y-%m-%dT%H:00Z")


def _directional_path(*, direction: str, path: PathStats) -> tuple[float, float, float] | None:
    if min(path.entry_price, path.exit_price, path.minimum_price, path.maximum_price) <= 0:
        return None
    raw_outcome_bps = (path.exit_price / path.entry_price - 1.0) * 10_000.0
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


def _state_id(row: SignalState) -> str:
    payload = f"{row.symbol}|{row.source_id}|{row.event_ts.isoformat()}|{row.direction}|{row.model_version}"
    return "signal-analogue:" + hashlib.sha256(payload.encode()).hexdigest()[:20]


def _lineage_reference(row: SignalState) -> str:
    payload = "|".join(
        (
            row.source_id,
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


def build_signal_similarity(
    current: SignalState,
    historical: Sequence[SignalState],
    paths: Mapping[str, PathStats],
) -> SimilarityResult:
    scored: list[tuple[float, SignalState, tuple[float, float, float]]] = []
    for row in historical:
        if (
            row.symbol != current.symbol
            or row.direction != current.direction
            or row.decision != current.decision
            or row.model_version != current.model_version
            or row.feature_schema_version != current.feature_schema_version
            or row.resolved_at is None
            or row.event_ts >= current.event_ts
        ):
            continue
        similarity = signal_similarity(current, row)
        if similarity < MINIMUM_SIMILARITY:
            continue
        path = paths.get(row.source_id)
        if path is None:
            continue
        directional = _directional_path(direction=row.direction, path=path)
        if directional is None:
            continue
        scored.append((similarity, row, directional))

    selected = sorted(
        scored,
        key=lambda item: (-item[0], -item[1].event_ts.timestamp(), item[1].source_id),
    )[:TOP_K]
    periods = tuple(sorted({_period(row.event_ts) for _, row, _ in selected}))
    average_similarity = None if not selected else sum(score for score, _, _ in selected) / len(selected)
    if len(selected) < MINIMUM_SAMPLE or len(periods) < MINIMUM_PERIODS:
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
            methodology_version=SIGNAL_MEMORY_SIMILARITY_VERSION,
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
        else sum(weight * metrics[0] for weight, (_, _, metrics) in zip(weights, selected)) / total_weight
    )
    average = float(average_similarity or 0.0)
    confidence = "HIGH" if len(selected) >= 36 and len(periods) >= 4 and average >= 0.78 else "MODERATE"
    analogues = tuple(
        HistoricalAnalogue(
            state_id=_state_id(row),
            rank=rank,
            similarity=round(score, 4),
            period=_period(row.event_ts),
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
        methodology_version=SIGNAL_MEMORY_SIMILARITY_VERSION,
        analogues=analogues,
        suppression_reason=None,
        unique_periods=len(periods),
    )


async def _load_current(conn: asyncpg.Connection, symbol: str) -> SignalState | None:
    row = await conn.fetchrow(
        """select id,symbol,created_at as event_ts,action as decision,score,confidence,
                  model_version,direction,evidence
             from veto.signal_observations
            where symbol=$1 and signal_type='trade_admission'
            order by created_at desc,score desc,direction asc,id desc
            limit 1""",
        symbol.upper(),
    )
    return None if row is None else _parse_signal_state(dict(row), historical=False)


async def _memory_still_current(
    conn: asyncpg.Connection,
    current: SignalState,
    now: datetime,
) -> bool:
    row = await conn.fetchrow(
        """select valid_until,decision,direction
             from public.veto_decision_memory
            where symbol=$1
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
    current: SignalState,
) -> tuple[SignalState, ...]:
    rows = await conn.fetch(
        """with buckets as (
             select gs as bucket_no,
                    $2::timestamptz - ((gs + 1) * interval '1 hour') as bucket_start,
                    $2::timestamptz - (gs * interval '1 hour') as bucket_end
               from generate_series(0,$6::int - 1) gs
           )
           select picked.id,picked.symbol,picked.created_at as event_ts,
                  picked.action as decision,picked.score,picked.confidence,
                  picked.model_version,picked.direction,picked.evidence
             from buckets b
             cross join lateral (
               select id,symbol,created_at,action,score,confidence,model_version,direction,evidence
                 from veto.signal_observations
                where symbol=$1
                  and signal_type='trade_admission'
                  and direction=$3
                  and action=$4
                  and model_version=$5
                  and created_at >= b.bucket_start
                  and created_at < b.bucket_end
                  and created_at <= $2::timestamptz - interval '5 minutes 20 seconds'
                order by created_at desc,id desc
                limit $7
             ) picked
            order by event_ts desc,picked.id desc""",
        current.symbol,
        current.event_ts,
        current.direction.lower(),
        current.decision,
        current.model_version,
        HISTORY_BUCKETS,
        ROWS_PER_BUCKET,
    )
    parsed = (_parse_signal_state(dict(row), historical=True) for row in rows)
    return tuple(
        row
        for row in parsed
        if row is not None and row.feature_schema_version == current.feature_schema_version
    )


async def _load_paths(
    conn: asyncpg.Connection,
    rows: Sequence[SignalState],
) -> dict[str, PathStats]:
    if not rows:
        return {}
    ids = [row.source_id for row in rows]
    event_ts = [row.event_ts for row in rows]
    symbol = rows[0].symbol
    results = await conn.fetch(
        """select p.source_id,
                  (select f0.mid_price::float8
                     from veto.feature_snapshots f0
                    where f0.symbol=$3
                      and f0.event_ts between p.event_ts - interval '20 seconds'
                                          and p.event_ts + interval '20 seconds'
                      and f0.mid_price > 0
                    order by abs(extract(epoch from (f0.event_ts-p.event_ts))),f0.event_ts
                    limit 1) as entry_price,
                  (select f5.mid_price::float8
                     from veto.feature_snapshots f5
                    where f5.symbol=$3
                      and f5.event_ts between p.event_ts + interval '4 minutes 40 seconds'
                                          and p.event_ts + interval '5 minutes 20 seconds'
                      and f5.mid_price > 0
                    order by abs(extract(epoch from (
                               f5.event_ts-(p.event_ts + interval '5 minutes')
                             ))),f5.event_ts
                    limit 1) as exit_price,
                  path.minimum_price,path.maximum_price
             from unnest($1::text[],$2::timestamptz[]) as p(source_id,event_ts)
             left join lateral (
               select min(f.mid_price)::float8 as minimum_price,
                      max(f.mid_price)::float8 as maximum_price
                 from veto.feature_snapshots f
                where f.symbol=$3
                  and f.event_ts between p.event_ts and p.event_ts + interval '5 minutes'
                  and f.mid_price > 0
             ) path on true""",
        ids,
        event_ts,
        symbol,
    )
    paths: dict[str, PathStats] = {}
    for row in results:
        entry = _finite_number(row["entry_price"])
        exit_price = _finite_number(row["exit_price"])
        minimum = _finite_number(row["minimum_price"])
        maximum = _finite_number(row["maximum_price"])
        if entry and exit_price and minimum and maximum and min(entry, exit_price, minimum, maximum) > 0:
            paths[str(row["source_id"])] = PathStats(entry, exit_price, minimum, maximum)
    return paths


def _decision_id(current: SignalState) -> str:
    value = "|".join(
        (
            current.symbol,
            current.source_id,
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


def _memory_fingerprint(current: SignalState, snapshot: Any) -> str:
    payload = "|".join(
        (
            current.symbol,
            current.source_id,
            current.event_ts.isoformat(),
            current.direction,
            current.decision,
            current.model_version,
            snapshot.similarity_methodology_version,
            snapshot.methodology_version,
        )
    )
    return hashlib.sha256(payload.encode()).hexdigest()


async def publish_signal_memory_for_symbol(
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

    scored = [(signal_similarity(current, row), row) for row in history]
    prelim = sorted(
        ((score, row) for score, row in scored if score >= MINIMUM_SIMILARITY),
        key=lambda item: (-item[0], -item[1].event_ts.timestamp(), item[1].source_id),
    )[:TOP_K]
    candidate_rows = [row for _, row in prelim]
    if len(candidate_rows) < MINIMUM_SAMPLE:
        return False
    paths = await _load_paths(conn, candidate_rows)
    similarity = build_signal_similarity(current, candidate_rows, paths)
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
        minimum_unique_periods=MINIMUM_PERIODS,
    )
    if snapshot is None:
        return False
    source_reference = (
        f"admission-signal-memory:{current.symbol}:{current.source_id}:"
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
