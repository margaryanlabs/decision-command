from __future__ import annotations

import asyncio
import hashlib
from collections import defaultdict
from statistics import mean
from typing import Any

from .calibration_facts import FEATURE_COLUMNS
from .connection import ConnectionSource, open_connection
from .validation import detect_edge_decay, interaction_spread, rolling_walk_forward

INTERACTIONS = (
    ("oi_shock_z", "funding_z"),
    ("order_flow_imbalance", "microprice_edge_bps"),
    ("liquidity_vacuum_z", "quote_churn_z"),
    ("liquidation_pressure_z", "liquidity_vacuum_z"),
    ("cvd_price_divergence", "order_flow_imbalance"),
)
COMPACT_FEATURES = frozenset(FEATURE_COLUMNS)
COMPACT_INTERACTIONS = tuple(
    (feature_a, feature_b)
    for feature_a, feature_b in INTERACTIONS
    if feature_a in COMPACT_FEATURES and feature_b in COMPACT_FEATURES
)
VALIDATION_COMPACT_MIN_FACTS = 2_000
VALIDATION_FACT_QUERY_TIMEOUT_SECONDS = 30.0
VALIDATION_MIN_INTERVAL_SECONDS = 900
VALIDATION_STARTUP_BASE_SECONDS = 90
VALIDATION_STARTUP_SPREAD_SECONDS = 120


def _startup_delay(model_version: str) -> int:
    digest = hashlib.sha256(model_version.encode()).digest()
    offset = int.from_bytes(digest[:2], "big") % VALIDATION_STARTUP_SPREAD_SECONDS
    return VALIDATION_STARTUP_BASE_SECONDS + offset


def _baseline_preserved(model_version: str, fact_count: int, status: str) -> dict[str, Any]:
    return {
        "model_version": model_version,
        "status": status,
        "fact_count": fact_count,
        "validation": [],
        "interactions": [],
        "baseline_preserved": True,
    }


async def recompute_validation(
    source: ConnectionSource,
    *,
    model_version: str = "tactical-v0.1",
) -> dict[str, Any]:
    """Recompute validation from the narrow tactical outcome-fact projection only.

    The live worker must never rescan the multi-gigabyte signal-observation heap or join
    feature history for periodic validation. Until enough compact facts exist, existing
    validation summaries are left untouched. Historical MFE/MAE values are also preserved
    because the compact terminal-outcome projection does not claim path-extrema evidence.
    """
    conn = await open_connection(source)
    try:
        available = await conn.fetchval("select to_regclass('veto.calibration_outcome_facts')")
        if not available:
            return _baseline_preserved(model_version, 0, "FACT_TABLE_UNAVAILABLE")

        fact_count = int(
            await conn.fetchval(
                "select count(*) from veto.calibration_outcome_facts where model_version=$1",
                model_version,
                timeout=VALIDATION_FACT_QUERY_TIMEOUT_SECONDS,
            )
            or 0
        )
        if fact_count < VALIDATION_COMPACT_MIN_FACTS:
            return _baseline_preserved(
                model_version,
                fact_count,
                "INSUFFICIENT_COMPACT_FACTS",
            )

        rows = await conn.fetch(
            """select action,direction,horizon,directional_edge_bps,direction_correct,
                      source_signal_created_at,order_flow_imbalance,microprice_edge_bps,
                      depth_imbalance,cvd_price_divergence,venue_dislocation_bps,
                      funding_z,oi_shock_z,liquidity_vacuum_z,quote_churn_z,
                      volatility_shock_z
                 from veto.calibration_outcome_facts
                where model_version=$1 and direction in ('long','short')
                order by action,direction,horizon,source_signal_created_at""",
            model_version,
            timeout=VALIDATION_FACT_QUERY_TIMEOUT_SECONDS,
        )

        prior_rows = await conn.fetch(
            """select action,direction,horizon,median_mfe_bps,median_mae_bps
                 from veto.validation_summaries
                where model_version=$1""",
            model_version,
        )
        prior_path = {
            (row["action"], row["direction"], row["horizon"]): (
                row["median_mfe_bps"],
                row["median_mae_bps"],
            )
            for row in prior_rows
        }

        grouped: dict[tuple[str, str, str], list[Any]] = defaultdict(list)
        for row in rows:
            grouped[(row["action"], row["direction"], row["horizon"])].append(row)

        summaries: list[dict[str, Any]] = []
        for (action, direction, horizon), items in grouped.items():
            edges = [
                float(row["directional_edge_bps"])
                for row in items
                if row["directional_edge_bps"] is not None
            ]
            paired = [
                (float(row["directional_edge_bps"]), bool(row["direction_correct"]))
                for row in items
                if row["directional_edge_bps"] is not None
                and row["direction_correct"] is not None
            ]
            folds = (
                rolling_walk_forward(
                    [edge for edge, _ in paired],
                    [hit for _, hit in paired],
                    train_size=120,
                    test_size=40,
                )
                if len(paired) >= 160
                else []
            )
            wf_edges = [
                fold.test_mean_edge_bps
                for fold in folds
                if fold.test_mean_edge_bps is not None
            ]
            wf_hits = [
                fold.test_hit_rate
                for fold in folds
                if fold.test_hit_rate is not None
            ]
            wf_edge = mean(wf_edges) if wf_edges else None
            wf_hit = mean(wf_hits) if wf_hits else None
            decay = detect_edge_decay(edges, window=80) if edges else detect_edge_decay([], window=80)
            median_mfe, median_mae = prior_path.get(
                (action, direction, horizon),
                (None, None),
            )
            await conn.execute(
                """insert into veto.validation_summaries(
                     model_version,action,direction,horizon,computed_at,walk_forward_folds,
                     walk_forward_mean_edge_bps,walk_forward_hit_rate,decay_status,
                     recent_edge_bps,prior_edge_bps,retention_ratio,median_mfe_bps,
                     median_mae_bps
                   ) values($1,$2,$3,$4,now(),$5,$6,$7,$8,$9,$10,$11,$12,$13)
                   on conflict(model_version,action,direction,horizon) do update set
                     computed_at=excluded.computed_at,
                     walk_forward_folds=excluded.walk_forward_folds,
                     walk_forward_mean_edge_bps=excluded.walk_forward_mean_edge_bps,
                     walk_forward_hit_rate=excluded.walk_forward_hit_rate,
                     decay_status=excluded.decay_status,
                     recent_edge_bps=excluded.recent_edge_bps,
                     prior_edge_bps=excluded.prior_edge_bps,
                     retention_ratio=excluded.retention_ratio,
                     median_mfe_bps=coalesce(veto.validation_summaries.median_mfe_bps,excluded.median_mfe_bps),
                     median_mae_bps=coalesce(veto.validation_summaries.median_mae_bps,excluded.median_mae_bps)""",
                model_version,
                action,
                direction,
                horizon,
                len(folds),
                wf_edge,
                wf_hit,
                decay.status,
                decay.recent_mean_edge_bps,
                decay.prior_mean_edge_bps,
                decay.retention_ratio,
                median_mfe,
                median_mae,
            )
            summaries.append(
                {
                    "action": action,
                    "direction": direction,
                    "horizon": horizon,
                    "folds": len(folds),
                    "walk_forward_edge_bps": wf_edge,
                    "walk_forward_hit_rate": wf_hit,
                    "decay_status": decay.status,
                    "median_mfe_bps": None if median_mfe is None else float(median_mfe),
                    "median_mae_bps": None if median_mae is None else float(median_mae),
                    "path_metrics_source": "PRESERVED_BASELINE",
                }
            )

        buckets: dict[tuple[str, str, str, str], list[tuple[float, float, float]]] = defaultdict(list)
        for row in rows:
            edge = row["directional_edge_bps"]
            if edge is None:
                continue
            for feature_a, feature_b in COMPACT_INTERACTIONS:
                value_a = row[feature_a]
                value_b = row[feature_b]
                if isinstance(value_a, (int, float)) and isinstance(value_b, (int, float)):
                    buckets[(row["direction"], row["horizon"], feature_a, feature_b)].append(
                        (float(value_a), float(value_b), float(edge))
                    )

        interaction_rows: list[dict[str, Any]] = []
        for (direction, horizon, feature_a, feature_b), values in buckets.items():
            result = interaction_spread(values)
            await conn.execute(
                """insert into veto.feature_interaction_summaries(
                     model_version,horizon,direction,feature_a,feature_b,computed_at,n,
                     high_high_edge_bps,low_low_edge_bps,spread_bps
                   ) values($1,$2,$3,$4,$5,now(),$6,$7,$8,$9)
                   on conflict(model_version,horizon,direction,feature_a,feature_b) do update set
                     computed_at=excluded.computed_at,n=excluded.n,
                     high_high_edge_bps=excluded.high_high_edge_bps,
                     low_low_edge_bps=excluded.low_low_edge_bps,
                     spread_bps=excluded.spread_bps""",
                model_version,
                horizon,
                direction,
                feature_a,
                feature_b,
                result["n"],
                result["high_high_edge_bps"],
                result["low_low_edge_bps"],
                result["spread_bps"],
            )
            interaction_rows.append(
                {
                    "direction": direction,
                    "horizon": horizon,
                    "feature_a": feature_a,
                    "feature_b": feature_b,
                    **result,
                }
            )

        return {
            "model_version": model_version,
            "status": "LIVE_COMPACT",
            "fact_count": fact_count,
            "validation": summaries,
            "interactions": interaction_rows,
            "baseline_preserved": False,
            "path_metrics_source": "PRESERVED_BASELINE",
        }
    finally:
        await conn.close()


async def validation_loop(
    source: ConnectionSource,
    *,
    model_version: str = "tactical-v0.1",
    interval_seconds: int = 180,
) -> None:
    await asyncio.sleep(_startup_delay(model_version))
    effective_interval = max(interval_seconds, VALIDATION_MIN_INTERVAL_SECONDS)
    while True:
        try:
            result = await recompute_validation(source, model_version=model_version)
            if result.get("status") != "LIVE_COMPACT":
                print(
                    "validation-runner baseline preserved: "
                    f"{model_version} · {result.get('status')} · facts={result.get('fact_count', 0)}"
                )
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"validation-runner error: {type(exc).__name__}: {exc}")
        await asyncio.sleep(effective_interval)
