from __future__ import annotations

import json
from typing import Any, Mapping

import asyncpg

FEATURE_COLUMNS = (
    "order_flow_imbalance",
    "microprice_edge_bps",
    "depth_imbalance",
    "cvd_price_divergence",
    "venue_dislocation_bps",
    "funding_z",
    "oi_shock_z",
    "liquidity_vacuum_z",
    "quote_churn_z",
    "volatility_shock_z",
)


def _mapping(value: Any) -> Mapping[str, Any]:
    if isinstance(value, Mapping):
        return value
    if isinstance(value, str):
        try:
            decoded = json.loads(value)
        except (TypeError, ValueError):
            return {}
        return decoded if isinstance(decoded, Mapping) else {}
    return {}


def _number(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


async def upsert_calibration_fact(
    connection: asyncpg.Connection,
    *,
    signal_id: str,
    horizon: str,
    observed_at: Any,
    model_version: str,
    action: str,
    direction: str | None,
    evidence: Any,
    abs_move_bps: float | None,
    directional_edge_bps: float | None,
    direction_correct: bool | None,
    source_signal_created_at: Any,
) -> None:
    """Persist one narrow research fact alongside a measured shadow outcome.

    This table is descriptive research infrastructure only. It deliberately stores only
    the ten calibration features instead of the full signal ``evidence`` JSON so periodic
    calibration never has to rescan the multi-gigabyte signal-observation heap.
    """
    payload = _mapping(evidence)
    features = _mapping(payload.get("features"))
    regime = str(payload.get("regime") or "UNKNOWN")
    values = [_number(features.get(name)) for name in FEATURE_COLUMNS]
    normalized_direction = str(direction or "neutral").lower()
    if normalized_direction not in {"long", "short", "neutral"}:
        normalized_direction = "neutral"

    await connection.execute(
        """insert into veto.calibration_outcome_facts(
             signal_id,horizon,observed_at,model_version,action,direction,regime,
             abs_move_bps,directional_edge_bps,direction_correct,
             order_flow_imbalance,microprice_edge_bps,depth_imbalance,
             cvd_price_divergence,venue_dislocation_bps,funding_z,oi_shock_z,
             liquidity_vacuum_z,quote_churn_z,volatility_shock_z,
             source_signal_created_at,materialized_at
           ) values(
             $1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10,
             $11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,now()
           )
           on conflict(signal_id,horizon) do update set
             observed_at=excluded.observed_at,
             model_version=excluded.model_version,
             action=excluded.action,
             direction=excluded.direction,
             regime=excluded.regime,
             abs_move_bps=excluded.abs_move_bps,
             directional_edge_bps=excluded.directional_edge_bps,
             direction_correct=excluded.direction_correct,
             order_flow_imbalance=excluded.order_flow_imbalance,
             microprice_edge_bps=excluded.microprice_edge_bps,
             depth_imbalance=excluded.depth_imbalance,
             cvd_price_divergence=excluded.cvd_price_divergence,
             venue_dislocation_bps=excluded.venue_dislocation_bps,
             funding_z=excluded.funding_z,
             oi_shock_z=excluded.oi_shock_z,
             liquidity_vacuum_z=excluded.liquidity_vacuum_z,
             quote_churn_z=excluded.quote_churn_z,
             volatility_shock_z=excluded.volatility_shock_z,
             source_signal_created_at=excluded.source_signal_created_at,
             materialized_at=now()""",
        signal_id,
        horizon,
        observed_at,
        model_version,
        action,
        normalized_direction,
        regime,
        abs_move_bps,
        directional_edge_bps,
        direction_correct,
        *values,
        source_signal_created_at,
    )
