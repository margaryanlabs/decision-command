from __future__ import annotations

import asyncio
import json

import asyncpg

from .admission_replay import AdmissionSnapshot, to_replay_observation
from .decision_quality import DecisionQualityInputs, score_decision_quality
from .edge_validation import validate_edge
from .factor_attribution_runner import recompute_factor_attribution
from .factor_drift_runner import recompute_factor_drift
from .factor_influence_lab_runner import recompute_factor_influence_proposals


async def recompute_decision_quality(
    pool: asyncpg.Pool,
    *,
    model_version: str = "admission-v0.2",
    scope_key: str = "GLOBAL",
) -> dict:
    async with pool.acquire() as conn:
        trace = await conn.fetchrow(
            """select count(*) filter(where net_edge_bps is not null)::int as n,
                      avg(net_edge_bps)::float as mean_net,
                      avg(case when net_edge_bps > 0 then 1.0 else 0.0 end)::float as positive_rate,
                      avg(abs(coalesce(realized_execution_cost_bps,0)-coalesce(predicted_execution_cost_bps,0)))::float as execution_error
                 from veto.decision_execution_traces
                where market_outcome_id is not null"""
        ) if await conn.fetchval("select to_regclass('veto.decision_execution_traces')") else None
        closed_loop_n = int(trace["n"] or 0) if trace else 0

        # The institutional score is sample-gated. Avoid multi-million-row replay
        # and signal scans until enough closed-loop outcomes exist to make the
        # calculation meaningful. This keeps production research fail-closed
        # without starving FIO/PAPER/background workers.
        if closed_loop_n < 100:
            inputs = DecisionQualityInputs(
                n_closed_loop=closed_loop_n,
                calibration_error=None,
                mean_coverage=None,
                mean_realized_net_edge_bps=None if not trace or trace["mean_net"] is None else float(trace["mean_net"]),
                positive_net_edge_rate=None if not trace or trace["positive_rate"] is None else float(trace["positive_rate"]),
                false_veto_rate=None,
                avoided_loss_rate=None,
                execution_prediction_error_bps=None if not trace or trace["execution_error"] is None else float(trace["execution_error"]),
                regime_positive_rate=None,
                regime_count=0,
            )
            score = score_decision_quality(inputs)
            raw_metrics = {
                "n_admission_replay": 0,
                "n_closed_loop": closed_loop_n,
                "sample_gate": "CLOSED_LOOP_LT_100",
                "confidence_calibration_error": None,
                "mean_coverage": None,
                "mean_realized_net_edge_bps": inputs.mean_realized_net_edge_bps,
                "positive_net_edge_rate": inputs.positive_net_edge_rate,
                "false_veto_rate": None,
                "veto_loss_avoidance_rate": None,
                "execution_prediction_error_bps": inputs.execution_prediction_error_bps,
                "regime_positive_rate": None,
                "regime_count": 0,
            }
            await conn.execute(
                """insert into veto.decision_quality_scorecards(
                       scope_key,model_version,computed_at,sample_status,n_closed_loop,
                       overall_score,calibration_score,coverage_score,net_edge_score,
                       veto_quality_score,execution_score,regime_robustness_score,
                       weaknesses,raw_metrics,methodology_version)
                   values($1,$2,now(),$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14)
                   on conflict(scope_key,model_version,methodology_version) do update set
                       computed_at=excluded.computed_at,sample_status=excluded.sample_status,
                       n_closed_loop=excluded.n_closed_loop,overall_score=excluded.overall_score,
                       calibration_score=excluded.calibration_score,coverage_score=excluded.coverage_score,
                       net_edge_score=excluded.net_edge_score,veto_quality_score=excluded.veto_quality_score,
                       execution_score=excluded.execution_score,regime_robustness_score=excluded.regime_robustness_score,
                       weaknesses=excluded.weaknesses,raw_metrics=excluded.raw_metrics""",
                scope_key,model_version,score.sample_status,inputs.n_closed_loop,score.overall_score,
                score.calibration_score,score.coverage_score,score.net_edge_score,score.veto_quality_score,
                score.execution_score,score.regime_robustness_score,json.dumps(score.weaknesses),
                json.dumps(raw_metrics),score.version,
            )
            return {"scope_key":scope_key,"model_version":model_version,"score":score,"raw_metrics":raw_metrics}

        replay_rows = await conn.fetch(
            """select symbol,event_ts,model_version,decision,score,confidence,
                      estimated_cost_bps,regime,forward_return_bps
                 from veto.admission_replay_snapshots
                where model_version=$1 and forward_return_bps is not null
                order by event_ts""",
            model_version,
        ) if await conn.fetchval("select to_regclass('veto.admission_replay_snapshots')") else []

        snapshots = [AdmissionSnapshot(**dict(row)) for row in replay_rows]
        observations = [to_replay_observation(row) for row in snapshots]
        edge = validate_edge(observations)

        coverage = await conn.fetchval(
            """select avg(nullif((evidence->>'coverage')::numeric,0))
                 from veto.signal_observations
                where model_version=$1 and evidence ? 'coverage'""",
            model_version,
        ) if await conn.fetchval("select to_regclass('veto.signal_observations')") else None

        regime_positive = []
        for metrics in edge.regime_breakdown.values():
            if metrics.n > 0 and metrics.mean_bps is not None:
                regime_positive.append(metrics.mean_bps > 0)
        regime_positive_rate = (
            sum(1 for value in regime_positive if value) / len(regime_positive)
            if regime_positive else None
        )

        inputs = DecisionQualityInputs(
            n_closed_loop=int(trace["n"] or 0) if trace else 0,
            calibration_error=edge.confidence_calibration_error,
            mean_coverage=None if coverage is None else float(coverage),
            mean_realized_net_edge_bps=None if not trace or trace["mean_net"] is None else float(trace["mean_net"]),
            positive_net_edge_rate=None if not trace or trace["positive_rate"] is None else float(trace["positive_rate"]),
            false_veto_rate=edge.false_veto_rate,
            avoided_loss_rate=edge.veto_loss_avoidance_rate,
            execution_prediction_error_bps=None if not trace or trace["execution_error"] is None else float(trace["execution_error"]),
            regime_positive_rate=regime_positive_rate,
            regime_count=len(regime_positive),
        )
        score = score_decision_quality(inputs)
        raw_metrics = {
            "n_admission_replay": edge.total_observations,
            "n_closed_loop": inputs.n_closed_loop,
            "confidence_calibration_error": inputs.calibration_error,
            "mean_coverage": inputs.mean_coverage,
            "mean_realized_net_edge_bps": inputs.mean_realized_net_edge_bps,
            "positive_net_edge_rate": inputs.positive_net_edge_rate,
            "false_veto_rate": inputs.false_veto_rate,
            "veto_loss_avoidance_rate": inputs.avoided_loss_rate,
            "execution_prediction_error_bps": inputs.execution_prediction_error_bps,
            "regime_positive_rate": inputs.regime_positive_rate,
            "regime_count": inputs.regime_count,
        }
        await conn.execute(
            """insert into veto.decision_quality_scorecards(
                   scope_key,model_version,computed_at,sample_status,n_closed_loop,
                   overall_score,calibration_score,coverage_score,net_edge_score,
                   veto_quality_score,execution_score,regime_robustness_score,
                   weaknesses,raw_metrics,methodology_version)
               values($1,$2,now(),$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14)
               on conflict(scope_key,model_version,methodology_version) do update set
                   computed_at=excluded.computed_at,sample_status=excluded.sample_status,
                   n_closed_loop=excluded.n_closed_loop,overall_score=excluded.overall_score,
                   calibration_score=excluded.calibration_score,coverage_score=excluded.coverage_score,
                   net_edge_score=excluded.net_edge_score,veto_quality_score=excluded.veto_quality_score,
                   execution_score=excluded.execution_score,regime_robustness_score=excluded.regime_robustness_score,
                   weaknesses=excluded.weaknesses,raw_metrics=excluded.raw_metrics""",
            scope_key,model_version,score.sample_status,inputs.n_closed_loop,score.overall_score,
            score.calibration_score,score.coverage_score,score.net_edge_score,score.veto_quality_score,
            score.execution_score,score.regime_robustness_score,json.dumps(score.weaknesses),
            json.dumps(raw_metrics),score.version,
        )
        return {"scope_key":scope_key,"model_version":model_version,"score":score,"raw_metrics":raw_metrics}


async def decision_quality_loop(
    pool: asyncpg.Pool,
    *,
    model_version: str = "admission-v0.2",
    interval_seconds: int = 900,
) -> None:
    while True:
        try:
            scorecard = await recompute_decision_quality(pool, model_version=model_version)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"decision-quality scorecard error: {type(exc).__name__}: {exc}")
            await asyncio.sleep(interval_seconds)
            continue

        if int(scorecard.get("raw_metrics", {}).get("n_closed_loop") or 0) >= 100:
            stages = (
                ("factor-attribution", lambda: recompute_factor_attribution(pool)),
                ("factor-drift", lambda: recompute_factor_drift(pool)),
                ("factor-influence", lambda: recompute_factor_influence_proposals(pool)),
            )
            for stage_name, stage in stages:
                try:
                    await stage()
                except asyncio.CancelledError:
                    raise
                except Exception as exc:
                    print(f"decision-quality {stage_name} error: {type(exc).__name__}: {exc}")
        await asyncio.sleep(interval_seconds)
