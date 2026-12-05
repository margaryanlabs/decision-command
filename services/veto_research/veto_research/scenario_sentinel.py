"""Private, actor-scoped prospective watches over completed Genesis observations."""
from __future__ import annotations

import math
import os
import re
from uuid import UUID

from . import market_brief as mb
from .watch_terms import validate_active_terms

VERSION="sentinel-watch-v1"
MAX_ACTIVE=10
MAX_BATCH=200
MAX_HISTORY=40
MAX_RETAINED=200
MAX_DAILY_CREATES=30
STALE_GRACE_MS=180_000


def enabled():
    return os.getenv("VETO_AI_SENTINEL_ENABLED")=="true"


def monitoring_configured():
    """API-side admission flags, not a worker liveness assertion."""
    return (enabled() and os.getenv("VETO_CONTINUOUS_MARKET_ENABLED")=="true"
            and os.getenv("VETO_MARKET_BRIEF_SOURCE_APPROVED")=="true")


def valid_levels(direction, confirmation, invalidation, close):
    values=(confirmation,invalidation,close)
    if any(isinstance(x,bool) or not isinstance(x,(int,float)) or
           not math.isfinite(x) or not 0<x<=1e12 for x in values):
        raise ValueError("invalid price levels")
    if not ((direction=="UP" and invalidation<close<confirmation) or
            (direction=="DOWN" and confirmation<close<invalidation)):
        raise ValueError("levels must surround current close in the requested direction")


def validate_observation(brief, symbol):
    """Validate the worker's receipt envelope before any anchor or watch mutation.

    Raw source replay remains the upstream Market Brief worker's responsibility.
    """
    scope=mb.scope(symbol)
    e=brief["evidence"]
    if (brief["kind"]!="VETO_MARKET_BRIEF" or brief["version"]!=mb.VERSION
            or brief["mode"]!="RULE_BASED" or brief["decision"]!="WAIT"
            or brief["context"]!=scope or any(e.get(k)!=v for k,v in scope.items())
            or e["quality"]!="VALIDATED_CLOSED_CONTIGUOUS"
            or not isinstance(e["id"],str) or not re.fullmatch(r"[a-f0-9]{64}",e["id"])):
        raise ValueError("watch evidence scope mismatch")
    observed,requested,captured=(e[k] for k in ("observation_time_ms","request_time_ms","ingestion_time_ms"))
    if (any(type(t) is not int for t in (observed,requested,captured))
            or not 10**12<=observed<=requested<=captured<=mb.MAX_TIMESTAMP_MS
            or observed!=requested//mb.STEP*mb.STEP or captured-observed>=2*mb.STEP):
        raise ValueError("invalid watch observation chronology")
    price=brief["facts"]["close"]
    if type(price) not in (int,float) or not math.isfinite(price) or price<=0:
        raise ValueError("invalid close")
    return e,observed,price


def evaluate(watch, brief):
    """Only a new, contiguous, post-creation close can change a watch."""
    if watch["state"]!="WATCHING":
        return None
    validate_active_terms(watch,mb.STEP,mb.MAX_TIMESTAMP_MS)
    e,observed,price=validate_observation(brief,watch["symbol"])
    prior=watch["last_observed_ms"]
    if observed<=prior:
        return None
    if (observed!=prior+mb.STEP or observed<=watch["created_ms"]
            or observed>watch["expires_ms"]):
        state="DATA_GAP"
    elif (price>watch["confirmation"] if watch["direction"]=="UP" else price<watch["confirmation"]):
        state="CONFIRMED"
    elif (price<watch["invalidation"] if watch["direction"]=="UP" else price>watch["invalidation"]):
        state="INVALIDATED"
    elif observed==watch["expires_ms"]:
        state="EXPIRED"
    else:
        state="WATCHING"
    return {"state":state,"last_observed_ms":observed,
            "last_evidence_id":e["id"],"last_close":price}


def create(conn, actor, key, symbol, direction, confirmation, invalidation, hours, anchor_id):
    mb.scope(symbol)
    if type(hours) is not int or not 1<=hours<=24:
        raise ValueError("invalid watch horizon")
    # Serialize admissions per verified actor, including idempotency and quota.
    conn.execute("select pg_advisory_xact_lock(hashtextextended(%s, 8108))",(str(actor),))
    row=conn.execute("""select * from genesis.ai_sentinel_watches
        where actor=%s and request_key=%s""",(actor,key)).fetchone()
    if row:
        if (row["symbol"],row["direction"],row["confirmation"],row["invalidation"],
            row["hours"],row["anchor_evidence_id"])!=(symbol,direction,confirmation,invalidation,hours,anchor_id):
            raise ValueError("idempotency conflict")
        return row
    count=conn.execute("""select count(*) as retained,
        count(*) filter(where state='WATCHING') as active
        from genesis.ai_sentinel_watches where actor=%s""",(actor,)).fetchone()
    if count["active"]>=MAX_ACTIVE or count["retained"]>=MAX_RETAINED:
        raise OverflowError("watch limit")
    if not write_quota(conn,actor):
        raise OverflowError("daily watch creation limit")
    # Shared per-symbol transaction lock with worker publication. API can read
    # only the common (non-user) validated observation projection.
    conn.execute("select pg_advisory_xact_lock(hashtextextended(%s, 8109))",(symbol,))
    anchor=conn.execute("""select symbol,observed_ms,evidence_id,close_price,
        ceil(extract(epoch from clock_timestamp())*1000)::bigint as now_ms
        from genesis.ai_sentinel_anchors where symbol=%s
        order by observed_ms desc limit 1""",(symbol,)).fetchone()
    if not anchor or anchor["evidence_id"]!=anchor_id:
        raise ValueError("latest verified anchor required")
    observed,now=anchor["observed_ms"],anchor["now_ms"]
    if not observed<=now<observed+mb.STEP:
        raise ValueError("stale anchor")
    valid_levels(direction,confirmation,invalidation,anchor["close_price"])
    return conn.execute("""insert into genesis.ai_sentinel_watches
        (actor,request_key,symbol,direction,confirmation,invalidation,hours,
         anchor_evidence_id,anchor_ms,created_ms,expires_ms,last_observed_ms,last_evidence_id,last_close)
        values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) returning *""",
        (actor,key,symbol,direction,confirmation,invalidation,hours,anchor_id,observed,now,
         observed+hours*mb.STEP,observed,anchor_id,anchor["close_price"])).fetchone()


def write_quota(conn,actor):
    return conn.execute("""insert into genesis.ai_sentinel_limits(actor,day,used)
        values (%s,(now() at time zone 'UTC')::date,1)
        on conflict(actor,day) do update set used=genesis.ai_sentinel_limits.used+1
        where genesis.ai_sentinel_limits.used<%s returning used""",
        (actor,MAX_DAILY_CREATES)).fetchone() is not None


def presentation(row,now_ms,*,monitoring_enabled=True):
    # Disabled monitoring is not a terminal outcome.
    state=row["state"]
    if state=="WATCHING":
        if not monitoring_enabled:
            state="MONITORING_DISABLED"
        elif now_ms>row["last_observed_ms"]+mb.STEP+STALE_GRACE_MS:
            state="DATA_OVERDUE"
    return {**row,"monitoring_status":state}


def list_watches(conn, actor, symbol):
    mb.scope(symbol)
    return conn.execute("""select * from genesis.ai_sentinel_watches
        where actor=%s and symbol=%s order by (state='WATCHING') desc,created_ms desc,id desc limit %s""",
        (actor,symbol,MAX_HISTORY)).fetchall()


def cancel(conn, actor, watch_id):
    conn.execute("select pg_advisory_xact_lock(hashtextextended(%s, 8108))",(str(actor),))
    existing=conn.execute("""select * from genesis.ai_sentinel_watches
        where actor=%s and id=%s for update""",(actor,watch_id)).fetchone()
    if existing is None or existing["state"]!="WATCHING":
        return existing
    # Cancellation is a safety action. Never consume or require creation quota.
    row=conn.execute("""update genesis.ai_sentinel_watches set state='CANCELLED'
        where actor=%s and id=%s and state='WATCHING' returning *""",(actor,watch_id)).fetchone()
    if row:
        return row
    return conn.execute("""select * from genesis.ai_sentinel_watches where actor=%s and id=%s""",
                        (actor,watch_id)).fetchone()


def publish(conn, brief):
    """Same transaction as completed observation; no user messages or orders."""
    if not enabled():
        return 0
    symbol=brief["context"]["instrument"]
    e,observed,price=validate_observation(brief,symbol)
    conn.execute("select pg_advisory_xact_lock(hashtextextended(%s, 8109))",(symbol,))
    conn.execute("""insert into genesis.ai_sentinel_anchors
        (symbol,observed_ms,evidence_id,close_price) values (%s,%s,%s,%s)
        on conflict(symbol,observed_ms) do nothing""",(symbol,observed,e["id"],price))
    anchor=conn.execute("""select evidence_id,close_price from genesis.ai_sentinel_anchors
        where symbol=%s and observed_ms=%s""",(symbol,observed)).fetchone()
    if anchor is None or anchor["evidence_id"]!=e["id"] or anchor["close_price"]!=price:
        raise ValueError("conflicting published anchor")
    rows=conn.execute("""select * from genesis.ai_sentinel_watches
        where symbol=%s and state='WATCHING' and last_observed_ms<%s
        order by last_observed_ms,created_ms,id limit %s for update""",
        (symbol,observed,MAX_BATCH)).fetchall()
    count=0
    for row in rows:
        result=evaluate(row,brief)
        if result is None:
            continue
        conn.execute("""update genesis.ai_sentinel_watches
            set state=%s,last_observed_ms=%s,last_evidence_id=%s,last_close=%s
            where id=%s and state='WATCHING'""",
            (result["state"],result["last_observed_ms"],result["last_evidence_id"],
             result["last_close"],row["id"]))
        count+=1
    return count
