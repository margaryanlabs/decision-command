from __future__ import annotations

import asyncio
import json

import asyncpg

from .admission_edge_forecast import ADMISSION_MODEL_VERSION
from .decision_quality import DecisionQualityInputs, score_decision_quality
from .factor_attribution_runner import recompute_factor_attribution
from .factor_drift_runner import recompute_factor_drift
from .factor_influence_lab_runner import recompute_factor_influence_proposals


def _json_object(value) -> dict:
    if value is None:
        return {}
    if isinstance(value, dict):
        return value
    if isinstance(value, str):
        decoded = json.loads(value)
        return decoded if isinstance(decoded, dict) else {}
    return dict(value)


async def _canonical_decision_metrics(
    conn: asyncpg.Connection,
    *,
    model_version: str,
) -> dict:
    """Measure only canonical outcomes belonging to the requested model.

    Decision Quality must never borrow closed-loop evidence from another model.
    Regime robustness here is deliberately conservative: a regime is positive
    only when the selected-action net outcome is positive on average.
    """
    if not await conn.fetchval("select to_regclass('veto.decision_outcomes')"):
        return {
            "n": 0,
            "mean_net": None,
            "positive_rate": None,
            "regime_positive_rate": None,
            "regime_count": 0,
        }
    row = await conn.fetchrow(
        """with outcomes as materialized (
             select o.transaction_cost_adjusted_outcome_bps::float as selected_net_bps,
                    coalesce(o.market_regime_at_decision,d.regime,'UNKNOWN') as regime
               from veto.decision_outcomes o
               join veto.decision_records d on d.decision_id=o.decision_id
              where d.model_version=$1
                and d.decision_kind='MARKET_DIRECTIONAL'
                and o.outcome_kind='MARKET_DIRECTIONAL'
           ),
           regimes as materialized (
             select regime,
                    count(selected_net_bps)::int as n,
                    avg(selected_net_bps)::float as mean_net
               from outcomes
              where selected_net_bps is not null
              group by regime
           )
           select count(selected_net_bps)::int as n,
                  avg(selected_net_bps)::float as mean_net,
                  avg(case when selected_net_bps>0 then 1.0 else 0.0 end)::float as positive_rate,
                  (select count(*)::int from regimes) as regime_count,
                  (select avg(case when mean_net>0 then 1.0 else 0.0 end)::float
                     from regimes) as regime_positive_rate
             from outcomes""",
        model_version,
    )
    if row is None:
        return {
            "n": 0,
            "mean_net": None,
            "positive_rate": None,
            "regime_positive_rate": None,
            "regime_count": 0,
        }
    return {
        "n": int(row["n"] or 0),
        "mean_net": None if row["mean_net"] is None else float(row["mean_net"]),
        "positive_rate": None if row["positive_rate"] is None else float(row["positive_rate"]),
        "regime_positive_rate": (
            None if row["regime_positive_rate"] is None
            else float(row["regime_positive_rate"])
        ),
        "regime_count": int(row["regime_count"] or 0),
    }


async def _execution_quality_metrics(
    conn: asyncpg.Connection,
    *,
    model_version: str,
) -> dict:
    """Return actual execution evidence only; missing execution stays unknown.

    WAIT/VETO market outcomes are not executions. NULL predicted/realized costs
    must never be coerced to zero because that would manufacture perfect error.
    """
    if not await conn.fetchval(
        "select to_regclass('veto.decision_execution_traces')"
    ):
        return {"n_execution_closed_loop": 0, "execution_error": None}
    row = await conn.fetchrow(
        """select count(*)::int as n_execution_closed_loop,
                  avg(abs(t.realized_execution_cost_bps
                          - t.predicted_execution_cost_bps))::float as execution_error
             from veto.decision_execution_traces t
             join veto.decision_records d on d.decision_id=t.decision_id
            where d.model_version=$1
              and t.execution_outcome_id is not null
              and t.realized_execution_cost_bps is not null
              and t.predicted_execution_cost_bps is not null""",
        model_version,
    )
    return {
        "n_execution_closed_loop": int(row["n_execution_closed_loop"] or 0) if row else 0,
        "execution_error": (
            None if row is None or row["execution_error"] is None
            else float(row["execution_error"])
        ),
    }


async def _canonical_baseline_metrics(
    conn: asyncpg.Connection,
    *,
    model_version: str,
    limit: int = 10_000,
) -> dict:
    """Compare selected VETO actions with simple falsifiable market baselines.

    The comparison is deliberately descriptive. Rows are overlapping public
    market decisions, not an executable portfolio backtest, so these metrics
    never grant strategy or execution authority.
    """
    if not await conn.fetchval("select to_regclass('veto.decision_outcomes')"):
        return {}
    rows = await conn.fetch(
        """with recent as materialized (
             select o.horizon,
                    o.transaction_cost_adjusted_outcome_bps::float as selected_net_bps,
                    o.benchmark_outcome_bps::float as long_gross_bps,
                    coalesce(
                      nullif(d.expected_value->>'estimated_cost_bps','')::float,
                      0.0
                    ) as estimated_cost_bps
               from veto.decision_outcomes o
               join veto.decision_records d on d.decision_id=o.decision_id
              where d.model_version=$1
                and d.decision_kind='MARKET_DIRECTIONAL'
                and o.outcome_kind='MARKET_DIRECTIONAL'
                and o.benchmark_outcome_bps is not null
              order by o.observed_at desc,o.outcome_id desc
              limit $2
           )
           select coalesce(horizon,'ALL') as horizon,
                  count(*)::int as n,
                  count(selected_net_bps)::int as selected_n,
                  avg(selected_net_bps)::float as selected_net_bps,
                  avg(long_gross_bps-estimated_cost_bps)::float as always_long_net_bps,
                  avg(-long_gross_bps-estimated_cost_bps)::float as always_short_net_bps,
                  0.0::float as always_wait_net_bps
             from recent
            group by grouping sets ((horizon),())
            order by case when horizon is null then 0 else 1 end,horizon""",
        model_version,
        limit,
    )
    result: dict[str, object] = {}
    for row in rows:
        long_net = None if row["always_long_net_bps"] is None else float(row["always_long_net_bps"])
        short_net = None if row["always_short_net_bps"] is None else float(row["always_short_net_bps"])
        wait_net = 0.0
        candidates = {
            "ALWAYS_LONG": long_net,
            "ALWAYS_SHORT": short_net,
            "ALWAYS_WAIT": wait_net,
        }
        available = {key: value for key, value in candidates.items() if value is not None}
        best_name, best_value = max(available.items(), key=lambda item: item[1])
        selected = None if row["selected_net_bps"] is None else float(row["selected_net_bps"])
        result[str(row["horizon"])] = {
            "n": int(row["n"] or 0),
            "selected_n": int(row["selected_n"] or 0),
            "veto_selected_net_bps": selected,
            "always_long_net_bps": long_net,
            "always_short_net_bps": short_net,
            "always_wait_net_bps": wait_net,
            "best_simple_baseline": best_name,
            "best_simple_baseline_net_bps": best_value,
            "veto_minus_best_simple_bps": (
                None if selected is None else selected - best_value
            ),
        }
    return {
        "scope": f"latest_{limit}_canonical_market_outcomes",
        "semantics": (
            "Overlapping decision observations; descriptive baseline evidence, "
            "not executable portfolio PnL."
        ),
        "baselines": ("ALWAYS_LONG", "ALWAYS_SHORT", "ALWAYS_WAIT"),
        "by_horizon": result,
    }


async def _publish_public_scorecard(
    conn: asyncpg.Connection,
    *,
    scope_key: str,
    model_version: str,
    inputs: DecisionQualityInputs,
    score,
    baseline_comparison: dict,
) -> None:
    if not await conn.fetchval(
        "select to_regclass('public.veto_decision_quality_latest')"
    ):
        return
    await conn.execute(
        """insert into public.veto_decision_quality_latest(
             scope_key,model_version,computed_at,sample_status,n_closed_loop,
             overall_score,calibration_score,coverage_score,net_edge_score,
             veto_quality_score,execution_score,regime_robustness_score,
             weaknesses,baseline_comparison,methodology_version,updated_at
           ) values(
             $1,$2,now(),$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,now()
           )
           on conflict(scope_key,model_version) do update set
             computed_at=excluded.computed_at,
             sample_status=excluded.sample_status,
             n_closed_loop=excluded.n_closed_loop,
             overall_score=excluded.overall_score,
             calibration_score=excluded.calibration_score,
             coverage_score=excluded.coverage_score,
             net_edge_score=excluded.net_edge_score,
             veto_quality_score=excluded.veto_quality_score,
             execution_score=excluded.execution_score,
             regime_robustness_score=excluded.regime_robustness_score,
             weaknesses=excluded.weaknesses,
             baseline_comparison=excluded.baseline_comparison,
             methodology_version=excluded.methodology_version,
             updated_at=now()""",
        scope_key,
        model_version,
        score.sample_status,
        inputs.n_closed_loop,
        score.overall_score,
        score.calibration_score,
        score.coverage_score,
        score.net_edge_score,
        score.veto_quality_score,
        score.execution_score,
        score.regime_robustness_score,
        list(score.weaknesses),
        json.dumps(baseline_comparison),
        score.version,
    )


async def recompute_decision_quality(
    pool: asyncpg.Pool,
    *,
    model_version: str = ADMISSION_MODEL_VERSION,
    scope_key: str = "GLOBAL",
) -> dict:
    async with pool.acquire() as conn:
        canonical = await _canonical_decision_metrics(
            conn,
            model_version=model_version,
        )
        execution = await _execution_quality_metrics(
            conn,
            model_version=model_version,
        )
        closed_loop_n = int(canonical["n"] or 0)
        baseline_comparison = await _canonical_baseline_metrics(
            conn,
            model_version=model_version,
        )

        # The institutional score is sample-gated. Avoid multi-million-row replay
        # and signal scans until enough closed-loop outcomes exist to make the
        # calculation meaningful. This keeps production research fail-closed
        # without starving FIO/PAPER/background workers.
        if closed_loop_n < 100:
            inputs = DecisionQualityInputs(
                n_closed_loop=closed_loop_n,
                calibration_error=None,
                mean_coverage=None,
                mean_realized_net_edge_bps=canonical["mean_net"],
                positive_net_edge_rate=canonical["positive_rate"],
                false_veto_rate=None,
                avoided_loss_rate=None,
                execution_prediction_error_bps=execution["execution_error"],
                regime_positive_rate=canonical["regime_positive_rate"],
                regime_count=canonical["regime_count"],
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
                "n_execution_closed_loop": execution["n_execution_closed_loop"],
                "regime_positive_rate": inputs.regime_positive_rate,
                "regime_count": inputs.regime_count,
                "canonical_outcome_source": "veto.decision_outcomes/model-filtered",
                "execution_source": "veto.decision_execution_traces/actual-executions-only",
                "baseline_comparison": baseline_comparison,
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
            await _publish_public_scorecard(
                conn,
                scope_key=scope_key,
                model_version=model_version,
                inputs=inputs,
                score=score,
                baseline_comparison=baseline_comparison,
            )
            return {"scope_key":scope_key,"model_version":model_version,"score":score,"raw_metrics":raw_metrics}

        # Use the already-materialized proof artifact instead of exporting the
        # entire replay history into Python. The proof pipeline owns the expensive
        # replay scan; decision quality consumes that immutable aggregate and stays
        # cheap enough to coexist with ingestion/outcome workers.
        proof = await conn.fetchrow(
            """select end_ts,metrics,config
                 from veto.backtest_runs
                where model_version=$1
                  and status='completed'
                  and config->>'type'='proof_of_edge_v2'
                order by end_ts desc
                limit 1""",
            model_version,
        ) if await conn.fetchval("select to_regclass('veto.backtest_runs')") else None

        proof_metrics = _json_object(proof["metrics"]) if proof else {}
        proof_config = _json_object(proof["config"]) if proof else {}
        edge_metrics = _json_object(proof_metrics.get("edge"))
        regime_breakdown = _json_object(edge_metrics.get("regime_breakdown"))
        proof_regime_count = sum(
            1
            for metrics in regime_breakdown.values()
            if int(metrics.get("n") or 0) > 0
        )

        # Admission evidence coverage is stored as a percentage (0..100), while
        # the score contract expects a ratio (0..1). Keep this read bounded to
        # recent decisions so decision-quality never becomes another history scan.
        coverage = await conn.fetchval(
            """with recent as materialized (
                   select evidence
                     from veto.signal_observations
                    where model_version=$1
                      and signal_type='trade_admission'
                      and evidence ? 'coverage'
                    order by created_at desc,id desc
                    limit 5000
               )
               select avg(nullif((evidence->>'coverage')::numeric,0))/100.0
                 from recent""",
            model_version,
        ) if await conn.fetchval("select to_regclass('veto.signal_observations')") else None

        calibration_error = edge_metrics.get("confidence_calibration_error")
        false_veto_rate = edge_metrics.get("false_veto_rate")
        avoided_loss_rate = edge_metrics.get("veto_loss_avoidance_rate")
        proof_sample_size = int(proof_config.get("sample_size") or 0) if proof else 0

        inputs = DecisionQualityInputs(
            n_closed_loop=closed_loop_n,
            calibration_error=None if calibration_error is None else float(calibration_error),
            mean_coverage=None if coverage is None else float(coverage),
            mean_realized_net_edge_bps=canonical["mean_net"],
            positive_net_edge_rate=canonical["positive_rate"],
            false_veto_rate=None if false_veto_rate is None else float(false_veto_rate),
            avoided_loss_rate=None if avoided_loss_rate is None else float(avoided_loss_rate),
            execution_prediction_error_bps=execution["execution_error"],
            regime_positive_rate=canonical["regime_positive_rate"],
            regime_count=canonical["regime_count"],
        )
        score = score_decision_quality(inputs)
        raw_metrics = {
            "n_admission_replay": proof_sample_size,
            "n_closed_loop": inputs.n_closed_loop,
            "confidence_calibration_error": inputs.calibration_error,
            "mean_coverage": inputs.mean_coverage,
            "mean_realized_net_edge_bps": inputs.mean_realized_net_edge_bps,
            "positive_net_edge_rate": inputs.positive_net_edge_rate,
            "false_veto_rate": inputs.false_veto_rate,
            "veto_loss_avoidance_rate": inputs.avoided_loss_rate,
            "execution_prediction_error_bps": inputs.execution_prediction_error_bps,
            "n_execution_closed_loop": execution["n_execution_closed_loop"],
            "regime_positive_rate": inputs.regime_positive_rate,
            "regime_count": inputs.regime_count,
            "proof_regime_count": proof_regime_count,
            "canonical_outcome_source": "veto.decision_outcomes/model-filtered",
            "execution_source": "veto.decision_execution_traces/actual-executions-only",
            "proof_source": "veto.backtest_runs/proof_of_edge_v2",
            "proof_generated_at": None if proof is None else proof["end_ts"].isoformat(),
            "coverage_source": "latest_5000_trade_admission_signals",
            "baseline_comparison": baseline_comparison,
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
        await _publish_public_scorecard(
            conn,
            scope_key=scope_key,
            model_version=model_version,
            inputs=inputs,
            score=score,
            baseline_comparison=baseline_comparison,
        )
        return {"scope_key":scope_key,"model_version":model_version,"score":score,"raw_metrics":raw_metrics}


async def decision_quality_loop(
    pool: asyncpg.Pool,
    *,
    model_version: str = ADMISSION_MODEL_VERSION,
    interval_seconds: int = 3600,
    startup_delay_seconds: int = 600,
) -> None:
    if startup_delay_seconds < 0:
        raise ValueError("startup_delay_seconds must be non-negative")
    if startup_delay_seconds:
        await asyncio.sleep(startup_delay_seconds)
    while True:
        try:
            scorecard = await recompute_decision_quality(pool, model_version=model_version)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"decision-quality scorecard error: {type(exc).__name__}: {exc}")
            await asyncio.sleep(interval_seconds)
            continue

        score = scorecard.get("score")
        sample_status = getattr(score, "sample_status", "INSUFFICIENT")
        if (
            int(scorecard.get("raw_metrics", {}).get("n_closed_loop") or 0) >= 100
            and sample_status == "OBSERVED"
        ):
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
