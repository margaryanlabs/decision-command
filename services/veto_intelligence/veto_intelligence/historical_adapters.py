from __future__ import annotations

from datetime import datetime, timezone
from typing import AsyncIterator

import httpx

from .canonical import InstrumentRegistry, MarketType, NormalizationState, NormalizedObservation


class BinanceHistoricalProvider:
    """Public USD-M kline importer using the live canonical normalizer."""

    provider_id = "binance"
    endpoint = "https://fapi.binance.com/fapi/v1/klines"

    def __init__(
        self,
        *,
        interval: str = "1m",
        client: httpx.AsyncClient | None = None,
    ) -> None:
        self.interval = interval
        self.client = client
        self.registry = InstrumentRegistry()
        self.normalization = NormalizationState(stale_after_seconds=10**12)

    async def observations(
        self, instrument_id: str, start: datetime, end: datetime
    ) -> AsyncIterator[NormalizedObservation]:
        asset = instrument_id.split("-", 1)[0].upper()
        provider_symbol = f"{asset}USDT"
        instrument = self.registry.resolve(
            venue="binance",
            provider_symbol=provider_symbol,
            market_type=MarketType.PERPETUAL,
        )
        owned = self.client is None
        client = self.client or httpx.AsyncClient(
            headers={"User-Agent": "VETO-Intelligence/0.2"}, timeout=15.0
        )
        cursor = int(start.astimezone(timezone.utc).timestamp() * 1_000)
        end_ms = int(end.astimezone(timezone.utc).timestamp() * 1_000)
        try:
            while cursor < end_ms:
                response = await client.get(
                    self.endpoint,
                    params={
                        "symbol": provider_symbol,
                        "interval": self.interval,
                        "startTime": cursor,
                        "endTime": end_ms,
                        "limit": 1_500,
                    },
                )
                response.raise_for_status()
                rows = response.json()
                if not isinstance(rows, list) or not rows:
                    break
                for row in rows:
                    if not isinstance(row, list) or len(row) < 11:
                        continue
                    observed = datetime.fromtimestamp(float(row[0]) / 1_000, tz=timezone.utc)
                    ingested = datetime.now(timezone.utc)
                    yield self.normalization.normalize(
                        provider=self.provider_id,
                        venue=self.provider_id,
                        instrument=instrument,
                        observation_type="ohlcv",
                        provider_timestamp=observed,
                        ingestion_timestamp=ingested,
                        sequence_id=int(row[0]),
                        values={
                            "open": float(row[1]),
                            "high": float(row[2]),
                            "low": float(row[3]),
                            "close": float(row[4]),
                            "volume": float(row[5]),
                            "close_time": int(row[6]),
                            "quote_volume": float(row[7]),
                            "trades": int(row[8]),
                            "taker_buy_volume": float(row[9]),
                            "taker_buy_quote_volume": float(row[10]),
                        },
                        raw_payload={"row": row},
                        raw_reference=f"binance:kline:{provider_symbol}:{row[0]}",
                    )
                next_cursor = int(rows[-1][6]) + 1
                if next_cursor <= cursor:
                    break
                cursor = next_cursor
        finally:
            if owned:
                await client.aclose()
