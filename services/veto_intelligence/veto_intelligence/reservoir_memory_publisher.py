"""Publish Decision Memory from pre-measured reservoir outcomes.

This is the bounded live read path for Decision Memory. Historical 5-minute outcomes,
MFE and MAE are materialized once into ``veto.decision_memory_outcome_states``; this
publisher only performs indexed state lookup, similarity scoring and public-safe
aggregation. It never grants decision, risk or execution authority.
"""
from __future__ import annotations

import hashlib
import json
import math
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from statistics import median
from typing import Any, Mapping, Sequence

import asyncpg

from .decision_memory import build_decision_memory_snapshot
from .similarity import HistoricalAnalogue, SimilarityResult
from .signal_memory_publisher import (
    FACTOR_KEYS,
    MEMORY_VALIDITY,
    SignalState,
    _analogue_payload,
    _decision_id,
    _load_current,
    _memory_fingerprint,
    _memory_still_current,
    signal_similarity,
)

RESERVOIR_SIMILARITY_VERSION = "admission-outcome-reservoir-similarity-v3"
RESERVOIR_HISTORY_LIMIT = 300
TOP_K = 100
ANALOGUE_LIMIT = 5
MINIMUM_SAMPLE = 30
MINIMUM_PERIODS = 3
MINIMUM_SIMILARITY = 0.60


@dataclass(frozen=True, slots=True)
class ReservoirOutcomeState:
    state: SignalState
    outcome_available_at: datetime
    signed_outcome_bps: float
    mfe_bps: float
    mae_bps: float
    calculation_version: str
    lineage_reference: str


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _finite_number(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def _db_numeric(value: float) -> Decimal:
    """Encode display-rate floats as exact PostgreSQL NUMERIC values.

    Outcome shares are rounded to one decimal before publication. Passing those values to
    asyncpg as binary floats can expand e.g. ``16.1``/``83.9`` into NUMERIC values whose
    exact sum is microscopically above 100 and trips the database invariant. Converting
    through the canonical decimal string preserves the intended published percentage
    without weakening the constraint or changing the statistics.
    """
    return Decimal(str(value))


def _json_mapping(value: Any) -> Mapping[str, Any]:
    if isinstance(value, Mapping):
        return value
    if isinstance(value, str):
        try:
            decoded = json.loads(value)
        except (TypeError, ValueError):
            return {}
        return decoded if isinstance(decoded, Mapping) else {}
    return {}


def _parse_reservoir_row(row: Mapping[str, Any]) -> ReservoirOutcomeState | None:
    event_ts = row.get("event_ts")
    outcome_available_at = row.get("outcome_available_at")
    if not isinstance(event_ts, datetime) or not isinstance(outcome_available_at, datetime):
        return None

    direction = str(row.get("direction") or "").upper()
    decision = str(row.get("decision") or "").upper()
    model_version = str(row.get("model_version") or "")
    feature_schema_version = str(row.get("feature_schema_version") or "")
    canonical_regime = str(row.get("canonical_regime") or "").upper()
    source_signal_id = str(row.get("source_signal_id") or "")
    source_feature_snapshot = str(row.get("source_feature_snapshot") or "")
    calculation_version = str(row.get("calculation_version") or "")
    lineage_reference = str(row.get("lineage_reference") or "")
    factors_raw = _json_mapping(row.get("factors"))

    factors: dict[str, float] = {}
    for key in FACTOR_KEYS:
        number = _finite_number(factors_raw.get(key))
        if number is None:
            return None
        factors[key] = max(-100.0, min(100.0, number))

    signed_outcome_bps = _finite_number(row.get("signed_outcome_bps"))
    mfe_bps = _finite_number(row.get("mfe_bps"))
    mae_bps = _finite_number(row.get("mae_bps"))
    if (
        not source_signal_id
        or direction not in {"LONG", "SHORT"}
        or decision not in {"WAIT", "VETO"}
        or not model_version
        or not feature_schema_version
        or not canonical_regime
        or not source_feature_snapshot
        or not calculation_version
        or not lineage_reference
        or signed_outcome_bps is None
        or mfe_bps is None
        or mae_bps is None
        or mfe_bps < 0
        or mae_bps < 0
    ):
        return None

    state = SignalState(
        source_id=source_signal_id,
        symbol=str(row.get("symbol") or "").upper(),
        event_ts=_utc(event_ts),
        resolved_at=_utc(outcome_available_at),
        decision=decision,
        direction=direction,
        model_version=model_version,
        feature_schema_version=feature_schema_version,
        canonical_regime=canonical_regime,
        factors=factors,
        source_feature_snapshot=source_feature_snapshot,
    )
    return ReservoirOutcomeState(
        state=state,
        outcome_available_at=_utc(outcome_available_at),
        signed_outcome_bps=signed_outcome_bps,
        mfe_bps=mfe_bps,
        mae_bps=mae_bps,
        calculation_version=calculation_version,
        lineage_reference=lineage_reference,
    )


async def _load_reservoir_history(
    conn: asyncpg.Connection,
    current: SignalState,
    *,
    limit: int = RESERVOIR_HISTORY_LIMIT,
) -> tuple[ReservoirOutcomeState, ...]:
    """Load a point-in-time reservoir sample without crowding out older periods.

    A global ``ORDER BY event_ts DESC LIMIT 300`` eventually fills with only the newest
    one or two calendar days as the reservoir grows. Decision Memory requires three
    independent calendar periods, so the live read is explicitly stratified by day:
    up to one third of the requested history from each of the current calendar day and
    the two preceding days. Similarity gates remain unchanged and still fail closed when
    any period lacks enough comparable evidence.
    """
    if limit < MINIMUM_PERIODS:
        raise ValueError("reservoir history limit must cover all required periods")
    rows_per_period = max(1, limit // MINIMUM_PERIODS)
    rows = await conn.fetch(
        """with periods as (
             select gs as period_no,
                    date_trunc('day',$6::timestamptz) - (gs * interval '1 day') as period_start
               from generate_series(0,$7::int - 1) gs
           )
           select picked.source_signal_id,picked.symbol,picked.event_ts,
                  picked.outcome_available_at,picked.decision,picked.direction,
                  picked.model_version,picked.feature_schema_version,
                  picked.canonical_regime,picked.factors,picked.signed_outcome_bps,
                  picked.mfe_bps,picked.mae_bps,picked.calculation_version,
                  picked.source_feature_snapshot,picked.lineage_reference
             from periods p
             cross join lateral (
               select source_signal_id,symbol,event_ts,outcome_available_at,decision,direction,
                      model_version,feature_schema_version,canonical_regime,factors,
                      signed_outcome_bps,mfe_bps,mae_bps,calculation_version,
                      source_feature_snapshot,lineage_reference
                 from veto.decision_memory_outcome_states
                where symbol=$1
                  and direction=$2
                  and decision=$3
                  and model_version=$4
                  and feature_schema_version=$5
                  and outcome_horizon='5m'
                  and semantic_scope='DESCRIPTIVE_ONLY'
                  and grants_decision_authority=false
                  and grants_risk_authority=false
                  and grants_execution_authority=false
                  and event_ts >= p.period_start
                  and event_ts < p.period_start + interval '1 day'
                  and event_ts < $6
                  and outcome_available_at <= $6
                order by event_ts desc,source_signal_id desc
                limit $8
             ) picked
            order by picked.event_ts desc,picked.source_signal_id desc
            limit $9""",
        current.symbol,
        current.direction,
        current.decision,
        current.model_version,
        current.feature_schema_version,
        current.event_ts,
        MINIMUM_PERIODS,
        rows_per_period,
        limit,
    )
    parsed = (_parse_reservoir_row(dict(row)) for row in rows)
    return tuple(row for row in parsed if row is not None)


def _opaque_state_id(row: ReservoirOutcomeState) -> str:
    payload = "|".join(
        (
            row.state.source_id,
            row.state.symbol,
            row.state.event_ts.isoformat(),
            row.state.direction,
            row.state.model_version,
            row.calculation_version,
        )
    )
    return "reservoir-analogue:" + hashlib.sha256(payload.encode()).hexdigest()[:20]


def build_reservoir_similarity(
    current: SignalState,
    history: Sequence[ReservoirOutcomeState],
) -> SimilarityResult:
    scored: list[tuple[float, ReservoirOutcomeState]] = []
    for row in history:
        state = row.state
        if (
            state.symbol != current.symbol
            or state.direction != current.direction
            or state.decision != current.decision
            or state.model_version != current.model_version
            or state.feature_schema_version != current.feature_schema_version
            or state.event_ts >= current.event_ts
            or row.outcome_available_at > current.event_ts
        ):
            continue
        similarity = signal_similarity(current, state)
        if similarity >= MINIMUM_SIMILARITY:
            scored.append((similarity, row))

    selected = sorted(
        scored,
        key=lambda item: (
            -item[0],
            -item[1].state.event_ts.timestamp(),
            item[1].state.source_id,
        ),
    )[:TOP_K]
    periods = tuple(sorted({row.state.event_ts.date().isoformat() for _, row in selected}))
    average_similarity = None if not selected else sum(score for score, _ in selected) / len(selected)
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
            methodology_version=RESERVOIR_SIMILARITY_VERSION,
            analogues=(),
            suppression_reason=(
                "INSUFFICIENT_SAMPLE"
                if len(selected) < MINIMUM_SAMPLE
                else "INSUFFICIENT_PERIOD_DIVERSITY"
            ),
            unique_periods=len(periods),
        )

    outcomes = [row.signed_outcome_bps for _, row in selected]
    mfes = [row.mfe_bps for _, row in selected]
    maes = [row.mae_bps for _, row in selected]
    positives = sum(1 for value in outcomes if value > 0)
    negatives = sum(1 for value in outcomes if value < 0)
    weights = [score for score, _ in selected]
    total_weight = sum(weights)
    expected = (
        None
        if total_weight <= 0
        else sum(weight * row.signed_outcome_bps for weight, (_, row) in zip(weights, selected))
        / total_weight
    )
    average = float(average_similarity or 0.0)
    confidence = "HIGH" if len(selected) >= 75 and average >= 0.78 else "MODERATE"
    analogues = tuple(
        HistoricalAnalogue(
            state_id=_opaque_state_id(row),
            rank=rank,
            similarity=round(score, 4),
            period=row.state.event_ts.date().isoformat(),
            signed_outcome_bps=round(row.signed_outcome_bps, 4),
            mfe_bps=round(row.mfe_bps, 4),
            mae_bps=round(row.mae_bps, 4),
            observed_at=row.state.event_ts,
            outcome_horizon="5m",
            calculation_version=row.calculation_version,
            lineage_reference=row.lineage_reference,
        )
        for rank, (score, row) in enumerate(selected[:ANALOGUE_LIMIT], start=1)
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
        methodology_version=RESERVOIR_SIMILARITY_VERSION,
        analogues=analogues,
        suppression_reason=None,
        unique_periods=len(periods),
    )


async def publish_reservoir_memory_for_symbol(
    conn: asyncpg.Connection,
    symbol: str,
    *,
    now: datetime | None = None,
) -> bool:
    observed_now = _utc(now or datetime.now(timezone.utc))
    if not await conn.fetchval("select to_regclass('public.veto_decision_memory')"):
        return False
    if not await conn.fetchval("select to_regclass('veto.decision_memory_outcome_states')"):
        return False

    current = await _load_current(conn, symbol)
    if current is None:
        return False
    if await _memory_still_current(conn, current, observed_now):
        return False

    history = await _load_reservoir_history(conn, current)
    if len(history) < MINIMUM_SAMPLE:
        return False
    similarity = build_reservoir_similarity(current, history)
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
        f"admission-outcome-reservoir-memory:{current.symbol}:{current.source_id}:"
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
        _db_numeric(snapshot.positive_outcome_share),
        _db_numeric(snapshot.negative_outcome_share),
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
