"""Optional, read-only market-source scientific hypothesis recorder.

Invoked INSIDE the existing Forward Paper sample transaction, after the
current new observation was inserted. Nested savepoint isolates all H017
failures from existing five virtual model account writes. No timers, new DB
pools, broker keys, order transport, or historical replay.
"""
from __future__ import annotations

import json
from datetime import datetime,timezone

from .research_h017_core import (
  PROTOCOL,ForwardVolForecast,make_h017_forecast,decide_h017_outcome,
)


async def h017_record_new_observation(conn,*,source_run_key:str,event_ts:datetime)->dict[str,int]:
    """Return counters. SQL enforces preregistration and insert-only evidence."""
    counts={"registered":0,"forecasted":0,"scored":0,"censored":0}
    protocol=await conn.fetchrow(
        """select experiment_key,preregistered_at
             from veto.research_h017_protocols
            where source_run_key=$1 and preregistered_at<$2
            order by preregistered_at limit 1""",
        source_run_key,event_ts,
    )
    if protocol is None:
        return counts
    key=protocol["experiment_key"]
    start=protocol["preregistered_at"]
    counts["registered"]=1

    # Only a previously FROZEN unscored forecast may be matched to the newly
    # committed mark. Thus no forecast gets to see its own target observation.
    previous=await conn.fetchrow(
        """select f.forecast_ts,f.reference_price,
                  f.baseline_abs_bps,f.challenger_abs_bps
             from veto.research_h017_forecasts f
        left join veto.research_h017_outcomes o
               on o.experiment_key=f.experiment_key and o.forecast_ts=f.forecast_ts
            where f.experiment_key=$1 and o.forecast_ts is null
            order by f.forecast_ts desc limit 1""",key,
    )
    if previous is not None:
        frozen=ForwardVolForecast(
            timestamp=previous["forecast_ts"],
            reference_price=float(previous["reference_price"]),
            baseline_abs_return_bps=float(previous["baseline_abs_bps"]),
            challenger_abs_return_bps=float(previous["challenger_abs_bps"]),
        )
        observed=await conn.fetchrow(
            """select market_ts,reference_price from veto.research_forward_observations
                where run_key=$1 and market_ts=$2""",source_run_key,event_ts,
        )
        if observed is None:
            raise RuntimeError("H017_MARK_NOT_PERSISTED")
        first_unseen=await conn.fetchval(
            """select min(market_ts)
                 from veto.research_forward_observations
                where run_key=$1 and market_ts>$2""",
            source_run_key,frozen.timestamp,
        )
        if first_unseen is None:
            raise RuntimeError("H017_NO_NEXT_SOURCE_MARK")
        outcome=decide_h017_outcome(
            frozen,first_unseen_source_ts=first_unseen,
            observed_ts=event_ts,
            observed_price=float(observed["reference_price"]),
        )
        await conn.execute(
          """insert into veto.research_h017_outcomes(
               experiment_key,forecast_ts,outcome_ts,status,realized_abs_bps,
               baseline_error_bps2,challenger_error_bps2,delta_bps2)
             values($1,$2,$3,$4,$5,$6,$7,$8)""",
          key,outcome.forecast_ts,outcome.realized_ts,outcome.status,
          round(outcome.realized_abs_return_bps,12) if outcome.realized_abs_return_bps is not None else None,
          round(outcome.baseline_squared_error_bps2,12) if outcome.baseline_squared_error_bps2 is not None else None,
          round(outcome.challenger_squared_error_bps2,12) if outcome.challenger_squared_error_bps2 is not None else None,
          round(outcome.delta_bps2,12) if outcome.delta_bps2 is not None else None,
        )
        counts["scored" if outcome.status=="SCORED" else "censored"]+=1

    # Only new marks accepted AFTER H017 registration warm a rule. No old
    # records from the existing longer-lived Forward Paper 014 get imported.
    recent=await conn.fetch(
        """select market_ts,reference_price from (
             select market_ts,reference_price
               from veto.research_forward_observations
              where run_key=$1 and market_ts>$2 and market_ts<=$3
              order by market_ts desc limit 33
          ) x order by market_ts""",
        source_run_key,start,event_ts,
    )
    history=[(r["market_ts"],float(r["reference_price"])) for r in recent]
    decision=make_h017_forecast(history,preregistered_at=start)
    if decision is not None:
        if decision.timestamp!=event_ts:
            raise RuntimeError("H017_FORECAST_MUST_BELONG_TO_NEW_MARK")
        await conn.execute(
            """insert into veto.research_h017_forecasts(
                experiment_key,forecast_ts,reference_price,
                baseline_abs_bps,challenger_abs_bps,protocol)
              values($1,$2,$3,$4,$5,$6)""",
            key,decision.timestamp,round(decision.reference_price,12),
            round(decision.baseline_abs_return_bps,12),
            round(decision.challenger_abs_return_bps,12),PROTOCOL,
        )
        counts["forecasted"]+=1
    return counts
