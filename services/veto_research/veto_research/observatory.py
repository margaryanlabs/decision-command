"""Measured Genesis observatory. Missing telemetry is not zero."""
from __future__ import annotations
import os
import re
from datetime import datetime, UTC
from . import db, market_brief as mb, copilot

VERSION="intelligence-observatory-v1"
WINDOW_MS=24*mb.STEP


def enabled():
    return os.getenv("VETO_AI_OBSERVATORY_ENABLED")=="true"


def heartbeat(conn, revision):
    if not re.fullmatch(r"[a-f0-9]{40}",revision):
        raise ValueError("invalid worker revision")
    conn.execute("""insert into genesis.ai_worker_heartbeat(component,source_commit,heartbeat_at)
        values ('genesis_research',%s,clock_timestamp())
        on conflict(component) do update set source_commit=excluded.source_commit,
        heartbeat_at=excluded.heartbeat_at""",(revision,))


def capture_heartbeat(revision,session=db.session):
    if not enabled():
        return
    try:
        with session() as conn:
            heartbeat(conn,revision)
    except Exception:
        import logging
        logging.getLogger("genesis.observatory").warning("observatory_heartbeat_unavailable")


def _iso(value):
    return value.isoformat() if isinstance(value,datetime) else None


def worker_state(conn,now):
    row=conn.execute("""select source_commit,heartbeat_at
        from genesis.ai_worker_heartbeat where component='genesis_research'""").fetchone()
    if not row:
        return {"status":"NO_HEARTBEAT"}
    age=now-int(row["heartbeat_at"].timestamp()*1000)
    return {"status":"RECENT_HEARTBEAT" if 0<=age<=180000 else "STALE_HEARTBEAT" if age>=0 else "CLOCK_CONFLICT",
            "heartbeat_at":_iso(row["heartbeat_at"]),"age_ms":age,"source_commit":row["source_commit"],
            "scope":"LATEST_RECORDED_WORKER_HEARTBEAT_NOT_UPTIME"}


def observations(conn,now):
    rows=conn.execute("""select symbol,
        count(*) filter(where state='complete') as completed,
        count(*) filter(where state='failed') as failed,
        count(*) filter(where state='reserved') as reserved,
        avg(elapsed_ms) filter(where state='complete') as avg_ms,
        percentile_cont(0.95) within group(order by elapsed_ms) filter(where state='complete') as p95_ms,
        max(observed_ms) filter(where state='complete') as latest_ms
        from genesis.market_observations where observed_ms>%s and observed_ms<=%s
        group by symbol order by symbol""",(now-WINDOW_MS,now)).fetchall()
    # Counts refer to slots recorded, not all provider attempts or all market activity.
    by_symbol={r["symbol"]:r for r in rows}
    items=[]
    for symbol in mb.SYMBOLS:
        r=by_symbol.get(symbol)
        items.append({"symbol":symbol,"completed":r["completed"] if r else 0,
            "failed":r["failed"] if r else 0,"reserved":r["reserved"] if r else 0,
            "mean_elapsed_ms":float(r["avg_ms"]) if r and r["avg_ms"] is not None else None,
            "p95_elapsed_ms":float(r["p95_ms"]) if r and r["p95_ms"] is not None else None,
            "latest_observed_ms":r["latest_ms"] if r else None})
    return {"status":"OBSERVED","window_ms":WINDOW_MS,"scope":"COMMON_RECORDED_SLOTS_ONLY",
            "symbols":items}


def research(conn,now):
    rows=conn.execute("""select kind,status,count(*) as n from genesis.research_jobs
        where created_at<=to_timestamp(%s/1000.0) group by kind,status""",(now,)).fetchall()
    models=conn.execute("""select count(*) as n from genesis.models
        where created_at<=to_timestamp(%s/1000.0)""",(now,)).fetchone()["n"]
    datasets=conn.execute("""select count(*) as n from genesis.datasets
        where created_at<=to_timestamp(%s/1000.0)""",(now,)).fetchone()["n"]
    return {"status":"OBSERVED","scope":"ACTOR_VISIBLE_RESEARCH_ALL_TIME_COMMON_DATASETS",
            "jobs":[{"kind":r["kind"],"state":r["status"],"count":r["n"]} for r in rows],
            "registered_candidates":models,"registered_datasets":datasets,
            "completed_challenger_jobs":sum(r["n"] for r in rows if r["kind"]=="outcome_challenger" and r["status"]=="complete"),
            "active_training_verified":None}


def usage(conn,now):
    row=conn.execute("""select coalesce(sum(requests),0) as requests,
        coalesce(sum(planner_attempts),0) as planner_attempts
        from genesis.ai_agent_usage where actor::text=current_setting('genesis.actor',true)
        and day=(to_timestamp(%s/1000.0) at time zone 'UTC')::date""",(now,)).fetchone()
    return {"status":"OBSERVED","scope":"ACTOR_CONTEXTUAL_AGENT_RECORDED_RESPONSES_UTC_DAY",
            "responses":row["requests"],"planner_attempts":row["planner_attempts"],
            "provider_tokens":None,"provider_cost_usd":None}


def record_agent(conn,actor,result):
    attempts=result["llm_calls_attempted"]
    if type(attempts) is not int or attempts not in (0,1):
        raise ValueError("invalid planner telemetry")
    conn.execute("""insert into genesis.ai_agent_usage(actor,day,requests,planner_attempts)
        values (%s,(now() at time zone 'UTC')::date,1,%s)
        on conflict(actor,day) do update set requests=genesis.ai_agent_usage.requests+1,
        planner_attempts=genesis.ai_agent_usage.planner_attempts+excluded.planner_attempts""",(actor,attempts))


def capture_agent(actor,result,session=db.session):
    if enabled():
        try:
            with session(actor) as conn:
                record_agent(conn,actor,result)
        except Exception:
            import logging
            logging.getLogger("genesis.observatory").warning("observatory_agent_usage_unavailable")
    return result


def snapshot(actor,*,now=None,session=db.session):
    now=mb.now_ms() if now is None else now
    sections={}
    # One unavailable optional migration must not poison other sections.
    for name,read in (("worker",worker_state),("observations",observations),
                      ("research",research),("usage",usage)):
        try:
            with session(actor) as conn:
                sections[name]=read(conn,now)
        except Exception:
            sections[name]={"status":"UNAVAILABLE"}
    return {"version":VERSION,"as_of_ms":now,"sections":sections,
            "configuration":{"external_provider_configured":bool(copilot.active_provider()),
                "observer_enabled_on_api":os.getenv("VETO_CONTINUOUS_MARKET_ENABLED")=="true"},
            "infrastructure":{"cpu":None,"memory_bytes":None,"billing_usd":None,"status":"NOT_COLLECTED_BY_API"},
            "benchmark":{"status":"NOT_ESTABLISHED"},"grants_execution_authority":False,
            "limitations":["heartbeat is not proof of market analysis or training",
             "recorded responses omit requests interrupted before telemetry write",
             "challenger jobs are not foundation model training",
             "no verified live model performance or full provider billing"]}
