from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import time
from dataclasses import dataclass
from typing import Awaitable, Callable, Mapping

import websockets

from .execution import ExecutionCredentials

EventHandler = Callable[[Mapping[str, object]], Awaitable[None]]


@dataclass(frozen=True)
class StreamConfig:
    reconnect_min_seconds: float = 1.0
    reconnect_max_seconds: float = 20.0
    heartbeat_seconds: float = 15.0


class PrivateStreamSupervisor:
    """Runs a private account stream with reconnect/backoff and fail-closed liveness semantics."""

    def __init__(self, handler: EventHandler, config: StreamConfig | None = None):
        self.handler = handler
        self.config = config or StreamConfig()
        self.last_message_monotonic = 0.0
        self.connected = False

    async def run(self, connector: Callable[[], Awaitable[None]]) -> None:
        delay = self.config.reconnect_min_seconds
        while True:
            try:
                self.connected = False
                await connector()
                delay = self.config.reconnect_min_seconds
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                self.connected = False
                await self.handler({"type": "stream_incident", "severity": "CRITICAL", "detail": str(exc)})
                await asyncio.sleep(delay)
                delay = min(delay * 2, self.config.reconnect_max_seconds)

    def mark_message(self) -> None:
        self.connected = True
        self.last_message_monotonic = time.monotonic()

    def fresh(self) -> bool:
        return self.connected and self.last_message_monotonic > 0 and (time.monotonic() - self.last_message_monotonic) <= self.config.heartbeat_seconds * 2


class BybitPrivateStream:
    def __init__(self, credentials: ExecutionCredentials, handler: EventHandler, testnet: bool = True):
        self.credentials = credentials
        self.handler = handler
        self.testnet = testnet
        self.supervisor = PrivateStreamSupervisor(handler)

    @property
    def url(self) -> str:
        return "wss://stream-testnet.bybit.com/v5/private" if self.testnet else "wss://stream.bybit.com/v5/private"

    async def run(self) -> None:
        await self.supervisor.run(self._connect)

    async def _connect(self) -> None:
        expires = int((time.time() + 10) * 1000)
        sig = hmac.new(self.credentials.api_secret.encode(), f"GET/realtime{expires}".encode(), hashlib.sha256).hexdigest()
        async with websockets.connect(self.url, ping_interval=20, ping_timeout=10, close_timeout=5) as ws:
            await ws.send(json.dumps({"op": "auth", "args": [self.credentials.api_key, expires, sig]}))
            await ws.send(json.dumps({"op": "subscribe", "args": ["order", "execution", "position", "wallet"]}))
            async for raw in ws:
                self.supervisor.mark_message()
                msg = json.loads(raw)
                topic = str(msg.get("topic", ""))
                if topic:
                    await self.handler({"type": topic, "exchange": "bybit", "payload": msg})


class OkxPrivateStream:
    def __init__(self, credentials: ExecutionCredentials, handler: EventHandler, testnet: bool = True):
        self.credentials = credentials
        self.handler = handler
        self.testnet = testnet
        self.supervisor = PrivateStreamSupervisor(handler)

    @property
    def url(self) -> str:
        return "wss://wspap.okx.com:8443/ws/v5/private" if self.testnet else "wss://ws.okx.com:8443/ws/v5/private"

    async def run(self) -> None:
        await self.supervisor.run(self._connect)

    async def _connect(self) -> None:
        from base64 import b64encode
        ts = str(int(time.time()))
        prehash = f"{ts}GET/users/self/verify"
        sign = b64encode(hmac.new(self.credentials.api_secret.encode(), prehash.encode(), hashlib.sha256).digest()).decode()
        async with websockets.connect(self.url, ping_interval=20, ping_timeout=10, close_timeout=5) as ws:
            await ws.send(json.dumps({"op":"login","args":[{"apiKey":self.credentials.api_key,"passphrase":self.credentials.passphrase or "","timestamp":ts,"sign":sign}]}))
            await ws.send(json.dumps({"op":"subscribe","args":[{"channel":"orders","instType":"SWAP"},{"channel":"positions","instType":"SWAP"},{"channel":"account"}]}))
            async for raw in ws:
                self.supervisor.mark_message()
                msg = json.loads(raw)
                arg = msg.get("arg") or {}
                channel = arg.get("channel")
                if channel:
                    await self.handler({"type": channel, "exchange": "okx", "payload": msg})


class BinancePrivateStream:
    """Binance USD-M private stream using an externally refreshed listenKey.

    The REST listenKey lifecycle is deliberately injected rather than hidden here so deployment can
    renew it through the same secret-managed execution service and mark the stream stale if renewal fails.
    """

    def __init__(self, listen_key_provider: Callable[[], Awaitable[str]], handler: EventHandler, testnet: bool = True):
        self.listen_key_provider = listen_key_provider
        self.handler = handler
        self.testnet = testnet
        self.supervisor = PrivateStreamSupervisor(handler)

    async def run(self) -> None:
        await self.supervisor.run(self._connect)

    async def _connect(self) -> None:
        key = await self.listen_key_provider()
        base = "wss://fstream.binancefuture.com/ws" if self.testnet else "wss://fstream.binance.com/ws"
        async with websockets.connect(f"{base}/{key}", ping_interval=20, ping_timeout=10, close_timeout=5) as ws:
            async for raw in ws:
                self.supervisor.mark_message()
                msg = json.loads(raw)
                event_type = str(msg.get("e", ""))
                if event_type:
                    await self.handler({"type": event_type, "exchange": "binance", "payload": msg})
