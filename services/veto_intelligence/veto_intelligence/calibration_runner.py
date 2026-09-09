from __future__ import annotations

import asyncio
import hashlib
import json
import os
from collections import defaultdict

from .attribution import summarize_attribution
from .calibration import as_payload, summarize_group
from .calibration_facts import FEATURE_COLUMNS
from .connection import ConnectionSource, open_connection
from .promotion import evaluate_promotion

CALIBRATION_COMPACT_MIN_FACTS = 2_000
CALIBRATION_FACT_QUERY_TIMEOUT_SECONDS = 30.0
CALIBRATION_MIN_INTERVAL_SECONDS = 300
CALIBRATION_STARTUP_BASE_SECONDS = 20
CALIBRATION_STARTUP_SPREAD_SECONDS = 60


def _startup_delay(model_version: str) -> int:
    digest = hashlib.sha256(model_version.encode()).digest()
    offset = int.from_bytes(digest[:2], "big") % CALIBRATION_STARTUP_SPREAD_SECONDS
    return CALIBRATION_STARTUP_BASE_SECONDS + offset


def _baseline_preserved(model_version: str, fact_count: int, status: str) -> dict:
    return {
        "model_version": model_version,
        "status": status,
        "fact_count": fact_count,
        "groups": [],
        "regimes": [],
        "attribution": [],
        "promotion": {
            "status": "BASELINE_PRESERVED",
            "review_required": True,
            "reasons": [
                "Compact calibration facts have not reached the minimum sample gate; "
                "existing persisted calibration summaries remain unchanged."
            ],
        },
    }


async def recompute_calibration(
    source: ConnectionSource,
    *,
    model_version: str = "tactical-v0.1",
) -> dict:
    """Recompute tactical calibration from the narrow outcome-fact projection only.

    The live research loop must never rescan the multi-gigabyte ``signal_observations``
    heap. Until enough compact facts have accumulated, the function fails closed and
    leaves previously verified calibration/governance summaries untouched.
    """
    conn = await open_connection(source)
    try:
        available = await conn.fetchval(
            "select to_regclass('veto.calibration_outcome_facts')"
        )
        if not available:
            return _baseline_preserved(model_version, 0, "FACT_TABLE_UNAVAILABLE")

        fact_count = int(
            await conn.fetchval(
                "select count(*) from veto.calibration_outcome_facts where model_version=$1",
                model_version,
                timeout=CALIBRATION_FACT_QUERY_TIMEOUT_SECONDS,
            )
            or 0
        )
        if fact_count < CALIBRATION_COMPACT_MIN_FACTS:
            return _baseline_preserved(
                model_version,
                fact_count,
                "INSUFFICIENT_COMPACT_FACTS",
            )

        rows = await conn.fetch(
            """select action,direction,regime,horizon,abs_move_bps,
                      directional_edge_bps,direction_correct,
                      order_flow_imbalance,microprice_edge_bps,depth_imbalance,
                      cvd_price_divergence,venue_dislocation_bps,funding_z,oi_shock_z,
                      liquidity_vacuum_z,quote_churn_z,volatility_shock_z
                 from veto.calibration_outcome_facts
                where model_version=$1""",
            model_version,
            timeout=CALIBRATION_FACT_QUERY_TIMEOUT_SECONDS,
        )

        groups = defaultdict(lambda: {"edges": [], "abs": [], "correct": []})
        regimes = defaultdict(lambda: {"edges": [], "abs": [], "correct": []})
        features = defaultdict(lambda: {"values": [], "edges": []})
        for row in rows:
            direction = str(row["direction"] or "neutral")
            regime = str(row["regime"] or "UNKNOWN")
            key = (row["action"], direction, row["horizon"])
            for target, value in (
                ("edges", row["directional_edge_bps"]),
                ("abs", row["abs_move_bps"]),
                ("correct", row["direction_correct"]),
            ):
                groups[key][target].append(value)
            rkey = (regime, row["action"], direction, row["horizon"])
            for target, value in (
                ("edges", row["directional_edge_bps"]),
                ("abs", row["abs_move_bps"]),
                ("correct", row["direction_correct"]),
            ):
                regimes[rkey][target].append(value)
            if direction in {"long", "short"} and row["directional_edge_bps"] is not None:
                for name in FEATURE_COLUMNS:
                    value = row[name]
                    if isinstance(value, (int, float)):
                        features[(name, direction, row["horizon"])]["values"].append(
                            float(value)
                        )
                        features[(name, direction, row["horizon"])]["edges"].append(
                            float(row["directional_edge_bps"])
                        )

        payload: list[dict] = []
        regime_payload: list[dict] = []
        attribution_payload: list[dict] = []
        for (action, direction, horizon), vals in groups.items():
            summary = summarize_group(
                action=action,
                direction=direction,
                horizon=horizon,
                edges=vals["edges"],
                abs_moves=vals["abs"],
                correctness=vals["correct"],
            )
            item = as_payload(summary)
            payload.append(item)
            await conn.execute(
                """insert into veto.calibration_summaries(
                     model_version,action,direction,horizon,computed_at,n,wins,hit_rate,
                     wilson_low,wilson_high,mean_edge_bps,median_edge_bps,p10_edge_bps,
                     mean_abs_move_bps,status,eligible_for_review
                   ) values($1,$2,$3,$4,now(),$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
                   on conflict(model_version,action,direction,horizon) do update set
                     computed_at=excluded.computed_at,n=excluded.n,wins=excluded.wins,
                     hit_rate=excluded.hit_rate,wilson_low=excluded.wilson_low,
                     wilson_high=excluded.wilson_high,mean_edge_bps=excluded.mean_edge_bps,
                     median_edge_bps=excluded.median_edge_bps,p10_edge_bps=excluded.p10_edge_bps,
                     mean_abs_move_bps=excluded.mean_abs_move_bps,status=excluded.status,
                     eligible_for_review=excluded.eligible_for_review""",
                model_version,
                action,
                direction,
                horizon,
                summary.n,
                summary.wins,
                summary.hit_rate,
                summary.wilson_low,
                summary.wilson_high,
                summary.mean_edge_bps,
                summary.median_edge_bps,
                summary.p10_edge_bps,
                summary.mean_abs_move_bps,
                summary.status,
                summary.eligible_for_review,
            )

        for (regime, action, direction, horizon), vals in regimes.items():
            summary = summarize_group(
                action=action,
                direction=direction,
                horizon=horizon,
                edges=vals["edges"],
                abs_moves=vals["abs"],
                correctness=vals["correct"],
            )
            item = {"regime": regime, **as_payload(summary)}
            regime_payload.append(item)
            await conn.execute(
                """insert into veto.regime_calibration_summaries(
                     model_version,regime,action,direction,horizon,computed_at,n,hit_rate,
                     wilson_low,mean_edge_bps,p10_edge_bps,status
                   ) values($1,$2,$3,$4,$5,now(),$6,$7,$8,$9,$10,$11)
                   on conflict(model_version,regime,action,direction,horizon) do update set
                     computed_at=excluded.computed_at,n=excluded.n,hit_rate=excluded.hit_rate,
                     wilson_low=excluded.wilson_low,mean_edge_bps=excluded.mean_edge_bps,
                     p10_edge_bps=excluded.p10_edge_bps,status=excluded.status""",
                model_version,
                regime,
                action,
                direction,
                horizon,
                summary.n,
                summary.hit_rate,
                summary.wilson_low,
                summary.mean_edge_bps,
                summary.p10_edge_bps,
                summary.status,
            )

        for (name, direction, horizon), vals in features.items():
            summary = summarize_attribution(
                name,
                direction,
                horizon,
                vals["values"],
                vals["edges"],
            )
            attribution_payload.append(
                {
                    "feature_name": summary.feature_name,
                    "direction": summary.direction,
                    "horizon": summary.horizon,
                    "n": summary.n,
                    "pearson_r": summary.pearson_r,
                    "top_bottom_edge_spread_bps": summary.top_bottom_edge_spread_bps,
                    "status": summary.status,
                }
            )
            await conn.execute(
                """insert into veto.feature_attribution_summaries(
                     model_version,feature_name,direction,horizon,computed_at,n,pearson_r,
                     top_bottom_edge_spread_bps,status
                   ) values($1,$2,$3,$4,now(),$5,$6,$7,$8)
                   on conflict(model_version,feature_name,direction,horizon) do update set
                     computed_at=excluded.computed_at,n=excluded.n,pearson_r=excluded.pearson_r,
                     top_bottom_edge_spread_bps=excluded.top_bottom_edge_spread_bps,
                     status=excluded.status""",
                model_version,
                summary.feature_name,
                summary.direction,
                summary.horizon,
                summary.n,
                summary.pearson_r,
                summary.top_bottom_edge_spread_bps,
                summary.status,
            )

        validation = [
            dict(row)
            for row in await conn.fetch(
                """select action,direction,horizon,walk_forward_folds,
                          walk_forward_mean_edge_bps,walk_forward_hit_rate,decay_status
                     from veto.validation_summaries where model_version=$1""",
                model_version,
            )
        ]
        promotion = evaluate_promotion(payload, validation)
        model_status = (
            await conn.fetchval(
                "select status from veto.model_versions where version=$1",
                model_version,
            )
            or "shadow"
        )
        eligible = [group for group in payload if group["eligible_for_review"]]
        best = max(
            eligible or payload,
            key=lambda group: (
                group.get("wilson_low") or 0,
                group.get("mean_edge_bps") or -1e9,
                group.get("n") or 0,
            ),
            default=None,
        )
        best_regime = max(
            regime_payload,
            key=lambda group: (
                group.get("wilson_low") or 0,
                group.get("mean_edge_bps") or -1e9,
                group.get("n") or 0,
            ),
            default=None,
        )
        total = sum(int(group.get("n") or 0) for group in payload)
        await conn.execute(
            """insert into public.veto_model_governance_latest(
                 model_version,computed_at,model_status,review_status,total_groups,
                 eligible_groups,total_observations,best_horizon,best_direction,best_action,
                 best_hit_rate,best_wilson_low,best_mean_edge_bps,best_regime,reasons
               ) values($1,now(),$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb)
               on conflict(model_version) do update set
                 computed_at=excluded.computed_at,model_status=excluded.model_status,
                 review_status=excluded.review_status,total_groups=excluded.total_groups,
                 eligible_groups=excluded.eligible_groups,total_observations=excluded.total_observations,
                 best_horizon=excluded.best_horizon,best_direction=excluded.best_direction,
                 best_action=excluded.best_action,best_hit_rate=excluded.best_hit_rate,
                 best_wilson_low=excluded.best_wilson_low,best_mean_edge_bps=excluded.best_mean_edge_bps,
                 best_regime=excluded.best_regime,reasons=excluded.reasons""",
            model_version,
            model_status,
            promotion.status,
            len(payload),
            len(eligible),
            total,
            best.get("horizon") if best else None,
            best.get("direction") if best else None,
            best.get("action") if best else None,
            best.get("hit_rate") if best else None,
            best.get("wilson_low") if best else None,
            best.get("mean_edge_bps") if best else None,
            best_regime.get("regime") if best_regime else None,
            json.dumps(promotion.reasons),
        )
        return {
            "model_version": model_version,
            "status": "LIVE",
            "fact_count": fact_count,
            "groups": payload,
            "regimes": regime_payload,
            "attribution": attribution_payload,
            "promotion": {
                "status": promotion.status,
                "review_required": promotion.review_required,
                "reasons": promotion.reasons,
            },
        }
    finally:
        await conn.close()


async def calibration_loop(
    source: ConnectionSource,
    *,
    model_version: str = "tactical-v0.1",
    interval_seconds: int = 60,
):
    await asyncio.sleep(_startup_delay(model_version))
    effective_interval = max(interval_seconds, CALIBRATION_MIN_INTERVAL_SECONDS)
    while True:
        try:
            result = await recompute_calibration(source, model_version=model_version)
            if result.get("status") != "LIVE":
                print(
                    "calibration-runner baseline preserved: "
                    f"{model_version} · {result.get('status')} · facts={result.get('fact_count', 0)}"
                )
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"calibration-runner error: {type(exc).__name__}: {exc}")
        await asyncio.sleep(effective_interval)


async def _main():
    result = await recompute_calibration(os.environ["VETO_DB_URL"])
    print(
        {
            "status": result.get("status"),
            "facts": result.get("fact_count"),
            "groups": len(result["groups"]),
            "regimes": len(result["regimes"]),
            "attribution": len(result["attribution"]),
            "promotion": result["promotion"],
        }
    )


if __name__ == "__main__":
    asyncio.run(_main())
