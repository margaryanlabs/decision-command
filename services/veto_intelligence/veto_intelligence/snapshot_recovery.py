from __future__ import annotations

from datetime import datetime, timezone

import httpx

from .canonical import ContractType, MarketType
from .stream_adapters import RawProviderEvent


class PublicSnapshotRecovery:
    """Provider-specific public book snapshots used after connect or a gap.

    A snapshot is persisted as its own raw observation. It establishes a new
    sequence checkpoint; it does not pretend that missing incremental messages
    were recovered.
    """

    def __init__(self, client: httpx.AsyncClient | None = None) -> None:
        self.client = client or httpx.AsyncClient(timeout=12.0)
        self._owns_client = client is None

    async def close(self) -> None:
        if self._owns_client:
            await self.client.aclose()

    async def fetch(
        self,
        provider: str,
        asset: str,
        *,
        received_at: datetime | None = None,
    ) -> RawProviderEvent:
        now = received_at or datetime.now(timezone.utc)
        asset = asset.upper()
        if provider == "binance":
            return await self._binance(asset, now)
        if provider == "okx":
            return await self._okx(asset, now)
        if provider == "coinbase":
            return await self._coinbase(asset, now)
        if provider == "deribit":
            return await self._deribit(asset, now)
        if provider == "hyperliquid":
            return await self._hyperliquid(asset, now)
        raise ValueError(f"Snapshot recovery is not implemented for {provider!r}")

    async def _binance(self, asset: str, now: datetime) -> RawProviderEvent:
        symbol = f"{asset}USDT"
        response = await self.client.get(
            "https://fapi.binance.com/fapi/v1/depth",
            params={"symbol": symbol, "limit": 1000},
        )
        response.raise_for_status()
        row = response.json()
        sequence = row.get("lastUpdateId")
        return RawProviderEvent(
            "binance",
            "binance",
            symbol,
            MarketType.PERPETUAL,
            ContractType.LINEAR,
            "order_book_snapshot",
            now,
            {
                "bids": row.get("bids", []),
                "asks": row.get("asks", []),
                "last_update_id": sequence,
            },
            sequence,
            row,
        )

    async def _okx(self, asset: str, now: datetime) -> RawProviderEvent:
        symbol = f"{asset}-USDT-SWAP"
        response = await self.client.get(
            "https://www.okx.com/api/v5/market/books",
            params={"instId": symbol, "sz": 400},
        )
        response.raise_for_status()
        payload = response.json()
        rows = payload.get("data", [])
        if not rows:
            raise RuntimeError("OKX snapshot response contains no data")
        row = rows[0]
        timestamp = datetime.fromtimestamp(float(row.get("ts", 0)) / 1_000, tz=timezone.utc)
        sequence = row.get("seqId")
        return RawProviderEvent(
            "okx",
            "okx",
            symbol,
            MarketType.PERPETUAL,
            ContractType.LINEAR,
            "order_book_snapshot",
            timestamp if row.get("ts") else now,
            {
                "bids": row.get("bids", []),
                "asks": row.get("asks", []),
                "checksum": row.get("checksum"),
                "last_update_id": sequence,
            },
            sequence,
            payload,
        )

    async def _coinbase(self, asset: str, now: datetime) -> RawProviderEvent:
        symbol = f"{asset}-USD"
        response = await self.client.get(
            f"https://api.exchange.coinbase.com/products/{symbol}/book",
            params={"level": 2},
        )
        response.raise_for_status()
        row = response.json()
        timestamp = now
        if row.get("time"):
            timestamp = datetime.fromisoformat(str(row["time"]).replace("Z", "+00:00"))
        return RawProviderEvent(
            "coinbase",
            "coinbase",
            symbol,
            MarketType.SPOT,
            ContractType.NONE,
            "order_book_snapshot",
            timestamp,
            {
                "bids": row.get("bids", []),
                "asks": row.get("asks", []),
                "sequence_contiguous": False,
            },
            row.get("sequence"),
            row,
        )

    async def _deribit(self, asset: str, now: datetime) -> RawProviderEvent:
        symbol = f"{asset}-PERPETUAL"
        response = await self.client.get(
            "https://www.deribit.com/api/v2/public/get_order_book",
            params={"instrument_name": symbol, "depth": 1000},
        )
        response.raise_for_status()
        payload = response.json()
        row = payload.get("result") or {}
        if not row:
            raise RuntimeError("Deribit snapshot response contains no result")
        timestamp = datetime.fromtimestamp(float(row.get("timestamp", 0)) / 1_000, tz=timezone.utc)
        return RawProviderEvent(
            "deribit",
            "deribit",
            symbol,
            MarketType.PERPETUAL,
            ContractType.INVERSE,
            "order_book_snapshot",
            timestamp if row.get("timestamp") else now,
            {
                "bids": row.get("bids", []),
                "asks": row.get("asks", []),
                "last_update_id": row.get("change_id"),
            },
            row.get("change_id"),
            payload,
            "USD",
        )

    async def _hyperliquid(self, asset: str, now: datetime) -> RawProviderEvent:
        response = await self.client.post(
            "https://api.hyperliquid.xyz/info",
            json={"type": "l2Book", "coin": asset},
        )
        response.raise_for_status()
        row = response.json()
        levels = row.get("levels", [[], []])
        timestamp = datetime.fromtimestamp(float(row.get("time", 0)) / 1_000, tz=timezone.utc)
        return RawProviderEvent(
            "hyperliquid",
            "hyperliquid",
            asset,
            MarketType.PERPETUAL,
            ContractType.LINEAR,
            "order_book_snapshot",
            timestamp if row.get("time") else now,
            {
                "bids": levels[0] if levels else [],
                "asks": levels[1] if len(levels) > 1 else [],
            },
            None,
            row,
            "USD",
        )
