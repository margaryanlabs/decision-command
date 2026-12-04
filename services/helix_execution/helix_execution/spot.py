"""HELIX Spot: immutable decisions, one dispatch claim and reconciliation on ambiguity."""
from datetime import UTC, datetime
from decimal import Decimal, ROUND_DOWN
from math import isfinite, log
import logging
import os
import re
import signal
import sys
from statistics import pstdev
from threading import Event, Thread
from time import monotonic
from urllib.parse import urlparse

import httpx
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

BAR_MS = 4 * 3_600_000
BINANCE = "https://api.binance.com"
STRATEGY = "helix-wait-spot-4h-v1"
LOGGER = logging.getLogger("helix.spot")
INPUT_ERRORS = (httpx.HTTPError, ValueError, ArithmeticError, TypeError, KeyError, IndexError)
TERMINAL_STATES = {"FILLED", "CANCELLED", "REJECTED", "PARTIALLY_FILLED_CANCELLED"}


def gates(mandate, bars, quote, server_ms, quote_started_at):
    """Evaluate a frozen rule against fully available bars and a new spread receipt."""
    if mandate["strategy_version"] != STRATEGY:
        return "STRATEGY_RELEASE_UNSUPPORTED", None
    chosen = [bar for bar in bars if int(bar[6]) < server_ms]
    if len(chosen) < 41:
        return "MARKET_HISTORY_INSUFFICIENT", None
    chosen = chosen[-41:]
    starts = [int(bar[0]) for bar in chosen]
    if (any(b-a != BAR_MS for a,b in zip(starts,starts[1:]))
            or any(int(row[6])+1-start != BAR_MS for row,start in zip(chosen,starts))
            or not 0 <= server_ms-(int(chosen[-1][6])+1) <= 120_000):
        return "MARKET_OBSERVATION_STALE_OR_GAPPED", None
    bid, ask = Decimal(quote["bidPrice"]), Decimal(quote["askPrice"])
    current_ms = int(datetime.now(UTC).timestamp()*1000)
    if not bid.is_finite() or not ask.is_finite() or not 0 < bid <= ask or not 0 <= current_ms-quote_started_at <= 5_000:
        return "QUOTE_INVALID_OR_STALE", None
    if (ask-bid)*20_000/(ask+bid) > mandate["spread_limit_bps"]:
        return "SPREAD_TOO_WIDE", None
    closes = [float(row[4]) for row in chosen]
    if any(not isfinite(close) or close <= 0 for close in closes):
        return "MARKET_PRICE_INVALID", None
    returns = [log(b/a) for a,b in zip(closes,closes[1:])]
    vol = pstdev(returns[20:])
    if vol > 1.7 * max(pstdev(returns[:20]),1e-12):
        return "VOLATILITY_GUARD", None
    if sum(returns[20:]) <= 0:
        return "TREND_NOT_CONFIRMED", None
    tick = mandate["price_tick"]
    price = (ask/tick).to_integral_value(rounding=ROUND_DOWN)*tick
    if price <= 0 or price*mandate["quantity"] > mandate["max_order_usd"]:
        return "MANDATE_NOTIONAL_EXCEEDED", None
    return "TREND_AND_RISK_CHECKS_PASSED", {"symbol":mandate["symbol"],"side":"BUY",
           "quantity":format(mandate["quantity"],"f"),"limitPrice":format(price,"f"),
           "observedAt":quote_started_at}


def connect():
    return psycopg.connect(os.environ["VETO_HELIX_EXECUTION_DATABASE_URL"],row_factory=dict_row,
                           connect_timeout=8, options="-c statement_timeout=8000")


def persist_decision(conn, mandate, bar_ms, reason, order, dispatch_enabled):
    current = conn.execute("select * from helix_execution.lock_spot_mandate(%s)",
                           (mandate["account_id"],)).fetchone()
    now = datetime.now(UTC)
    if current != mandate or current["expires_at"] <= now or current["state"] == "halted":
        return None
    in_flight = conn.execute("""
        select 1 from helix_execution.spot_decisions where account_id=%s
          and disposition in ('dispatch_claimed','reconcile') limit 1
    """,(current["account_id"],)).fetchone()
    if in_flight:
        return None
    can_send = (dispatch_enabled and current["state"]=="active" and current["owner_approved_at"] and
                current["owner_approved_at"]<=now and order is not None)
    return conn.execute("""
        insert into helix_execution.spot_decisions(account_id,available_bar_ms,strategy_version,
          release_evidence,verdict,reason,disposition,order_spec)
        values(%s,%s,%s,%s,%s,%s,%s,%s)
        on conflict(account_id,available_bar_ms) do nothing returning id,disposition
    """,(current["account_id"],bar_ms,current["strategy_version"],current["release_evidence"],
          "CANDIDATE" if order else "WAIT",reason,"dispatch_claimed" if can_send else "observed",
          Jsonb(order) if order else None)).fetchone()


def submit(client, url, token, mandate, claimed, order, connect_db=connect, stop=None):
    if claimed["disposition"]!="dispatch_claimed":
        return False
    # Recheck source freshness after committing the unique local claim.
    age = int(datetime.now(UTC).timestamp()*1000)-order["observedAt"]
    if stop is not None and stop.is_set():
        status, code = "known", "WORKER_STOPPED_BEFORE_TRANSMISSION"
    elif not 0 <= age <= 10_000:
        status, code = "known","STALE_BEFORE_TRANSMISSION"
    else:
        try:
            response = client.post(url,headers={"Authorization":"Bearer "+token},json={
                **order,"decisionId":str(claimed["id"]),"accountId":str(mandate["account_id"]),
                "strategyVersion":mandate["strategy_version"],
            })
            body = response.json()
            acknowledged = response.status_code==200 and isinstance(body,dict) and body.get("ok") is True
            # Even a successful ACK has no terminal fill authority.
            status = "reconcile"
            code = "ACKNOWLEDGED_RECONCILE" if acknowledged else "DISPATCH_REQUIRES_RECONCILIATION"
        except (ValueError, httpx.HTTPError):
            status,code = "reconcile","DISPATCH_REQUIRES_RECONCILIATION"
    with connect_db() as conn:
        conn.execute("""
            update helix_execution.spot_decisions set disposition=%s,result_code=%s
            where id=%s and disposition='dispatch_claimed'
        """,(status,code,claimed["id"]))
    return code == "ACKNOWLEDGED_RECONCILE"


def reconcile_pending(client, origin, token, connect_db=connect):
    deadline = monotonic() + 8
    resolved = 0
    for _ in range(25):
        if monotonic() >= deadline:
            break
        with connect_db() as conn:
            job = conn.execute("""
                select * from helix_execution.claim_spot_reconciliation()
            """).fetchone()
        if job is None:
            break
        body = {"accountId":str(job["account_id"]),"decisionId":str(job["id"])}
        if type(job["order_observed_at"]) is int:
            body["observedAt"] = job["order_observed_at"]
        try:
            response=client.post(origin+"/api/charts-spot-automation?reconcile=1",
                headers={"Authorization":"Bearer "+token},
                json=body)
            response.raise_for_status()
            payload=response.json()
        except (httpx.HTTPError,ValueError):
            continue
        if not isinstance(payload,dict) or payload.get("ok") is not True or payload.get("terminal") is not True:
            continue
        state=payload.get("state")
        if not isinstance(state, str) or state not in TERMINAL_STATES:
            continue
        result_code = ("RECONCILED_NEVER_RESERVED" if state == "REJECTED"
                       and payload.get("source") == "NEVER_RESERVED_LOCALLY" else "RECONCILED_"+state)
        with connect_db() as conn:
            resolved += conn.execute("""
                update helix_execution.spot_decisions set disposition='known',result_code=%s
                where id=%s and disposition in ('dispatch_claimed','reconcile')
            """,(result_code,job["id"])).rowcount
    return resolved


def tick(client, origin, token, dispatch_enabled, stop=None):
    with connect() as conn:
        symbols = conn.execute("""
            select distinct symbol from helix_execution.spot_mandates
            where state in ('shadow','active') and expires_at>clock_timestamp() order by symbol
        """).fetchall()
    for row in symbols:
        if stop is not None and stop.is_set():
            break
        symbol = row["symbol"]
        try:
            tick_symbol(client, origin, token, dispatch_enabled, symbol, stop)
        except INPUT_ERRORS:
            LOGGER.warning("helix_spot_symbol_input_unavailable symbol=%s", symbol)


def tick_symbol(client, origin, token, dispatch_enabled, symbol, stop):
    # Timestamp before the kline request so a bar fetched before its close
    # cannot become eligible when a later clock request crosses the boundary.
    clock = client.get(BINANCE+"/api/v3/time")
    clock.raise_for_status()
    server_ms = int(clock.json()["serverTime"])
    server_clock_read = monotonic()
    market = client.get(BINANCE+"/api/v3/klines",params={"symbol":symbol,"interval":"4h","limit":42})
    market.raise_for_status()
    bars = market.json()
    closed = [int(row[6])+1 for row in bars if int(row[6]) < server_ms]
    if not closed or not 0 <= server_ms-max(closed)<=120_000:
        return
    bar_end = max(closed)
    with connect() as conn:
        accounts = conn.execute("""
            select m.* from helix_execution.spot_mandates m
            where m.symbol=%s and m.state in ('shadow','active')
              and m.expires_at>clock_timestamp()
              and not exists (
                select 1 from helix_execution.spot_decisions d
                where d.account_id=m.account_id and (d.available_bar_ms=%s
                   or d.disposition in ('dispatch_claimed','reconcile'))
              )
            order by m.account_id
        """,(symbol,bar_end)).fetchall()
    quote_at = 0
    quote_body = None
    for mandate in accounts:
        if stop is not None and stop.is_set():
            break
        if server_ms + int((monotonic() - server_clock_read) * 1000) - bar_end > 120_000:
            break
        if int(datetime.now(UTC).timestamp()*1000) - quote_at > 3_000:
            quote_at = int(datetime.now(UTC).timestamp()*1000)
            quote = client.get(BINANCE+"/api/v3/ticker/bookTicker",params={"symbol":symbol})
            quote.raise_for_status()
            quote_body = quote.json()
            if not isinstance(quote_body, dict) or quote_body.get("symbol") != symbol:
                raise ValueError("quote symbol differs from request")
        effective_server_ms = server_ms + int((monotonic() - server_clock_read) * 1000)
        if effective_server_ms - bar_end > 120_000:
            break
        reason,order = gates(mandate,bars,quote_body,server_ms,quote_at)
        if reason == "QUOTE_INVALID_OR_STALE":
            raise ValueError("quote invalid or stale")
        with connect() as conn:
            claimed = persist_decision(conn,mandate,bar_end,reason,order,dispatch_enabled)
        if claimed and claimed["disposition"] == "dispatch_claimed":
            submit(client,origin+"/api/charts-spot-automation",token,mandate,claimed,order,stop=stop)


def worker_gateway(origin, token):
    parsed = urlparse(origin)
    if (parsed.scheme != "https" or not parsed.hostname or parsed.path or parsed.params
            or parsed.query or parsed.fragment or parsed.username or parsed.password
            or not re.fullmatch(r"[A-Za-z0-9_-]{48,256}", token)):
        raise RuntimeError("HTTPS host and restricted worker credential are required")
    return origin


def run_futures_poller(origin, token, stop, inspect=False):
    """Poll the authorized Futures gateway. The shadow credential only reads readiness."""
    url = origin + "/api/charts-perpetual-worker"
    failures = 0
    with httpx.Client(timeout=20, follow_redirects=False) as client:
        while not stop.is_set():
            try:
                method = "GET" if inspect else "POST"
                reply = client.request(method, url, headers={"Authorization": "Bearer " + token})
                reply.raise_for_status()
                result = reply.json()
                state = result.get("state")
                if result.get("ok") is not True or not isinstance(state, str) or not re.fullmatch(r"[A-Z_]{2,64}", state):
                    raise ValueError("invalid worker response")
                failures = 0
                LOGGER.info("helix_futures_worker_tick mode=%s state=%s",
                            "read_only" if inspect else "scheduler", state)
            except (httpx.HTTPError, ValueError, AttributeError):
                failures += 1
                if failures == 1 or failures % 10 == 0:
                    LOGGER.warning("helix_futures_worker_unavailable")
            stop.wait(min(60, 5 * (1 + failures)))


def main():
    logging.basicConfig(level=logging.INFO)
    origin = os.getenv("VETO_HELIX_SPOT_GATEWAY_ORIGIN","").rstrip("/")
    token = os.getenv("VETO_CHARTS_SPOT_AUTOMATION_WORKER_TOKEN","")
    enabled = os.getenv("VETO_HELIX_LIVE_DISPATCH_ALLOWED")=="true"
    recovery = os.getenv("VETO_HELIX_RECOVERY_ENABLED")=="true"
    if enabled and not recovery:
        raise RuntimeError("HELIX Spot dispatch requires reconciliation")
    if enabled or recovery:
        worker_gateway(origin, token)
    stop=Event()
    for sig in (signal.SIGINT,signal.SIGTERM):
        signal.signal(sig,lambda *_:stop.set())
    futures_origin = os.getenv("VETO_CHARTS_PERPETUAL_WORKER_ORIGIN", "").rstrip("/")
    futures_token = os.getenv("VETO_CHARTS_PERPETUAL_WORKER_TOKEN", "")
    if futures_origin or futures_token:
        worker_gateway(futures_origin, futures_token)
        if futures_token == token:
            raise RuntimeError("Spot and Futures worker identities must be distinct")
        Thread(target=run_futures_poller, args=(futures_origin, futures_token, stop), daemon=True).start()
    shadow_origin = os.getenv("VETO_HELIX_SHADOW_ORIGIN", "").rstrip("/")
    shadow_token = os.getenv("VETO_HELIX_SHADOW_TOKEN", "")
    if shadow_origin or shadow_token:
        worker_gateway(shadow_origin, shadow_token)
        if shadow_origin != "https://vetointelligence.com" or shadow_token in (futures_token, token):
            raise RuntimeError("Shadow mode requires the Charts host and a distinct worker identity")
        Thread(target=run_futures_poller, args=(shadow_origin, shadow_token, stop, True), daemon=True).start()
    with httpx.Client(timeout=8,follow_redirects=False) as client:
        while not stop.is_set():
            try:
                resolved = 0
                if recovery:
                    resolved = reconcile_pending(client,origin,token)
                tick(client,origin,token,enabled,stop)
                LOGGER.info("helix_spot_worker_heartbeat dispatch_enabled=%s recovery_enabled=%s reconciled=%s",
                            enabled,recovery,resolved)
                stop.wait(30)
            except (psycopg.Error,*INPUT_ERRORS):
                LOGGER.warning("helix_spot_worker_input_unavailable")
                stop.wait(60)


if __name__=="__main__":
    if sys.argv[1:] == ["--probe-egress"]:
        from helix_execution.egress import main as probe
        probe()
    else:
        main()
