from __future__ import annotations

import asyncio
import json
from dataclasses import asdict, dataclass
from datetime import datetime, timedelta, timezone
from typing import Protocol

import asyncpg
import httpx

from .db import _transaction_pool_dsn
from .decision_object import DecisionState, Direction, TradeProposal
from .outcome_core import (
    DEFAULT_HORIZONS,
    EXECUTION_PATH_CALCULATION_VERSION,
    PricePoint,
    classify_counterfactual,
    classify_failure,
    correction_hypothesis,
    measure_directional_horizon,
    measure_horizon,
)


OUTCOME_WORKER_STARTUP_DELAY_SECONDS = 45
OUTCOME_SCHEDULE_INTERVAL_SECONDS = 3600
OUTCOME_SCHEDULE_LOOKBACK_HOURS = 72
OUTCOME_CLAIM_BATCH_SIZE = 6
# Allow up to five seconds between points in the 1s feature-snapshot series.
FEATURE_SNAPSHOT_MAXIMUM_GAP = timedelta(seconds=5)


class PricePathProvider(Protocol):
    async def path(
        self, instrument_id: str, start: datetime, end: datetime
    ) -> tuple[list[PricePoint], str]: ...


@dataclass(slots=True)
class ClickHousePricePathProvider:
    endpoint: str
    database: str
    username: str
    password: str
    client: httpx.AsyncClient | None = None

    async def connect(self) -> None:
        if self.client is None:
            self.client = httpx.AsyncClient(
                auth=(self.username, self.password), timeout=15.0
            )

    async def close(self) -> None:
        if self.client:
            await self.client.aclose()
            self.client = None

    async def path(
        self, instrument_id: str, start: datetime, end: datetime
    ) -> tuple[list[PricePoint], str]:
        await self.connect()
        assert self.client
        symbol = instrument_id.split("-", 1)[0].upper()
        query = """
          select event_ts, mid_price
          from feature_snapshots
          where symbol = {symbol:String}
            and horizon = '1s'
            and event_ts >= parseDateTime64BestEffort({start:String}, 3, 'UTC')
            and event_ts <= parseDateTime64BestEffort({end:String}, 3, 'UTC')
            and mid_price > 0
          order by event_ts
          format JSONEachRow
        """
        response = await self.client.post(
            self.endpoint,
            params={
                "database": self.database,
                "query": query,
                "param_symbol": symbol,
                "param_start": start.astimezone(timezone.utc).isoformat(),
                "param_end": end.astimezone(timezone.utc).isoformat(),
            },
        )
        response.raise_for_status()
        points: list[PricePoint] = []
        for line in response.text.splitlines():
            if not line.strip():
                continue
            row = json.loads(line)
            observed_at = datetime.fromisoformat(
                str(row["event_ts"]).replace(" ", "T").replace("Z", "+00:00")
            )
            if observed_at.tzinfo is None:
                observed_at = observed_at.replace(tzinfo=timezone.utc)
            points.append(PricePoint(observed_at, float(row["mid_price"])))
        reference = (
            f"clickhouse:feature_snapshots:{symbol}:{start.isoformat()}:{end.isoformat()}"
        )
        return points, reference


def market_measurement_direction(direction_value: str) -> Direction:
    """Use LONG only as a neutral market-move reference, never as selected action."""
    return Direction.LONG if direction_value == "NEUTRAL" else Direction(direction_value)


def horizon_duration(horizon: str) -> timedelta:
    try:
        return DEFAULT_HORIZONS[horizon]
    except KeyError as exc:
        raise ValueError(f"Unsupported outcome horizon {horizon!r}") from exc


async def schedule_missing_outcomes(
    connection: asyncpg.Connection,
    *,
    lookback_hours: int = OUTCOME_SCHEDULE_LOOKBACK_HOURS,
) -> int:
    # The live scheduler only needs a recovery window wider than the longest
    # 24h outcome horizon. Historical jobs already present in background_jobs
    # continue to drain independently; rescanning the entire immutable decision
    # archive every minute only adds database pressure.
    result = await connection.execute(
        """with horizons(label,duration) as (values
          ('5s',interval '5 seconds'),('30s',interval '30 seconds'),
          ('5m',interval '5 minutes'),('15m',interval '15 minutes'),
          ('30m',interval '30 minutes'),('1h',interval '1 hour'),
          ('4h',interval '4 hours'),('24h',interval '24 hours')
        ), due as (
          select d.decision_id,h.label,d.created_at+h.duration as available_at,
                 d.calculation_version
          from veto.decision_records d cross join horizons h
          where d.created_at >= now()-($1::int * interval '1 hour')
            and d.created_at+h.duration <= now()
            and not exists (
              select 1
                from veto.decision_outcomes o
               where o.decision_id=d.decision_id
                 and o.horizon=h.label
                 and o.calculation_version in (d.calculation_version,$2)
            )
            and not exists (
              select 1
                from veto.background_jobs j
               where j.queue='outcomes'
                 and j.idempotency_key=(
                   d.decision_id::text||':'||h.label||':'||d.calculation_version
                 )
            )
        )
        insert into veto.background_jobs(queue,job_type,idempotency_key,payload,available_at)
        select 'outcomes','MEASURE_DECISION_OUTCOME',
          decision_id::text||':'||label||':'||calculation_version,
          jsonb_build_object('decision_id',decision_id,'horizon',label),available_at
        from due
        on conflict(queue,idempotency_key) do nothing""",
        lookback_hours,
        EXECUTION_PATH_CALCULATION_VERSION,
    )
    return int(result.rsplit(" ", 1)[-1]) if result.rsplit(" ", 1)[-1].isdigit() else 0


async def _load_decision(
    connection: asyncpg.Connection, decision_id: str
) -> asyncpg.Record | None:
    return await connection.fetchrow(
        """select d.*,
          exists(select 1 from veto.human_overrides h where h.decision_id=d.decision_id) as human_override,
          (select e.slippage_bps from veto.executions e where e.decision_id=d.decision_id order by e.executed_at limit 1) as execution_slippage_bps
        from veto.decision_records d where d.decision_id=$1::uuid""",
        decision_id,
    )


async def mark_outcome_unavailable(
    connection: asyncpg.Connection,
    job: asyncpg.Record,
    *,
    reason: str,
) -> None:
    """Record a non-measurement without treating source coverage as a worker error.

    A horizon can be unavailable when the immutable source path has no terminal
    observation close enough to the decision horizon. This is distinct from a
    failed computation and remains explicitly requeueable after a raw-data
    backfill or source-methodology upgrade.
    """
    await connection.execute(
        """update veto.background_jobs
        set status='UNAVAILABLE',completed_at=now(),locked_at=null,locked_by=null,
            last_error=$2
        where id=$1""",
        job["id"],
        reason[:2_000],
    )


async def process_outcome_job(
    connection: asyncpg.Connection,
    provider: PricePathProvider,
    job: asyncpg.Record,
) -> None:
    payload = job["payload"]
    if isinstance(payload, str):
        payload = json.loads(payload)
    decision_id = str(payload["decision_id"])
    horizon = str(payload["horizon"])
    duration = horizon_duration(horizon)
    decision = await _load_decision(connection, decision_id)
    if decision is None:
        raise ValueError(f"Decision {decision_id} no longer exists")
    created_at = decision["created_at"]
    points, source_reference = await provider.path(
        decision["instrument_id"], created_at, created_at + duration + timedelta(minutes=2)
    )
    is_market_directional = decision["decision_kind"] == "MARKET_DIRECTIONAL"
    direction_value = str(decision["direction"])
    direction = market_measurement_direction(direction_value)
    neutral_selected_action = is_market_directional and direction_value == "NEUTRAL"
    if is_market_directional:
        # Short horizons must not silently borrow a two-minute terminal price.
        # This tolerance proves coverage only; no price after the horizon enters
        # the metric itself.
        maximum_delay = max(
            timedelta(seconds=2),
            min(timedelta(minutes=2), duration / 3),
        )
        measured = measure_directional_horizon(
            reference_price=float(decision["entry"]),
            direction=direction,
            points=points,
            decision_at=created_at,
            horizon=horizon,
            duration=duration,
            maximum_delay=maximum_delay,
        )
    else:
        proposal = TradeProposal(
            decision["instrument_id"],
            direction,
            float(decision["entry"]),
            float(decision["stop"]),
            float(decision["target"]),
            float(decision["position_size"]),
            None if decision["account_size"] is None else float(decision["account_size"]),
            decision["horizon"],
            decision["strategy_tag"],
        )
        measured = measure_horizon(
            proposal,
            points,
            decision_at=created_at,
            horizon=horizon,
            duration=duration,
            maximum_gap=FEATURE_SNAPSHOT_MAXIMUM_GAP,
        )
    if measured is None:
        await mark_outcome_unavailable(
            connection,
            job,
            reason=(
                "OUTCOME_UNAVAILABLE: immutable source path has insufficient "
                f"terminal coverage for {horizon}"
            ),
        )
        return
    counterfactual = classify_counterfactual(
        DecisionState(decision["decision"]), measured
    )
    data_quality = decision["data_quality"]
    if isinstance(data_quality, str):
        data_quality = json.loads(data_quality)
    execution = decision["execution_analysis"]
    if isinstance(execution, str):
        execution = json.loads(execution)
    expected_value = decision["expected_value"]
    if isinstance(expected_value, str):
        expected_value = json.loads(expected_value)
    estimated_cost_bps = (
        (expected_value or {}).get("estimated_cost_bps")
        if is_market_directional
        else None
    )
    if estimated_cost_bps is not None:
        estimated_cost_bps = float(estimated_cost_bps)
    market_regime_at_outcome = None
    if is_market_directional:
        market_regime_at_outcome = await connection.fetchval(
            """select current_primary_regime
                 from veto.regime_stability_assessments
                where instrument_id=$1 and current_observed_at <= $2
                order by current_observed_at desc
                limit 1""",
            decision["instrument_id"],
            measured.observed_at,
        )
    failure = classify_failure(
        outcome=measured,
        data_quality_status=str((data_quality or {}).get("status", "UNKNOWN")),
        regime_changed=False,
        unexpected_event=False,
        liquidity_deteriorated=False,
        execution_slippage_bps=(
            None
            if decision["execution_slippage_bps"] is None
            else float(decision["execution_slippage_bps"])
        ),
        expected_slippage_bps=(
            None
            if (execution or {}).get("slippage_bps") is None
            else float(execution["slippage_bps"])
        ),
        human_override=bool(decision["human_override"]),
        model_confidence=float(decision["confidence"]) / 100.0,
        counterfactual=counterfactual,
    )
    async with connection.transaction():
        entry_price = float(decision["entry"])
        raw_return_bps = (measured.future_price - entry_price) / entry_price * 10_000
        selected_signed_return_bps = 0.0 if neutral_selected_action else measured.signed_return_bps
        net_outcome_bps = (
            0.0 if neutral_selected_action
            else None if estimated_cost_bps is None
            else measured.signed_return_bps - estimated_cost_bps
        )
        selected_mfe_bps = None if neutral_selected_action else measured.maximum_favorable_excursion_bps
        selected_mae_bps = None if neutral_selected_action else measured.maximum_adverse_excursion_bps
        selected_r = None if neutral_selected_action else measured.risk_adjusted_r
        coverage = measured.path_coverage
        coverage_json = None if coverage is None else json.dumps({
            **asdict(coverage),
            "complete": coverage.complete,
        })
        outcome_id = await connection.fetchval(
            """insert into veto.decision_outcomes(
              decision_id,horizon,observed_at,future_price,signed_return_bps,
              maximum_favorable_excursion_bps,maximum_adverse_excursion_bps,
              stop_hit,target_hit,time_to_stop_seconds,time_to_target_seconds,
              realized_volatility_bps,risk_adjusted_r,source_price_reference,
              calculation_version,entry_reference_price,absolute_move_bps,
              transaction_cost_adjusted_outcome_bps,benchmark_outcome_bps,
              market_regime_at_decision,market_regime_at_outcome,outcome_kind,
              target_stop_applicable,path_coverage
            ) values(
              $1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,
              $16,$17,$18,$19,$20,$21,$22,$23,$24::jsonb
            )
            on conflict(decision_id,horizon,calculation_version) do nothing
            returning outcome_id""",
            decision_id,
            measured.horizon,
            measured.observed_at,
            measured.future_price,
            selected_signed_return_bps,
            selected_mfe_bps,
            selected_mae_bps,
            None if neutral_selected_action else measured.stop_hit,
            None if neutral_selected_action else measured.target_hit,
            None if neutral_selected_action else measured.time_to_stop_seconds,
            None if neutral_selected_action else measured.time_to_target_seconds,
            measured.realized_volatility_bps,
            selected_r,
            source_reference,
            measured.calculation_version,
            entry_price if is_market_directional else None,
            abs(raw_return_bps) if is_market_directional else None,
            net_outcome_bps,
            raw_return_bps if is_market_directional else None,
            decision["regime"] if is_market_directional else None,
            market_regime_at_outcome,
            "MARKET_DIRECTIONAL" if is_market_directional else "EXECUTION_PATH",
            not is_market_directional,
            coverage_json,
        )
        if outcome_id is None:
            outcome_id = await connection.fetchval(
                """select outcome_id from veto.decision_outcomes
                where decision_id=$1::uuid and horizon=$2 and calculation_version=$3""",
                decision_id,
                measured.horizon,
                measured.calculation_version,
            )
        if is_market_directional:
            if direction is Direction.LONG:
                long_return, long_mfe, long_mae = (
                    measured.signed_return_bps,
                    measured.maximum_favorable_excursion_bps,
                    measured.maximum_adverse_excursion_bps,
                )
            else:
                long_return, long_mfe, long_mae = (
                    -measured.signed_return_bps,
                    measured.maximum_adverse_excursion_bps,
                    measured.maximum_favorable_excursion_bps,
                )
            alternatives = (
                ("WAIT", 0.0, 0.0, 0.0, 0.0, 0.0, counterfactual.value),
                ("LONG", long_return, estimated_cost_bps or 0.0, long_mae,
                 long_mfe, long_mae, "HYPOTHETICAL"),
                ("SHORT", -long_return, estimated_cost_bps or 0.0, long_mfe,
                 long_mae, long_mfe, "HYPOTHETICAL"),
            )
            await connection.executemany(
                """insert into veto.counterfactual_outcomes(
                  decision_id,outcome_id,classification,methodology_version,
                  alternative_action,horizon,hypothetical_return_bps,
                  estimated_cost_bps,hypothetical_drawdown_bps,
                  hypothetical_mfe_bps,hypothetical_mae_bps
                ) values($1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11)
                on conflict(decision_id,outcome_id,methodology_version,alternative_action)
                do nothing""",
                [
                    (
                        decision_id, outcome_id, classification,
                        "market-directional-counterfactual-v1", action,
                        measured.horizon, gross_return, cost_bps, drawdown_bps,
                        mfe_bps, mae_bps,
                    )
                    for (
                        action, gross_return, cost_bps, drawdown_bps, mfe_bps,
                        mae_bps, classification,
                    ) in alternatives
                ],
            )
        else:
            await connection.execute(
                """insert into veto.counterfactual_outcomes(
                  decision_id,outcome_id,classification,methodology_version,
                  alternative_action,horizon
                ) values($1::uuid,$2::uuid,$3,$4,'SELECTED',$5)
                on conflict(decision_id,outcome_id,methodology_version,alternative_action)
                do nothing""",
                decision_id,
                outcome_id,
                counterfactual.value,
                measured.calculation_version,
                measured.horizon,
            )
        if failure.value != "NONE":
            await connection.execute(
                """insert into veto.decision_corrections(
                  decision_id,outcome_id,failure_classification,context,
                  correction_hypothesis,calculation_version
                ) values($1::uuid,$2::uuid,$3,$4::jsonb,$5,$6)
                on conflict(decision_id,outcome_id,calculation_version) do nothing""",
                decision_id,
                outcome_id,
                failure.value,
                json.dumps({
                    "automated_hypothesis": True,
                    "horizon": horizon,
                    "data_quality_status": (data_quality or {}).get("status"),
                    "human_override": bool(decision["human_override"]),
                }),
                correction_hypothesis(failure),
                measured.calculation_version,
            )
        await connection.execute(
            """update veto.background_jobs set status='SUCCEEDED',completed_at=now(),
              locked_at=null,locked_by=null,last_error=null where id=$1""",
            job["id"],
        )


async def fail_job(connection: asyncpg.Connection, job: asyncpg.Record, error: Exception) -> None:
    await connection.execute(
        """update veto.background_jobs
        set status=case when attempts>=max_attempts then 'DEAD_LETTER' else 'FAILED' end,
          available_at=now()+least(interval '30 minutes', interval '2 seconds'*power(2,least(attempts,10))),
          locked_at=null,locked_by=null,last_error=$2
        where id=$1""",
        job["id"],
        f"{type(error).__name__}: {error}"[:2_000],
    )


async def outcome_loop(
    dsn: str,
    provider: PricePathProvider,
    *,
    worker_id: str,
    interval_seconds: int = 15,
    startup_delay_seconds: int = OUTCOME_WORKER_STARTUP_DELAY_SECONDS,
) -> None:
    if startup_delay_seconds < 0:
        raise ValueError("startup_delay_seconds must be non-negative")
    if startup_delay_seconds:
        await asyncio.sleep(startup_delay_seconds)
    runtime_dsn, transaction_pooler = _transaction_pool_dsn(dsn)
    pool = await asyncpg.create_pool(
        runtime_dsn,
        min_size=0,
        max_size=1,
        command_timeout=60,
        statement_cache_size=0 if transaction_pooler else 100,
        max_inactive_connection_lifetime=30,
        server_settings={
            "application_name": "veto-outcome-core",
            "statement_timeout": "60000",
            "work_mem": "16MB",
        },
    )
    last_schedule_at = asyncio.get_running_loop().time()
    try:
        while True:
            phase = "acquire"
            try:
                async with pool.acquire() as connection:
                    now = asyncio.get_running_loop().time()
                    if now - last_schedule_at >= OUTCOME_SCHEDULE_INTERVAL_SECONDS:
                        phase = "schedule"
                        await schedule_missing_outcomes(connection)
                        last_schedule_at = now
                    phase = "claim"
                    jobs = await connection.fetch(
                        "select * from veto.claim_background_jobs('outcomes',$1,$2)",
                        worker_id,
                        OUTCOME_CLAIM_BATCH_SIZE,
                    )
                    for job in jobs:
                        payload = job["payload"]
                        if isinstance(payload, str):
                            try:
                                payload = json.loads(payload)
                            except json.JSONDecodeError:
                                payload = {}
                        phase = (
                            "process:"
                            + str((payload or {}).get("horizon", "unknown"))
                        )
                        try:
                            await process_outcome_job(connection, provider, job)
                        except asyncio.CancelledError:
                            raise
                        except Exception as exc:
                            phase = "fail-job"
                            await fail_job(connection, job, exc)
                    phase = "idle"
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                print(
                    "outcome-core error: "
                    f"phase={phase} type={type(exc).__name__} detail={exc} "
                    f"transaction_pooler={'on' if transaction_pooler else 'off'}"
                )
            await asyncio.sleep(interval_seconds)
    finally:
        await pool.close()
        close = getattr(provider, "close", None)
        if close is not None:
            await close()
