from __future__ import annotations

import asyncio
import hashlib
import json
from dataclasses import dataclass
from statistics import fmean
from typing import Any, Iterable

import asyncpg

from .edge_attribution import attribute_edge


AUTONOMY_CLOSED_LOOP_VERSION = "autonomy-closed-loop-v1"
AUTONOMY_PAPER_PERFORMANCE_VERSION = "autonomy-paper-performance-v1"
DEFAULT_MINIMUM_PAPER_SAMPLE = 40


@dataclass(frozen=True, slots=True)
class PaperEvidenceSample:
    mode: str
    strategy_id: str
    strategy_family: str | None
    market_regime: str
    observation_horizon_seconds: int
    expected_edge_bps: float
    predicted_cost_bps: float
    modeled_cost_bps: float
    signed_post_fill_return_bps: float
    paper_net_edge_bps: float


@dataclass(frozen=True, slots=True)
class PaperEvidenceSummary:
    segment_key: str
    mode: str
    strategy_id: str
    strategy_family: str | None
    market_regime: str
    observation_horizon_seconds: int
    n: int
    mean_expected_edge_bps: float
    mean_predicted_cost_bps: float
    mean_modeled_cost_bps: float
    mean_signed_post_fill_return_bps: float
    mean_paper_net_edge_bps: float
    positive_net_edge_rate: float
    sample_status: str
    evidence_class: str = "PAPER_EXECUTION_EVIDENCE"
    grants_execution_authority: bool = False


def _number(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _json_object(value: Any) -> dict[str, Any]:
    if isinstance(value, dict):
        return value
    if isinstance(value, str):
        try:
            decoded = json.loads(value)
        except (TypeError, ValueError, json.JSONDecodeError):
            return {}
        return decoded if isinstance(decoded, dict) else {}
    return {}


def _segment_key(
    *,
    mode: str,
    strategy_id: str,
    market_regime: str,
    observation_horizon_seconds: int,
) -> str:
    raw = "|".join(
        (
            mode,
            strategy_id,
            market_regime,
            str(observation_horizon_seconds),
            AUTONOMY_PAPER_PERFORMANCE_VERSION,
        )
    )
    return hashlib.sha256(raw.encode()).hexdigest()


def summarize_paper_samples(
    samples: Iterable[PaperEvidenceSample],
    *,
    minimum_sample: int = DEFAULT_MINIMUM_PAPER_SAMPLE,
) -> PaperEvidenceSummary:
    rows = list(samples)
    if not rows:
        raise ValueError("samples must not be empty")
    if minimum_sample <= 0:
        raise ValueError("minimum_sample must be positive")

    first = rows[0]
    identity = (
        first.mode,
        first.strategy_id,
        first.strategy_family,
        first.market_regime,
        first.observation_horizon_seconds,
    )
    for row in rows[1:]:
        if (
            row.mode,
            row.strategy_id,
            row.strategy_family,
            row.market_regime,
            row.observation_horizon_seconds,
        ) != identity:
            raise ValueError("all paper evidence samples must belong to one segment")

    n = len(rows)
    return PaperEvidenceSummary(
        segment_key=_segment_key(
            mode=first.mode,
            strategy_id=first.strategy_id,
            market_regime=first.market_regime,
            observation_horizon_seconds=first.observation_horizon_seconds,
        ),
        mode=first.mode,
        strategy_id=first.strategy_id,
        strategy_family=first.strategy_family,
        market_regime=first.market_regime,
        observation_horizon_seconds=first.observation_horizon_seconds,
        n=n,
        mean_expected_edge_bps=round(fmean(row.expected_edge_bps for row in rows), 6),
        mean_predicted_cost_bps=round(fmean(row.predicted_cost_bps for row in rows), 6),
        mean_modeled_cost_bps=round(fmean(row.modeled_cost_bps for row in rows), 6),
        mean_signed_post_fill_return_bps=round(
            fmean(row.signed_post_fill_return_bps for row in rows), 6
        ),
        mean_paper_net_edge_bps=round(fmean(row.paper_net_edge_bps for row in rows), 6),
        positive_net_edge_rate=round(
            sum(1 for row in rows if row.paper_net_edge_bps > 0) / n,
            6,
        ),
        sample_status=(
            "OBSERVED_PAPER_SAMPLE"
            if n >= minimum_sample
            else "INSUFFICIENT_HISTORY"
        ),
    )


async def reconcile_autonomy_execution_traces(
    pool: asyncpg.Pool,
    *,
    limit: int = 500,
) -> int:
    """Link autonomous PAPER execution to observed market evidence.

    This layer is intentionally research-only. It does not modify admission replay,
    walk-forward proof, promotion state, bot mode or live execution controls.
    """
    if limit <= 0:
        raise ValueError("limit must be positive")

    updated = 0
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """select c.autonomy_cycle_id::text autonomy_cycle_id,c.symbol,c.direction,c.mode,
                      c.selected_strategy_id,c.selected_strategy_family,c.input_snapshot,
                      i.allocation_id::text allocation_id,i.execution_plan_id::text execution_plan_id,
                      i.intent_id::text paper_intent_id,i.source_admission_event_ts,
                      i.approved_notional_usd::float approved_notional_usd,
                      f.fill_id::text paper_fill_id,
                      p.expected_edge_bps::float expected_edge_bps,
                      p.weighted_cost_bps::float predicted_cost_bps,
                      o.outcome_id::text execution_outcome_id,o.market_regime,
                      o.observation_horizon_seconds,
                      o.realized_cost_bps::float modeled_cost_bps,
                      o.signed_post_fill_return_bps::float signed_post_fill_return_bps,
                      l.detail as lifecycle_detail
               from veto.bot_autonomy_cycles c
               join veto.paper_execution_intents i
                 on i.autonomy_cycle_id=c.autonomy_cycle_id
                and i.mode='PAPER' and i.gate_decision='ACCEPT'
               join veto.paper_execution_fills f on f.intent_id=i.intent_id
               join veto.execution_plans p
                 on p.execution_plan_id=i.execution_plan_id
                and p.allocation_id=i.allocation_id
                and p.source_admission_event_ts=i.source_admission_event_ts
               join veto.execution_outcomes o
                 on o.paper_fill_id=f.fill_id
                and o.autonomy_cycle_id=c.autonomy_cycle_id
                and o.outcome_scope='PAPER_MODELED'
               join veto.paper_execution_lifecycle_events l
                 on l.intent_id=i.intent_id and l.fill_id=f.fill_id
                and l.state='OUTCOME_OBSERVED'
               where c.final_state='READY'
                 and c.mode in ('ALGORITHMIC_PAPER','EXECUTION_AGENT')
               order by o.observed_at asc
               limit $1""",
            limit,
        )

        for row in rows:
            detail = _json_object(row["lifecycle_detail"])
            lifecycle_return = _number(detail.get("signed_post_fill_return_bps"))
            stored_return = _number(row["signed_post_fill_return_bps"])
            signed_return = stored_return if stored_return is not None else lifecycle_return
            if signed_return is None:
                continue

            horizon = row["observation_horizon_seconds"]
            lifecycle_horizon = detail.get("horizon_seconds")
            if horizon is None or int(horizon) <= 0:
                continue
            if lifecycle_horizon is not None and int(lifecycle_horizon) != int(horizon):
                # Different observation horizons are not interchangeable evidence.
                continue

            expected_edge = _number(row["expected_edge_bps"])
            predicted_cost = _number(row["predicted_cost_bps"])
            modeled_cost = _number(row["modeled_cost_bps"])
            approved_notional = _number(row["approved_notional_usd"])
            if None in (expected_edge, predicted_cost, modeled_cost, approved_notional):
                continue

            if stored_return is None:
                await conn.execute(
                    """update veto.execution_outcomes
                       set signed_post_fill_return_bps=$2
                       where outcome_id=$1::uuid
                         and outcome_scope='PAPER_MODELED'
                         and signed_post_fill_return_bps is null""",
                    row["execution_outcome_id"],
                    signed_return,
                )

            attribution = attribute_edge(
                expected_edge_bps=expected_edge,
                predicted_cost_bps=predicted_cost,
                realized_cost_bps=modeled_cost,
                forward_return_bps=signed_return,
            )
            paper_net_edge = signed_return - modeled_cost

            snapshot = _json_object(row["input_snapshot"])
            admission = _json_object(snapshot.get("admission"))
            admission_score = _number(admission.get("score"))
            admission_confidence = _number(admission.get("confidence"))

            status = await conn.execute(
                """insert into veto.autonomy_execution_traces(
                     autonomy_cycle_id,allocation_id,execution_plan_id,paper_intent_id,paper_fill_id,
                     execution_outcome_id,source_admission_event_ts,symbol,direction,mode,
                     strategy_id,strategy_family,market_regime,evidence_class,
                     observation_horizon_seconds,admission_score,admission_confidence,
                     expected_edge_bps,approved_notional_usd,predicted_execution_cost_bps,
                     modeled_execution_cost_bps,signed_post_fill_return_bps,execution_surprise_bps,
                     forecast_error_bps,paper_net_edge_bps,dominant_loss_stage,sample_authority,
                     updated_at,methodology_version)
                   values($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6::uuid,$7,$8,$9,$10,
                          $11,$12,$13,'PAPER_EXECUTION_EVIDENCE',$14,$15,$16,$17,$18,$19,$20,
                          $21,$22,$23,$24,$25,'RESEARCH_ONLY',now(),$26)
                   on conflict(autonomy_cycle_id,methodology_version) do update set
                     allocation_id=excluded.allocation_id,
                     execution_plan_id=excluded.execution_plan_id,
                     paper_intent_id=excluded.paper_intent_id,
                     paper_fill_id=excluded.paper_fill_id,
                     execution_outcome_id=excluded.execution_outcome_id,
                     source_admission_event_ts=excluded.source_admission_event_ts,
                     symbol=excluded.symbol,direction=excluded.direction,mode=excluded.mode,
                     strategy_id=excluded.strategy_id,strategy_family=excluded.strategy_family,
                     market_regime=excluded.market_regime,
                     observation_horizon_seconds=excluded.observation_horizon_seconds,
                     admission_score=excluded.admission_score,
                     admission_confidence=excluded.admission_confidence,
                     expected_edge_bps=excluded.expected_edge_bps,
                     approved_notional_usd=excluded.approved_notional_usd,
                     predicted_execution_cost_bps=excluded.predicted_execution_cost_bps,
                     modeled_execution_cost_bps=excluded.modeled_execution_cost_bps,
                     signed_post_fill_return_bps=excluded.signed_post_fill_return_bps,
                     execution_surprise_bps=excluded.execution_surprise_bps,
                     forecast_error_bps=excluded.forecast_error_bps,
                     paper_net_edge_bps=excluded.paper_net_edge_bps,
                     dominant_loss_stage=excluded.dominant_loss_stage,
                     sample_authority='RESEARCH_ONLY',updated_at=now()""",
                row["autonomy_cycle_id"],
                row["allocation_id"],
                row["execution_plan_id"],
                row["paper_intent_id"],
                row["paper_fill_id"],
                row["execution_outcome_id"],
                row["source_admission_event_ts"],
                row["symbol"],
                row["direction"],
                row["mode"],
                row["selected_strategy_id"],
                row["selected_strategy_family"],
                row["market_regime"],
                int(horizon),
                admission_score,
                admission_confidence,
                expected_edge,
                approved_notional,
                predicted_cost,
                modeled_cost,
                signed_return,
                attribution.execution_surprise_bps,
                attribution.forecast_error_bps,
                round(paper_net_edge, 6),
                attribution.dominant_loss_stage,
                AUTONOMY_CLOSED_LOOP_VERSION,
            )
            updated += int(status.endswith("1"))

    return updated


async def recompute_autonomy_paper_performance(
    pool: asyncpg.Pool,
    *,
    minimum_sample: int = DEFAULT_MINIMUM_PAPER_SAMPLE,
) -> int:
    """Aggregate research-only PAPER samples without granting promotion authority."""
    if minimum_sample <= 0:
        raise ValueError("minimum_sample must be positive")

    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """select mode,strategy_id,strategy_family,market_regime,
                      observation_horizon_seconds,expected_edge_bps::float expected_edge_bps,
                      predicted_execution_cost_bps::float predicted_cost_bps,
                      modeled_execution_cost_bps::float modeled_cost_bps,
                      signed_post_fill_return_bps::float signed_return_bps,
                      paper_net_edge_bps::float paper_net_edge_bps
               from veto.autonomy_execution_traces
               where evidence_class='PAPER_EXECUTION_EVIDENCE'
                 and sample_authority='RESEARCH_ONLY'
                 and strategy_id is not null
                 and observation_horizon_seconds is not null
                 and expected_edge_bps is not null
                 and predicted_execution_cost_bps is not null
                 and modeled_execution_cost_bps is not null
                 and signed_post_fill_return_bps is not null
                 and paper_net_edge_bps is not null
               order by updated_at asc"""
        )

        buckets: dict[tuple[str, str, str | None, str, int], list[PaperEvidenceSample]] = {}
        for row in rows:
            sample = PaperEvidenceSample(
                mode=str(row["mode"]),
                strategy_id=str(row["strategy_id"]),
                strategy_family=(str(row["strategy_family"]) if row["strategy_family"] else None),
                market_regime=str(row["market_regime"]),
                observation_horizon_seconds=int(row["observation_horizon_seconds"]),
                expected_edge_bps=float(row["expected_edge_bps"]),
                predicted_cost_bps=float(row["predicted_cost_bps"]),
                modeled_cost_bps=float(row["modeled_cost_bps"]),
                signed_post_fill_return_bps=float(row["signed_return_bps"]),
                paper_net_edge_bps=float(row["paper_net_edge_bps"]),
            )
            key = (
                sample.mode,
                sample.strategy_id,
                sample.strategy_family,
                sample.market_regime,
                sample.observation_horizon_seconds,
            )
            buckets.setdefault(key, []).append(sample)

        updated = 0
        for samples in buckets.values():
            summary = summarize_paper_samples(samples, minimum_sample=minimum_sample)
            await conn.execute(
                """insert into veto.autonomy_paper_performance(
                     segment_key,mode,strategy_id,strategy_family,market_regime,
                     observation_horizon_seconds,n,mean_expected_edge_bps,
                     mean_predicted_cost_bps,mean_modeled_cost_bps,
                     mean_signed_post_fill_return_bps,mean_paper_net_edge_bps,
                     positive_net_edge_rate,sample_status,computed_at,evidence_class,
                     grants_execution_authority,methodology_version)
                   values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,now(),
                          'PAPER_EXECUTION_EVIDENCE',false,$15)
                   on conflict(segment_key) do update set
                     strategy_family=excluded.strategy_family,
                     n=excluded.n,
                     mean_expected_edge_bps=excluded.mean_expected_edge_bps,
                     mean_predicted_cost_bps=excluded.mean_predicted_cost_bps,
                     mean_modeled_cost_bps=excluded.mean_modeled_cost_bps,
                     mean_signed_post_fill_return_bps=excluded.mean_signed_post_fill_return_bps,
                     mean_paper_net_edge_bps=excluded.mean_paper_net_edge_bps,
                     positive_net_edge_rate=excluded.positive_net_edge_rate,
                     sample_status=excluded.sample_status,
                     computed_at=excluded.computed_at,
                     evidence_class='PAPER_EXECUTION_EVIDENCE',
                     grants_execution_authority=false,
                     methodology_version=excluded.methodology_version""",
                summary.segment_key,
                summary.mode,
                summary.strategy_id,
                summary.strategy_family,
                summary.market_regime,
                summary.observation_horizon_seconds,
                summary.n,
                summary.mean_expected_edge_bps,
                summary.mean_predicted_cost_bps,
                summary.mean_modeled_cost_bps,
                summary.mean_signed_post_fill_return_bps,
                summary.mean_paper_net_edge_bps,
                summary.positive_net_edge_rate,
                summary.sample_status,
                AUTONOMY_PAPER_PERFORMANCE_VERSION,
            )
            updated += 1
        return updated


async def autonomy_closed_loop_loop(
    pool: asyncpg.Pool,
    *,
    interval_seconds: int = 60,
) -> None:
    while True:
        try:
            await reconcile_autonomy_execution_traces(pool)
            await recompute_autonomy_paper_performance(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"autonomy-closed-loop error: {exc}")
        await asyncio.sleep(interval_seconds)
