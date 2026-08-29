from __future__ import annotations

import json
from typing import Any, Mapping

import asyncpg

from .chatgpt_service import VetoEvidenceUnavailable, _dsn, _iso
from .pretrade_evidence_repository import load_latest_pretrade_evidence_snapshot
from .similarity import HistoricalState, find_similar_states


CHATGPT_SIMILARITY_VERSION = "chatgpt-similarity-v2"


def _mapping(value: object) -> Mapping[str, Any]:
    if isinstance(value, Mapping):
        return value
    if isinstance(value, str):
        parsed = json.loads(value)
        if isinstance(parsed, Mapping):
            return parsed
    return {}


def _numeric_mapping(value: object) -> dict[str, float]:
    result: dict[str, float] = {}
    for key, raw in _mapping(value).items():
        try:
            result[str(key)] = float(raw)
        except (TypeError, ValueError):
            continue
    return result


def _top_driver_overlap(current: Mapping[str, float], historical: Mapping[str, float], *, limit: int = 6) -> list[dict[str, float | str]]:
    shared = []
    for key in set(current).intersection(historical):
        a = float(current[key])
        b = float(historical[key])
        scale = max(abs(a), abs(b), 1.0)
        closeness = max(0.0, 1.0 - abs(a - b) / scale)
        shared.append((closeness, key, a, b))
    shared.sort(reverse=True)
    return [
        {"metric": key, "current": round(a, 6), "historical": round(b, 6), "closeness": round(score, 4)}
        for score, key, a, b in shared[:limit]
    ]


async def find_historical_analogues(
    symbol: str,
    *,
    horizon: str = "24h",
    max_age_seconds: int = 30,
    minimum_sample: int = 10,
    top_k: int = 50,
    minimum_similarity: float = 0.60,
) -> dict[str, Any]:
    symbol = symbol.strip().upper()
    horizon = horizon.strip().lower()
    if not symbol or len(symbol) > 32:
        raise ValueError("symbol is required")
    if horizon not in {"5m", "15m", "1h", "4h", "24h"}:
        raise ValueError("unsupported horizon")
    minimum_sample = max(5, min(int(minimum_sample), 100))
    top_k = max(minimum_sample, min(int(top_k), 200))
    minimum_similarity = max(0.0, min(float(minimum_similarity), 1.0))

    conn = await asyncpg.connect(_dsn(), command_timeout=15)
    try:
        current = await load_latest_pretrade_evidence_snapshot(
            conn, symbol=symbol, max_age_seconds=max(5, min(max_age_seconds, 300))
        )
        if current is None:
            raise VetoEvidenceUnavailable(f"No fresh canonical evidence snapshot exists for {symbol}.")

        rows = await conn.fetch(
            """select distinct on (p.snapshot_id)
                 p.snapshot_id::text,p.observed_at,p.feature_values,p.regime_probabilities,
                 d.decision_id::text,o.signed_return_bps,o.maximum_favorable_excursion_bps,
                 o.maximum_adverse_excursion_bps,o.observed_at as outcome_observed_at
               from veto.pretrade_evidence_snapshots p
               join veto.decision_records d
                 on d.feature_snapshot_reference=p.source_feature_snapshot
                and upper(d.instrument_id) like upper(p.symbol)||'%'
               join veto.decision_outcomes o
                 on o.decision_id=d.decision_id and o.horizon=$2
               where upper(p.symbol)=upper($1)
                 and p.public_scope=true
                 and p.snapshot_id<>$3::uuid
                 and p.observed_at < $4
               order by p.snapshot_id,o.observed_at desc
               limit 2000""",
            symbol,
            horizon,
            str(current["snapshot_id"]),
            current["observed_at"],
        )
    finally:
        await conn.close()

    current_features = _numeric_mapping(current["feature_values"])
    current_regimes = _numeric_mapping(current["regime_probabilities"])
    if not current_features or not current_regimes:
        raise VetoEvidenceUnavailable("Current canonical evidence lacks comparable feature/regime vectors.")

    history: list[HistoricalState] = []
    source_rows: dict[str, Mapping[str, Any]] = {}
    for row in rows:
        features = _numeric_mapping(row["feature_values"])
        regimes = _numeric_mapping(row["regime_probabilities"])
        if not features or not regimes:
            continue
        state_id = str(row["snapshot_id"])
        history.append(
            HistoricalState(
                state_id=state_id,
                features=features,
                regime_probabilities=regimes,
                signed_outcome_bps=float(row["signed_return_bps"]),
                mfe_bps=float(row["maximum_favorable_excursion_bps"]),
                mae_bps=float(row["maximum_adverse_excursion_bps"]),
                period=str(row["observed_at"].date()),
            )
        )
        source_rows[state_id] = row

    feature_keys = tuple(sorted(current_features.keys()))
    regime_keys = tuple(sorted(current_regimes.keys()))
    result = find_similar_states(
        current_features,
        current_regimes,
        history,
        feature_keys=feature_keys,
        regime_keys=regime_keys,
        minimum_sample=minimum_sample,
        top_k=top_k,
        minimum_similarity=minimum_similarity,
    )

    # Produce a small explainable analogue set using the same similarity formula,
    # while keeping aggregate statistics delegated to the canonical similarity engine.
    def cosine(left: Mapping[str, float], right: Mapping[str, float], keys: tuple[str, ...]) -> float:
        from math import sqrt
        dot = sum(float(left.get(k, 0.0)) * float(right.get(k, 0.0)) for k in keys)
        ln = sqrt(sum(float(left.get(k, 0.0)) ** 2 for k in keys))
        rn = sqrt(sum(float(right.get(k, 0.0)) ** 2 for k in keys))
        return 0.0 if ln <= 0 or rn <= 0 else max(-1.0, min(1.0, dot / (ln * rn)))

    scored: list[tuple[float, HistoricalState]] = []
    for state in history:
        score = 0.70 * cosine(current_features, state.features, feature_keys) + 0.30 * cosine(current_regimes, state.regime_probabilities, regime_keys)
        if score >= minimum_similarity:
            scored.append((score, state))
    scored.sort(key=lambda item: item[0], reverse=True)

    analogues = []
    for score, state in scored[:5]:
        row = source_rows[state.state_id]
        analogues.append(
            {
                "snapshot_id": state.state_id,
                "observed_at": _iso(row["observed_at"]),
                "similarity": round(score, 4),
                "outcome_horizon": horizon,
                "signed_outcome_bps": state.signed_outcome_bps,
                "mfe_bps": state.mfe_bps,
                "mae_bps": state.mae_bps,
                "decision_id": row["decision_id"],
                "top_shared_drivers": _top_driver_overlap(current_features, state.features),
            }
        )

    return {
        "status": "HISTORICAL_ANALOGUES" if result.available else "INSUFFICIENT_SAMPLE",
        "symbol": symbol,
        "current_snapshot_id": str(current["snapshot_id"]),
        "current_observed_at": _iso(current["observed_at"]),
        "horizon": horizon,
        "sample_size": result.sample_size,
        "positive_rate_pct": result.positive_rate,
        "negative_rate_pct": result.negative_rate,
        "median_outcome_bps": result.median_outcome_bps,
        "median_mfe_bps": result.median_mfe_bps,
        "median_mae_bps": result.median_mae_bps,
        "similarity_weighted_expected_outcome_bps": result.expected_outcome_bps,
        "confidence": result.confidence,
        "average_similarity": result.average_similarity,
        "data_periods": list(result.data_periods),
        "top_analogues": analogues,
        "methodology_version": result.methodology_version,
        "adapter_version": CHATGPT_SIMILARITY_VERSION,
        "boundary": (
            "Historical similarity is descriptive evidence, not a forecast or guarantee. "
            "Statistics use only persisted historical VETO snapshots that have measured outcome records at the requested horizon."
        ),
    }
