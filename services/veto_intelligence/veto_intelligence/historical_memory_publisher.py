from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from math import isfinite
from typing import Any, Mapping
from uuid import UUID

import asyncpg

from .decision_memory import (
    DecisionMemorySnapshot,
    build_decision_memory_snapshot,
    resolve_memory_outcome_horizon,
)
from .outcome_core import EXECUTION_PATH_CALCULATION_VERSION, OUTCOME_CALCULATION_VERSION
from .similarity import HistoricalState, find_similar_states


MEMORY_CANDIDATE_LIMIT = 500
MEMORY_MINIMUM_SAMPLE = 30
MEMORY_MINIMUM_PERIODS = 2
MEMORY_ANALOGUE_LIMIT = 5


def _dict_row(value: Any) -> dict[str, Any]:
    if isinstance(value, dict):
        return value
    if isinstance(value, Mapping):
        return dict(value)
    try:
        return dict(value)
    except (TypeError, ValueError):
        return {}


def _json_object(value: Any) -> Mapping[str, Any]:
    if isinstance(value, Mapping):
        return value
    if isinstance(value, str):
        try:
            decoded = json.loads(value)
        except (TypeError, ValueError, json.JSONDecodeError):
            return {}
        return decoded if isinstance(decoded, Mapping) else {}
    return {}


def _numeric_mapping(value: Any) -> dict[str, float]:
    result: dict[str, float] = {}
    for key, raw in _json_object(value).items():
        if isinstance(raw, bool):
            continue
        try:
            number = float(raw)
        except (TypeError, ValueError):
            continue
        if isfinite(number):
            result[str(key)] = number
    return result


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _symbol_from_instrument_id(instrument_id: str) -> str:
    base = instrument_id.split(":", 1)[0]
    return base.split("-", 1)[0].upper()


def _digest(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _fingerprint(snapshot: DecisionMemorySnapshot) -> str:
    payload = "|".join(
        (
            snapshot.methodology_version,
            snapshot.similarity_methodology_version,
            snapshot.decision_id,
            snapshot.trade_horizon,
            snapshot.outcome_horizon,
            snapshot.valid_until.isoformat(),
            str(snapshot.sample_size),
            ",".join(analogue.state_id for analogue in snapshot.analogues),
        )
    )
    return _digest(payload)


def _analogue_payload(snapshot: DecisionMemorySnapshot) -> list[dict[str, object]]:
    """Return a public-safe analogue projection without raw internal lineage references."""
    return [
        {
            "state_id": f"analogue:{_digest(row.state_id)[:20]}",
            "rank": row.rank,
            "similarity": row.similarity,
            "period": row.period,
            "signed_outcome_bps": row.signed_outcome_bps,
            "mfe_bps": row.mfe_bps,
            "mae_bps": row.mae_bps,
            "observed_at": row.observed_at.isoformat(),
            "outcome_horizon": row.outcome_horizon,
            "calculation_version": row.calculation_version,
            "lineage_reference": f"sha256:{_digest(row.lineage_reference)}",
        }
        for row in snapshot.analogues
    ]


async def build_memory_snapshot_from_db(
    conn: asyncpg.Connection,
    decision_id: str,
    *,
    candidate_limit: int = MEMORY_CANDIDATE_LIMIT,
    minimum_sample: int = MEMORY_MINIMUM_SAMPLE,
    minimum_periods: int = MEMORY_MINIMUM_PERIODS,
    analogue_limit: int = MEMORY_ANALOGUE_LIMIT,
) -> DecisionMemorySnapshot | None:
    """Build public memory only from non-user-linked VETO/public decisions known at decision time."""
    current_raw = await conn.fetchrow(
        """select decision_id::text,user_id,instrument_id,direction,horizon,decision,created_at,expires_at,
                  regime_probabilities,privacy_scope,model_version,calculation_version
             from veto.decision_records
            where decision_id=$1::uuid""",
        decision_id,
    )
    current = _dict_row(current_raw)
    if (
        not current
        or current.get("user_id") is not None
        or current.get("privacy_scope") not in {"PUBLIC_MARKET", "VETO_DERIVED"}
    ):
        return None
    if current.get("decision") == "DECISION_UNAVAILABLE":
        return None
    created_at = current.get("created_at")
    expires_at = current.get("expires_at")
    trade_horizon = str(current.get("horizon") or "")
    outcome_horizon = resolve_memory_outcome_horizon(trade_horizon)
    decision_model_version = str(current.get("model_version") or "")
    decision_calculation_version = str(current.get("calculation_version") or "")
    if (
        not isinstance(created_at, datetime)
        or not isinstance(expires_at, datetime)
        or outcome_horizon is None
        or not decision_model_version
        or not decision_calculation_version
    ):
        return None
    if _utc(expires_at) <= _utc(created_at):
        return None

    current_factor_rows = await conn.fetch(
        """select factor,contribution,feature_version
             from veto.decision_factors
            where decision_id=$1::uuid
            order by ordinal""",
        decision_id,
    )
    current_features: dict[str, float] = {}
    current_feature_versions: dict[str, str] = {}
    for raw in current_factor_rows:
        row = _dict_row(raw)
        try:
            contribution = float(row.get("contribution"))
        except (TypeError, ValueError):
            continue
        factor = str(row.get("factor") or "")
        feature_version = str(row.get("feature_version") or "")
        if not factor or not feature_version or not isfinite(contribution):
            continue
        if factor in current_features:
            return None
        current_features[factor] = contribution
        current_feature_versions[factor] = feature_version
    current_regimes = _numeric_mapping(current.get("regime_probabilities"))
    if not current_features or not current_regimes:
        return None

    candidate_rows = await conn.fetch(
        """select d.decision_id::text,d.created_at,d.regime_probabilities,
                  o.resolved_at,o.signed_return_bps,
                  o.maximum_favorable_excursion_bps,o.maximum_adverse_excursion_bps,
                  o.horizon as outcome_horizon,o.calculation_version,o.source_price_reference
             from veto.decision_records d
             join lateral (
               select resolved_at,signed_return_bps,maximum_favorable_excursion_bps,
                      maximum_adverse_excursion_bps,horizon,calculation_version,source_price_reference
                 from veto.decision_outcomes
                where decision_id=d.decision_id and horizon=$5 and calculation_version=any($6::text[])
                  and resolved_at <= $4
                order by array_position($6::text[],calculation_version)
                limit 1
             ) o on true
            where d.instrument_id=$1
              and d.direction=$2
              and d.horizon=$3
              and d.decision <> 'DECISION_UNAVAILABLE'
              and d.user_id is null
              and d.privacy_scope in ('PUBLIC_MARKET','VETO_DERIVED')
              and d.created_at < $4
              and d.model_version=$7
              and d.calculation_version=$8
            order by d.created_at desc
            limit $9""",
        str(current["instrument_id"]),
        str(current["direction"]),
        trade_horizon,
        _utc(created_at),
        outcome_horizon,
        [EXECUTION_PATH_CALCULATION_VERSION, OUTCOME_CALCULATION_VERSION],
        decision_model_version,
        decision_calculation_version,
        candidate_limit,
    )
    candidates = [_dict_row(row) for row in candidate_rows]
    candidate_ids = [UUID(str(row["decision_id"])) for row in candidates if row.get("decision_id")]
    if not candidate_ids:
        similarity = find_similar_states(
            current_features,
            current_regimes,
            (),
            feature_keys=tuple(sorted(current_features)),
            regime_keys=tuple(sorted(current_regimes)),
            minimum_sample=minimum_sample,
            analogue_limit=analogue_limit,
            as_of=_utc(created_at),
            minimum_unique_periods=minimum_periods,
        )
        return build_decision_memory_snapshot(
            decision_id=str(current["decision_id"]),
            symbol=_symbol_from_instrument_id(str(current["instrument_id"])),
            observed_at=_utc(created_at),
            valid_until=_utc(expires_at),
            decision=str(current["decision"]),
            direction=str(current["direction"]),
            trade_horizon=trade_horizon,
            outcome_horizon=outcome_horizon,
            similarity=similarity,
            minimum_unique_periods=minimum_periods,
        )

    factor_rows = await conn.fetch(
        """select decision_id::text,factor,contribution,feature_version
             from veto.decision_factors
            where decision_id = any($1::uuid[])
            order by decision_id,ordinal""",
        candidate_ids,
    )
    factors_by_decision: dict[str, dict[str, float]] = {}
    versions_by_decision: dict[str, dict[str, str]] = {}
    invalid_factor_sets: set[str] = set()
    for raw in factor_rows:
        row = _dict_row(raw)
        state_id = str(row.get("decision_id") or "")
        factor = str(row.get("factor") or "")
        feature_version = str(row.get("feature_version") or "")
        try:
            contribution = float(row.get("contribution"))
        except (TypeError, ValueError):
            continue
        if not state_id or not factor or not feature_version or not isfinite(contribution):
            continue
        factors = factors_by_decision.setdefault(state_id, {})
        versions = versions_by_decision.setdefault(state_id, {})
        if factor in factors:
            invalid_factor_sets.add(state_id)
            continue
        factors[factor] = contribution
        versions[factor] = feature_version

    history: list[HistoricalState] = []
    for row in candidates:
        state_id = str(row.get("decision_id") or "")
        state_created = row.get("created_at")
        outcome_available = row.get("resolved_at")
        if (
            not state_id
            or state_id in invalid_factor_sets
            or not isinstance(state_created, datetime)
            or not isinstance(outcome_available, datetime)
        ):
            continue
        features = factors_by_decision.get(state_id, {})
        feature_versions = versions_by_decision.get(state_id, {})
        regimes = _numeric_mapping(row.get("regime_probabilities"))
        if (
            not features
            or not regimes
            or set(features) != set(current_features)
            or feature_versions != current_feature_versions
            or set(regimes) != set(current_regimes)
        ):
            continue
        try:
            signed_outcome = float(row["signed_return_bps"])
            mfe = float(row["maximum_favorable_excursion_bps"])
            mae = float(row["maximum_adverse_excursion_bps"])
        except (KeyError, TypeError, ValueError):
            continue
        if not all(isfinite(value) for value in (signed_outcome, mfe, mae)) or mfe < 0 or mae < 0:
            continue
        source_price_reference = str(row.get("source_price_reference") or "")
        calculation_version = str(row.get("calculation_version") or "")
        candidate_outcome_horizon = str(row.get("outcome_horizon") or "")
        if not source_price_reference or not calculation_version or candidate_outcome_horizon != outcome_horizon:
            continue
        history.append(
            HistoricalState(
                state_id=state_id,
                features=features,
                regime_probabilities=regimes,
                signed_outcome_bps=signed_outcome,
                mfe_bps=mfe,
                mae_bps=mae,
                period=_utc(state_created).strftime("%Y-%m-%d"),
                observed_at=_utc(state_created),
                outcome_available_at=_utc(outcome_available),
                outcome_horizon=candidate_outcome_horizon,
                calculation_version=calculation_version,
                lineage_reference=(
                    f"decision:{state_id}|outcome:{candidate_outcome_horizon}:{calculation_version}"
                    f"|price:{source_price_reference}"
                ),
            )
        )

    similarity = find_similar_states(
        current_features,
        current_regimes,
        history,
        feature_keys=tuple(sorted(current_features)),
        regime_keys=tuple(sorted(current_regimes)),
        minimum_sample=minimum_sample,
        analogue_limit=analogue_limit,
        as_of=_utc(created_at),
        minimum_unique_periods=minimum_periods,
    )
    return build_decision_memory_snapshot(
        decision_id=str(current["decision_id"]),
        symbol=_symbol_from_instrument_id(str(current["instrument_id"])),
        observed_at=_utc(created_at),
        valid_until=_utc(expires_at),
        decision=str(current["decision"]),
        direction=str(current["direction"]),
        trade_horizon=trade_horizon,
        outcome_horizon=outcome_horizon,
        similarity=similarity,
        minimum_unique_periods=minimum_periods,
    )


async def publish_decision_memory_on_connection(
    conn: asyncpg.Connection,
    decision_id: str,
) -> DecisionMemorySnapshot | None:
    """Publish a descriptive memory snapshot for an already committed source decision."""
    if not await conn.fetchval("select to_regclass('public.veto_decision_memory')"):
        return None
    snapshot = await build_memory_snapshot_from_db(conn, decision_id)
    if snapshot is None:
        return None
    fingerprint = _fingerprint(snapshot)
    source_reference = (
        f"decision:{snapshot.decision_id}|similarity:{snapshot.similarity_methodology_version}"
        f"|memory:{snapshot.methodology_version}"
    )
    await conn.execute(
        """insert into public.veto_decision_memory(
             memory_fingerprint,decision_id,symbol,observed_at,valid_until,decision,direction,
             trade_horizon,outcome_horizon,sample_size,positive_outcome_share,negative_outcome_share,
             median_outcome_bps,median_mfe_bps,median_mae_bps,expected_outcome_bps,average_similarity,
             confidence,data_periods,analogues,similarity_methodology_version,methodology_version,
             semantic_scope,source_reference
           ) values(
             $1,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20::jsonb,$21,$22,$23,$24
           ) on conflict(memory_fingerprint) do nothing""",
        fingerprint,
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
        json.dumps(_analogue_payload(snapshot), separators=(",", ":")),
        snapshot.similarity_methodology_version,
        snapshot.methodology_version,
        snapshot.semantic_scope,
        source_reference,
    )
    return snapshot


async def publish_decision_memory(
    pool: asyncpg.Pool,
    decision_id: str,
) -> DecisionMemorySnapshot | None:
    async with pool.acquire() as conn:
        return await publish_decision_memory_on_connection(conn, decision_id)
