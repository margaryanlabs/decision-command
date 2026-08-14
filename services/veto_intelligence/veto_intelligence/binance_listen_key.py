from __future__ import annotations

import asyncio
import time

import httpx

from .execution import ExecutionCredentials


class BinanceListenKeyManager:
    """Owns the USD-M listenKey lifecycle and fails closed if keepalive cannot be maintained."""

    def __init__(self, credentials: ExecutionCredentials, *, keepalive_seconds: int = 30 * 60):
        self.credentials = credentials
        self.keepalive_seconds = keepalive_seconds
        self._listen_key: str | None = None
        self._last_refresh_monotonic = 0.0
        self._client = httpx.AsyncClient(timeout=httpx.Timeout(5.0))
        self._lock = asyncio.Lock()

    @property
    def base_url(self) -> str:
        return "https://demo-fapi.binance.com" if self.credentials.testnet else "https://fapi.binance.com"

    async def close(self) -> None:
        await self._client.aclose()

    async def get(self) -> str:
        async with self._lock:
            if not self._listen_key:
                await self._create()
            elif time.monotonic() - self._last_refresh_monotonic >= self.keepalive_seconds:
                await self._keepalive()
            assert self._listen_key
            return self._listen_key

    async def _create(self) -> None:
        response = await self._client.post(
            f"{self.base_url}/fapi/v1/listenKey",
            headers={"X-MBX-APIKEY": self.credentials.api_key},
        )
        response.raise_for_status()
        raw = response.json()
        key = str(raw.get("listenKey") or "").strip()
        if not key:
            raise RuntimeError("Binance listenKey response was empty.")
        self._listen_key = key
        self._last_refresh_monotonic = time.monotonic()

    async def _keepalive(self) -> None:
        assert self._listen_key
        response = await self._client.put(
            f"{self.base_url}/fapi/v1/listenKey",
            headers={"X-MBX-APIKEY": self.credentials.api_key},
            params={"listenKey": self._listen_key},
        )
        response.raise_for_status()
        self._last_refresh_monotonic = time.monotonic()

    async def renewal_loop(self, incident_handler, *, interval_seconds: int = 60) -> None:
        while True:
            try:
                await self.get()
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                await incident_handler({
                    "type": "stream_incident",
                    "exchange": "binance",
                    "severity": "CRITICAL",
                    "detail": f"listen-key lifecycle failure: {exc}",
                })
            await asyncio.sleep(interval_seconds)
