from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any, Mapping, Sequence

import asyncpg

from .kronos_market_data import veto_instrument_id

LIVE_REGIME_PROJECTION_VERSION = "veto-live-regime-v1"


def _dict_row(value: Any) -> dict[str, Any]:
    if isinstance(value, dict):
        return value
    if isinstance(value, Mapping):
        return dict(value)
    try:
        return dict(value)
    except (TypeError, ValueError):
        return {}


def _json_value(value: Any, fallback: object) -> object:
    if isinstance(value, (dict, list)):
        return value
    if isinstance(value, str):
        try:
            return json.loads(value)
        except (TypeError, ValueError, json.JSONDecodeError):
            return fallback
    return fallback


async def publish_symbol_regime(conn: asyncpg.Connection, symbol: str) -> bool:
    """Project V189/V190 evidence to the bounded public LIVE table.

    No regime inference occurs here. The function only copies the canonical V189
    snapshot and the latest V190 stability assessment attached to that observation.
    """
    instrument_id = veto_instrument_id(symbol)
    raw_regime = await conn.fetchrow(
        """select instrument_id,observed_at,primary_regime,confidence,data_quality_score,
                  probabilities,source_feature_snapshot,feature_schema_version,
                  regime_model_version,projection_version
             from veto.regime_snapshots
            where instrument_id=$1
            limit 1""",
        instrument_id,
    )
    regime = _dict_row(raw_regime)
    if not regime:
        return False

    raw_stability = await conn.fetchrow(
        """select state,persistence_count,top_probability,runner_up_probability,
                  top_separation,probability_l1_delta,reasons,methodology_version
             from veto.regime_stability_assessments
            where instrument_id=$1 and current_observed_at <= $2
            order by current_observed_at desc,id desc
            limit 1""",
        instrument_id,
        regime["observed_at"],
    )
    stability = _dict_row(raw_stability)
    probabilities = _json_value(regime.get("probabilities"), {})
    stability_reasons = _json_value(stability.get("reasons"), []) if stability else []

    await conn.execute(
        """insert into public.veto_live_regime_latest(
             instrument_id,observed_at,primary_regime,regime_confidence,data_quality_score,
             probabilities,regime_model_version,projection_version,stability_state,
             persistence_count,top_probability,runner_up_probability,top_separation,
             probability_l1_delta,stability_reasons,stability_methodology_version,
             source_feature_snapshot,feature_schema_version,updated_at
           ) values($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16,$17,$18,now())
           on conflict(instrument_id) do update set
             observed_at=excluded.observed_at,
             primary_regime=excluded.primary_regime,
             regime_confidence=excluded.regime_confidence,
             data_quality_score=excluded.data_quality_score,
             probabilities=excluded.probabilities,
             regime_model_version=excluded.regime_model_version,
             projection_version=excluded.projection_version,
             stability_state=excluded.stability_state,
             persistence_count=excluded.persistence_count,
             top_probability=excluded.top_probability,
             runner_up_probability=excluded.runner_up_probability,
             top_separation=excluded.top_separation,
             probability_l1_delta=excluded.probability_l1_delta,
             stability_reasons=excluded.stability_reasons,
             stability_methodology_version=excluded.stability_methodology_version,
             source_feature_snapshot=excluded.source_feature_snapshot,
             feature_schema_version=excluded.feature_schema_version,
             updated_at=now()
           where excluded.observed_at >= public.veto_live_regime_latest.observed_at""",
        instrument_id,
        regime["observed_at"],
        str(regime["primary_regime"]),
        float(regime["confidence"]),
        float(regime["data_quality_score"]),
        json.dumps(probabilities, separators=(",", ":")),
        str(regime["regime_model_version"]),
        str(regime["projection_version"]),
        None if not stability else str(stability.get("state") or "") or None,
        None if not stability or stability.get("persistence_count") is None else int(stability["persistence_count"]),
        None if not stability or stability.get("top_probability") is None else float(stability["top_probability"]),
        None if not stability or stability.get("runner_up_probability") is None else float(stability["runner_up_probability"]),
        None if not stability or stability.get("top_separation") is None else float(stability["top_separation"]),
        None if not stability or stability.get("probability_l1_delta") is None else float(stability["probability_l1_delta"]),
        json.dumps(stability_reasons, separators=(",", ":")),
        None if not stability else str(stability.get("methodology_version") or "") or None,
        str(regime["source_feature_snapshot"]),
        str(regime["feature_schema_version"]),
    )
    return True


async def publish_live_regime_once(pool: asyncpg.Pool, symbols: Sequence[str]) -> tuple[str, ...]:
    published: list[str] = []
    failed: list[str] = []
    async with pool.acquire() as conn:
        for symbol in symbols:
            try:
                if await publish_symbol_regime(conn, symbol):
                    published.append(symbol.upper())
            except Exception as exc:
                failed.append(symbol)
                print(f"live-regime {symbol} error: {type(exc).__name__}: {exc}")
    # A partially successful batch still needs a failure signal. Otherwise the
    # caller resets the overload breaker and retries this DB-heavy batch in 12s.
    if failed:
        raise RuntimeError(f"LIVE_REGIME_PARTIAL_FAILURE: {len(failed)}/{len(symbols)} symbols")
    return tuple(published)
