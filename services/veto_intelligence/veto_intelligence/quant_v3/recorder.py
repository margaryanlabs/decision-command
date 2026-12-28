"""Opt-in, read-only market capture for a single ClickHouse writer per venue/asset."""

import argparse
import asyncio
import itertools
import json
import logging
import os
import signal
import time
from dataclasses import dataclass, field

import httpx
import websockets

from .exchange import INTERVAL_MS, VENUES, Event, ExchangeAdapter, Timeframe
from .feeds import clock, poll
from .history import History, connect_history, require_internal

LOG = logging.getLogger(__name__)
RESTRICTED = (":HTTP_403", ":HTTP_451", ":HTTP_429", ":HTTP_418")


async def persist(store: History, events: list[Event]):
    """Retry the same observations, including original receipt times, after transient failures."""
    if not events:
        return
    for attempt in range(3):
        require_internal()
        try:
            await store.append(events)
            return
        except httpx.HTTPStatusError as exc:
            if exc.response.status_code < 500 or attempt == 2:
                raise
        except httpx.TransportError:
            if attempt == 2:
                raise
        await asyncio.sleep(2**attempt)


def changed(events: list[Event], prior: list[Event]):
    """Compare with latest durable values, including after a restart or a correction."""

    def key(e):
        return (
            e.venue,
            e.asset,
            e.kind,
            e.timeframe,
            e.event_ms,
            e.source_id if e.kind == "liquidation" else "",
        )

    existing = {key(e): e for e in prior}
    result = []
    for event in sorted(events, key=lambda e: (e.event_ms, e.received_ms)):
        last = existing.get(key(event))
        if last:
            if event.received_ms < last.received_ms:
                continue
            if event.values == last.values and event.source_id == last.source_id:
                continue
            if event.received_ms == last.received_ms:
                raise ValueError("contradictory update with the same receipt")
        result.append(event)
        existing[key(event)] = event
    return result


@dataclass
class Recorder:
    venue: str
    asset: str
    timeframes: tuple[Timeframe, ...]
    closed: dict[str, int] = field(default_factory=dict, init=False)

    def __post_init__(self):
        if not self.timeframes or len(set(self.timeframes)) != len(self.timeframes):
            raise ValueError("provide distinct intervals")
        for tf in self.timeframes:
            ExchangeAdapter(self.venue, self.asset, tf)

    async def capture(self, store: History, client: httpx.AsyncClient, *, now=clock):
        require_internal()
        updates, errors, watermarks = [], [], {}
        for i, tf in enumerate(self.timeframes):
            frame = INTERVAL_MS[tf]
            boundary = now() // frame * frame
            due = self.closed.get(tf, 0) < boundary
            if not due and i:
                continue
            adapter = ExchangeAdapter(self.venue, self.asset, tf)
            events, issues = await poll(adapter, client, now=now, candles_only=bool(i), include_candles=due)
            errors.extend(f"{tf}:{error}" for error in issues)
            candles = [e for e in events if e.kind == "candle"]
            if due:
                times = sorted({e.event_ms for e in candles})
                if not times or times[-1] != boundary:
                    errors.append(f"{tf}:LATEST_CLOSE_MISSING")
                elif any(b - a != frame for a, b in itertools.pairwise(times)):
                    errors.append(f"{tf}:HISTORY_GAP")
                else:
                    watermarks[tf] = boundary
            if events:
                previous = await store.read(adapter, now(), bars=300 if due else 2)
                updates.extend(changed(events, previous))
            if any(error.endswith(RESTRICTED) for error in issues):
                break
        await persist(store, updates)
        # A failed or interrupted append must not advance the poll watermark.
        self.closed.update(watermarks)
        return len(updates), errors

    async def run(self, store, client, slots, interval, once, heartbeat=None):
        failures = 0
        while True:
            require_internal()
            try:
                async with slots:
                    count, errors = await self.capture(store, client)
            except (
                httpx.HTTPError,
                ValueError,
                RuntimeError,
                ArithmeticError,
                LookupError,
                TypeError,
            ) as exc:
                if once:
                    raise
                count, errors = 0, [type(exc).__name__]
            LOG.log(
                logging.WARNING if errors else logging.INFO,
                "capture venue=%s asset=%s written=%d issues=%s",
                self.venue,
                self.asset,
                count,
                errors,
            )
            if heartbeat is not None:
                await heartbeat(self, count, errors)
            if once:
                return not errors
            failures = min(6, failures + 1) if errors else 0
            delay = interval if not failures else min(300, interval * 2**failures)
            if any(e.endswith(RESTRICTED) for e in errors):
                delay = max(delay, 300)
            await asyncio.sleep(delay)


def decode_liquidations(adapter, message, receipt):
    if adapter.venue == "binance":
        if message.get("e") != "forceOrder":
            raise ValueError("unexpected liquidation message")
        return [adapter.liquidation(message, receipt)]
    if adapter.venue != "bybit":
        raise ValueError("no public liquidation subscription configured")
    if message.get("op") in ("subscribe", "ping", "pong"):
        if message.get("success") is False:
            raise ValueError("subscription rejected")
        return []
    if message.get("topic") != f"allLiquidation.{adapter.symbol}":
        raise ValueError("unexpected Bybit topic")
    return [adapter.liquidation(row, receipt) for row in message["data"]]


async def stream_liquidations(adapter: ExchangeAdapter, store: History):
    """Record observed events only. Connection uptime cannot certify full coverage."""
    if adapter.venue not in ("binance", "bybit"):
        raise ValueError("unsupported liquidation venue")
    bybit = adapter.venue == "bybit"
    url = (
        "wss://stream.bybit.com/v5/public/linear"
        if bybit
        else f"wss://fstream.binance.com/market/ws/{adapter.symbol.lower()}@forceOrder"
    )
    failures = 0
    while True:
        require_internal()
        try:
            async with websockets.connect(
                url, open_timeout=10, close_timeout=3, ping_interval=20, ping_timeout=15
            ) as socket:
                if bybit:
                    await socket.send(
                        json.dumps({"op": "subscribe", "args": [f"allLiquidation.{adapter.symbol}"]})
                    )
                next_ping = time.monotonic() + 18
                while True:
                    require_internal()
                    if bybit and time.monotonic() >= next_ping:
                        await socket.send('{"op":"ping"}')
                        next_ping = time.monotonic() + 18
                    try:
                        raw = (
                            await asyncio.wait_for(socket.recv(), max(0.01, next_ping - time.monotonic()))
                            if bybit
                            else await socket.recv()
                        )
                    except TimeoutError:
                        if bybit:
                            continue
                        raise
                    receipt = clock()
                    events = decode_liquidations(adapter, json.loads(raw), receipt)
                    if events:
                        await persist(store, events)
                    failures = 0
        except PermissionError:
            raise
        except (
            websockets.WebSocketException,
            OSError,
            httpx.HTTPError,
            ValueError,
            KeyError,
            TypeError,
            AttributeError,
            RuntimeError,
        ) as exc:
            status = getattr(getattr(exc, "response", None), "status_code", None)
            failures = min(7, failures + 1)
            delay = 300 if status in (403, 418, 429, 451) else min(120, 2**failures)
            LOG.warning(
                "liquidation coverage gap venue=%s asset=%s error=%s status=%s retry=%ds",
                adapter.venue,
                adapter.asset,
                type(exc).__name__,
                status,
                delay,
            )
            await asyncio.sleep(delay)


async def serve(recorders, *, interval: int, once: bool, liquidations: bool, heartbeat=None):
    if not 5 <= interval <= 300 or not recorders:
        raise ValueError("choose markets and a 5–300 second poll interval")
    if once and liquidations:
        raise ValueError("WebSocket capture requires continuous mode")
    async with connect_history() as store, httpx.AsyncClient(timeout=8) as client:
        slots = asyncio.Semaphore(3)
        async with asyncio.TaskGroup() as group:
            tasks = [
                group.create_task(r.run(store, client, slots, interval, once, heartbeat)) for r in recorders
            ]
            if liquidations:
                for r in recorders:
                    if r.venue in ("binance", "bybit"):
                        group.create_task(stream_liquidations(ExchangeAdapter(r.venue, r.asset), store))
        return all(task.result() for task in tasks)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--venues", nargs="+", choices=VENUES, required=True)
    p.add_argument("--assets", nargs="+", required=True)
    p.add_argument("--timeframes", nargs="+", choices=tuple(INTERVAL_MS), default=["1h"])
    p.add_argument("--interval", type=int, default=30)
    p.add_argument("--once", action="store_true")
    p.add_argument("--liquidations", action="store_true")
    args = p.parse_args()
    if len(set(args.assets)) > 20:
        p.error("limit to 20 assets per worker")
    recorders = [
        Recorder(v, a, tuple(args.timeframes))
        for v in dict.fromkeys(args.venues)
        for a in dict.fromkeys(args.assets)
    ]
    logging.basicConfig(level=logging.WARNING)
    LOG.setLevel(logging.INFO)

    async def run():
        loop = asyncio.get_running_loop()
        task = asyncio.current_task()
        if os.name == "posix":
            loop.add_signal_handler(signal.SIGTERM, task.cancel)
        return await serve(recorders, interval=args.interval, once=args.once, liquidations=args.liquidations)

    try:
        return 0 if asyncio.run(run()) else 1
    except (asyncio.CancelledError, KeyboardInterrupt):
        return 0


if __name__ == "__main__":
    raise SystemExit(main())
