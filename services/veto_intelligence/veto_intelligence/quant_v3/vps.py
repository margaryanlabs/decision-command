"""Dedicated internal VPS workers. No account API, trading client or HTTP listener."""

import argparse
import asyncio
import hashlib
import json
import logging
import os
import re
from pathlib import Path

import httpx

from .exchange import HOUR, VENUES, ExchangeAdapter
from .feeds import clock, poll
from .history import connect_history, require_internal
from .macro import DataProviderRegistry
from .recorder import Recorder, serve
from .sleeves.shadow import DEADLINE, FINISH, StudyUnavailable, advance, collect

ROLES = ("collector", "macro", "panel", "shadow")
MARKETS = ("BTC", "ETH")
TABLES = ("raw_observations", "normalized_observations", "quant_macro", "quant_shadow")


def emit(**fields):
    print(json.dumps(fields | {"execution_authorized": False}, allow_nan=False), flush=True)


async def bootstrap():
    """Reapply additive DDL to an existing volume without resetting a password or dropping data."""
    password = os.environ["VETO_CLICKHOUSE_PASSWORD"]
    if not re.fullmatch("[0-9a-f]{48}", password):
        raise ValueError("invalid writer secret")
    folder = Path(__file__).resolve().parents[2] / "clickhouse"
    statements = []
    for file in ("schema.sql", "quant_sleeve_hours.sql", "quant_vps.sql"):
        statements.extend(sql for sql in (folder / file).read_text().split(";") if sql.strip())
    hashed = hashlib.sha256(password.encode()).hexdigest()
    statements.append(f"CREATE USER IF NOT EXISTS veto_writer IDENTIFIED WITH sha256_hash BY '{hashed}'")
    statements.extend(f"GRANT SELECT, INSERT ON veto.{table} TO veto_writer" for table in TABLES)
    auth = ("veto_admin", os.environ["CH_ADMIN_PASSWORD"])
    async with httpx.AsyncClient(auth=auth, timeout=30) as client:
        for sql in statements:
            r = await client.post(os.environ["VETO_CLICKHOUSE_URL"], params={"database": "veto"}, content=sql)
            r.raise_for_status()


async def check_database(history):
    sink = history.sink
    for table in TABLES:
        res = await sink.client.post(
            sink.endpoint, params={"database": sink.database, "query": f"SELECT 1 FROM {table} LIMIT 0"}
        )
        res.raise_for_status()
    return True


async def probe(venue, *, transport=None, now=clock):
    """Use the recorder's actual BTC request, including the read-only Hyperliquid POST."""
    status = []

    async def record(response):
        status.append(response.status_code)

    try:
        async with httpx.AsyncClient(
            timeout=10, transport=transport, event_hooks={"response": [record]}
        ) as c:
            boundary = now() // HOUR * HOUR
            candles, errors = await poll(ExchangeAdapter(venue, "BTC", "1h"), c, now=now, candles_only=True)
        good = status == [200] and not errors and any(e.event_ms == boundary for e in candles)
        return {
            "venue": venue,
            "http": status[0] if status else None,
            "ok": good,
            "issues": errors or ([] if good else ["LATEST_CLOSE_MISSING"]),
        }
    except (OSError, TimeoutError, httpx.HTTPError):
        return {"venue": venue, "http": None, "ok": False, "issues": ["TRANSPORT"]}


async def preflight(cache):
    probes = await asyncio.gather(*(probe(v) for v in VENUES))
    ok = all(p["ok"] for p in probes)
    for p in probes:
        emit(**p)
    try:
        async with connect_history() as history:
            await check_database(history)
        emit(clickhouse="OK")
    except (httpx.HTTPError, RuntimeError):
        emit(clickhouse="UNAVAILABLE")
        ok = False
    redis_ok = await cache.ping()
    emit(redis="OK" if redis_ok else "UNAVAILABLE")
    return ok and redis_ok


def keys(role):
    if role == "collector":
        return [f"collector:{v}:{a}" for v in VENUES for a in MARKETS]
    return [role]


async def heartbeat(cache, key, details, ttl):
    from redis.exceptions import RedisError

    body = dict(details, observed_ms=clock(), execution_authorized=False)
    try:
        await cache.set("veto:" + key, json.dumps(body, allow_nan=False), ex=ttl)
    except (RedisError, OSError):
        # Cache loss makes health unknown. It must not stop durable collection.
        emit(worker=key, error="REDIS_UNAVAILABLE")


async def health(cache, roles):
    async with connect_history() as history:
        await check_database(history)
    ok = True
    for role in roles:
        for key in keys(role):
            raw = await cache.get("veto:" + key)
            info = json.loads(raw) if raw else {"status": "NO_HEARTBEAT"}
            allowed = ("PREVIEW", "SHADOW_RUNNING", "COMPLETE") if role == "shadow" else ("OK",)
            valid = info.get("execution_authorized") is False and info.get("status") in allowed
            if role == "macro" and valid:
                valid = all(reason == "MISSING_KEY" for reason in info["issues"].values())
            if role in ("panel", "shadow") and valid:
                latest = clock() // HOUR * HOUR
                if role == "shadow":
                    latest = min(latest, FINISH)
                valid = info["end_ms"] == latest or (
                    info["end_ms"] == latest - HOUR and clock() - latest < DEADLINE
                )
            ok = ok and valid
            emit(worker=key, healthy=valid, **info)
    return ok


async def markets(cache):
    async def beat(recorder, count, errors):
        await heartbeat(
            cache,
            f"collector:{recorder.venue}:{recorder.asset}",
            {"status": "UNAVAILABLE" if errors else "OK", "errors": errors, "written": count},
            150,
        )

    recorders = [Recorder(v, a, ("5m", "1h", "4h")) for v in VENUES for a in MARKETS]
    await serve(recorders, interval=30, once=False, liquidations=True, heartbeat=beat)


async def macro_once(history, registry, transport):
    require_internal()
    await registry.refresh(transport)
    rows = registry.snapshot(clock())
    if any(r["received_ms"] is None for r in rows):
        raise ValueError("missing macro receipt")
    await history.sink._insert("quant_macro", rows)
    return {
        "status": "OK",
        "providers": {r["provider"]: r["status"] for r in rows},
        "issues": {r["provider"]: r["reason"] for r in rows if "reason" in r},
    }


async def worker(role, cache):
    """One process per role. Retry bounded by the next close, with no receipt substitution."""
    registry = DataProviderRegistry()
    async with (
        connect_history() as history,
        httpx.AsyncClient(timeout=15) as public,
        httpx.AsyncHTTPTransport() as transport,
    ):
        last = None
        while True:
            require_internal()
            now = clock()
            end = now // HOUR * HOUR
            delay = 60
            try:
                if role == "macro":
                    last = await macro_once(history, registry, transport)
                    delay = 900
                else:
                    target = min(end, FINISH) if role == "shadow" else end
                    if last is None or last["end_ms"] != target:
                        if now < end + 75_000:
                            await asyncio.sleep((end + 75_000 - now) / 1000)
                            continue
                        last = (
                            await collect(history, public, end) if role == "panel" else await advance(history)
                        )
                        if role == "panel":
                            last["status"] = "OK"
                    else:
                        await check_database(history)
                await heartbeat(cache, role, last, 1100 if role == "macro" else 200)
                if role == "macro" or now % HOUR < DEADLINE:
                    emit(worker=role, **last)
            except (
                OSError,
                httpx.HTTPError,
                RuntimeError,
                ValueError,
                TypeError,
                LookupError,
                ArithmeticError,
            ) as exc:
                status = getattr(getattr(exc, "response", None), "status_code", None)
                delay = 300 if status in (403, 418, 429, 451) else (45 if role == "panel" else 15)
                if role == "macro":
                    delay = 900
                if role == "shadow" and now >= end + DEADLINE:
                    delay = 120
                problem = {"status": "UNAVAILABLE", "error": type(exc).__name__, "http": status}
                if isinstance(exc, StudyUnavailable):
                    problem["reason"] = str(exc)
                await heartbeat(cache, role, problem, 1100 if role == "macro" else 200)
                emit(worker=role, **problem)
            await asyncio.sleep(delay)


async def run(action, role):
    require_internal()
    if os.getenv("EXECUTION_AUTHORIZED") != "false":
        raise PermissionError("research only")
    if action == "bootstrap":
        await bootstrap()
        return True
    from redis.asyncio import Redis

    async with Redis(
        host="redis", password=os.environ["REDIS_PASSWORD"], socket_connect_timeout=3, socket_timeout=3
    ) as cache:
        if action == "preflight":
            return await preflight(cache)
        if action == "check":
            return await health(cache, [role] if role else ROLES)
        if action == "collector":
            await markets(cache)
        else:
            await worker(action, cache)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=(*ROLES, "bootstrap", "check", "preflight"))
    parser.add_argument("role", nargs="?", choices=ROLES)
    args = parser.parse_args()
    logging.basicConfig(level=logging.WARNING)
    try:
        return 0 if asyncio.run(run(args.action, args.role)) else 1
    except KeyboardInterrupt:
        return 0
    except Exception as exc:  # noqa: BLE001 - redact third-party exception details at the CLI boundary
        # Never print query parameters, response bodies or provider credentials.
        emit(worker=args.action, status="UNAVAILABLE", error=type(exc).__name__)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
