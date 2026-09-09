from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Protocol

import asyncpg
import httpx

from .decision_object import DecisionState, Direction, TradeProposal
from .outcome_core import (
    DEFAULT_HORIZONS,
    OUTCOME_CALCULATION_VERSION,
    PricePoint,
    classify_counterfactual,
    classify_failure,
    correction_hypothesis,
    measure_horizon,
)


OUTCOME_WORKER_STARTUP_DELAY_SECONDS = 45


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


def horizon_duration(horizon: str) -> timedelta:
    try:
        return DEFAULT_HORIZONS[horizon]
    except KeyError as exc:
        raise ValueError(f"Unsupported outcome horizon {horizon!r}") from exc


async def schedule_missing_outcomes(connection: asyncpg.Connection) -> int:
    result = await connection.execute(
        """with horizons(label,duration) as (values
          ('5m',interval '5 minutes'),('15m',interval '15 minutes'),
          ('1h',interval '1 hour'),('4h',interval '4 hours'),('24h',interval '24 hours')
        ), due as (
          select d.decision_id,h.label,d.created_at+h.duration as available_at
          from veto.decision_records d cross join horizons h
          left join veto.decision_outcomes o
            on o.decision_id=d.decision_id and o.horizon=h.label
              and o.calculation_version=$1
          where o.outcome_id is null and d.created_at+h.duration <= now()
        )
        insert into veto.background_jobs(queue,job_type,idempotency_key,payload,available_at)
        select 'outcomes','MEASURE_DECISION_OUTCOME',
          decision_id::text||':'||label||':'||$1,
          jsonb_build_object('decision_id',decision_id,'horizon',label),available_at
        from due
        on conflict(queue,idempotency_key) do nothing""",
        OUTCOME_CALCULATION_VERSION,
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
    proposal = TradeProposal(
        decision["instrument_id"],
        Direction(decision["direction"]),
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
    )
    if measured is None:
        raise RuntimeError("Price path is incomplete for the requested horizon")
    counterfactual = classify_counterfactual(
        DecisionState(decision["decision"]), measured
    )
    data_quality = decision["data_quality"]
    if isinstance(data_quality, str):
        data_quality = json.loads(data_quality)
    execution = decision["execution_analysis"]
    if isinstance(execution, str):
        execution = json.loads(execution)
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
        outcome_id = await connection.fetchval(
            """insert into veto.decision_outcomes(
              decision_id,horizon,observed_at,future_price,signed_return_bps,
              maximum_favorable_excursion_bps,maximum_adverse_excursion_bps,
              stop_hit,target_hit,time_to_stop_seconds,time_to_target_seconds,
              realized_volatility_bps,risk_adjusted_r,source_price_reference,
              calculation_version
            ) values($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
            on conflict(decision_id,horizon,calculation_version) do nothing
            returning outcome_id""",
            decision_id,
            measured.horizon,
            measured.observed_at,
            measured.future_price,
            measured.signed_return_bps,
            measured.maximum_favorable_excursion_bps,
            measured.maximum_adverse_excursion_bps,
            measured.stop_hit,
            measured.target_hit,
            measured.time_to_stop_seconds,
            measured.time_to_target_seconds,
            measured.realized_volatility_bps,
            measured.risk_adjusted_r,
            source_reference,
            measured.calculation_version,
        )
        if outcome_id is None:
            outcome_id = await connection.fetchval(
                """select outcome_id from veto.decision_outcomes
                where decision_id=$1::uuid and horizon=$2 and calculation_version=$3""",
                decision_id,
                measured.horizon,
                measured.calculation_version,
            )
        await connection.execute(
            """insert into veto.counterfactual_outcomes(
              decision_id,outcome_id,classification,methodology_version
            ) values($1::uuid,$2::uuid,$3,$4)
            on conflict(decision_id,outcome_id,methodology_version) do nothing""",
            decision_id,
            outcome_id,
            counterfactual.value,
            measured.calculation_version,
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
    pool = await asyncpg.create_pool(dsn, min_size=0, max_size=1, command_timeout=30)
    try:
        while True:
            try:
                async with pool.acquire() as connection:
                    await schedule_missing_outcomes(connection)
                    jobs = await connection.fetch(
                        "select * from veto.claim_background_jobs('outcomes',$1,25)",
                        worker_id,
                    )
                    for job in jobs:
                        try:
                            await process_outcome_job(connection, provider, job)
                        except asyncio.CancelledError:
                            raise
                        except Exception as exc:
                            await fail_job(connection, job, exc)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                print(f"outcome-core error: {type(exc).__name__}: {exc}")
            await asyncio.sleep(interval_seconds)
    finally:
        await pool.close()
        close = getattr(provider, "close", None)
        if close is not None:
            await close()
