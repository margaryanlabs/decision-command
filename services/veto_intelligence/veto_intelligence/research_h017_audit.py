"""Operator-only READ-ONLY H017 independent scientific ledger audit.

Example (on an authorized research worker with VETO_DB_URL configured):
  python -m veto_intelligence.research_h017_audit \
    --experiment H017_BTC_20261010_V1

Never registers an experiment, publishes it, changes trading permissions,
writes rows, or prints a database URL. Exit nonzero for consistency failures.
"""
from __future__ import annotations

import argparse
import asyncio
from dataclasses import asdict
import json
import os
import re

from .research_h017_audit_core import audit_h017
from .db import _transaction_pool_dsn


async def audit_readonly(*,experiment:str,max_observations:int=20000):
    import asyncpg
    if not re.fullmatch(r"[A-Z0-9][A-Z0-9_-]{11,99}",experiment):
        raise ValueError("INVALID_H017_EXPERIMENT_ID")
    dsn=os.environ.get("VETO_DB_URL")
    if not dsn:
        raise RuntimeError("VETO_DB_URL_NOT_CONFIGURED")
    uri,pooler=_transaction_pool_dsn(dsn)
    conn=await asyncpg.connect(uri,statement_cache_size=0 if pooler else 100,
                               command_timeout=30)
    try:
        async with conn.transaction(readonly=True):
            protocol=await conn.fetchrow(
                """select source_run_key,preregistered_at
                     from veto.research_h017_protocols
                    where experiment_key=$1""",experiment)
            if protocol is None:
                return {"status":"NOT_REGISTERED","experiment":experiment,
                        "research_authority":"NOT_VALIDATED"}
            start=protocol["preregistered_at"]
            source=protocol["source_run_key"]
            count=await conn.fetchval(
                """select count(*) from veto.research_forward_observations
                   where run_key=$1 and market_ts>$2""",source,start)
            if count>max_observations:
                return {"status":"SOURCE_SAMPLE_LIMIT_EXCEEDED",
                        "observations":count,"limit":max_observations,
                        "reason":"Do not silently audit truncated evidence."}
            obs=await conn.fetch(
                """select market_ts,reference_price
                     from veto.research_forward_observations
                    where run_key=$1 and market_ts>$2
                    order by market_ts asc""",source,start)
            forecasts=await conn.fetch(
                """select forecast_ts,reference_price,baseline_abs_bps,
                          challenger_abs_bps,protocol
                     from veto.research_h017_forecasts
                    where experiment_key=$1 order by forecast_ts""",experiment)
            outcomes=await conn.fetch(
                """select forecast_ts,outcome_ts,status,realized_abs_bps,
                          baseline_error_bps2,challenger_error_bps2,delta_bps2
                     from veto.research_h017_outcomes
                    where experiment_key=$1 order by forecast_ts""",experiment)
            result=audit_h017(preregistered_at=start,
                    observations=[dict(x) for x in obs],
                    forecasts=[dict(x) for x in forecasts],
                    outcomes=[dict(x) for x in outcomes])
            return {"experiment":experiment,**asdict(result)}
    finally:
        await conn.close()


async def main():
    p=argparse.ArgumentParser()
    p.add_argument("--experiment",required=True)
    p.add_argument("--max-observations",type=int,default=20000)
    args=p.parse_args()
    report=await audit_readonly(experiment=args.experiment,
                                max_observations=args.max_observations)
    print(json.dumps(report,indent=2,ensure_ascii=False))
    if report["status"] in ("DISCREPANCIES","SOURCE_SAMPLE_LIMIT_EXCEEDED"):
        raise SystemExit(2)


if __name__=="__main__":
    asyncio.run(main())
