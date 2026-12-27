"""Receipt-time journal over the existing ClickHouse observation tables."""

import json
import os
from contextlib import asynccontextmanager
from dataclasses import replace
from hashlib import sha256

from ..market_storage import ClickHouseMarketSink
from .exchange import HOUR, INTERVAL_MS, Event, ExchangeAdapter, license_mode

SCHEMA = "veto.quant.observation.v1"


def require_internal():
    if license_mode() != "INTERNAL":
        raise PermissionError("internal market capture disabled")


def channel(event: Event) -> str:
    if event.kind == "candle":
        if event.timeframe is None:
            raise ValueError("archive requires explicit candle interval")
        return f"quant.candle.{event.timeframe}"
    return f"quant.{event.kind}"


def observation(event: Event):
    """Retries preserve identity. A later correction cannot replace an earlier receipt."""
    row = event.canonical()
    if row.instrument.asset != event.asset:
        raise ValueError("canonical asset mismatch")
    payload = event.model_dump(mode="json")
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":"), allow_nan=False)
    return replace(
        row,
        observation_type=channel(event),
        sequence_id=event.source_id,
        fingerprint=sha256(encoded.encode()).hexdigest(),
        schema_version=SCHEMA,
        raw_payload={"quant_event": payload},
    )


# Bound both clocks before selecting revisions. Read two distinct versions per slot
# so conflicting simultaneous updates can be rejected. Limit short-lived feeds
# separately to avoid displacing older bars with high-frequency book observations.
READ_SQL = """
SELECT * FROM (
    SELECT DISTINCT observation_type AS stream, sequence_id AS source_id,
        toUnixTimestamp64Milli(provider_ts) AS event_ms,
        toUnixTimestamp64Milli(ingestion_ts) AS received_ms, values_json
    FROM normalized_observations
    WHERE schema_version = {schema:String}
      AND instrument_id = {instrument:String} AND venue = {venue:String} AND provider = {venue:String}
      AND provider_ts <= fromUnixTimestamp64Milli({cutoff:Int64})
      AND ingestion_ts <= fromUnixTimestamp64Milli({cutoff:Int64})
      AND (
        (observation_type = {candle:String} AND provider_ts > fromUnixTimestamp64Milli({start:Int64}))
        OR (observation_type IN ('quant.funding','quant.oi','quant.book','quant.liquidation')
            AND provider_ts > fromUnixTimestamp64Milli({recent:Int64}))
      )
    ORDER BY event_ms DESC, received_ms DESC, source_id DESC, values_json DESC
    LIMIT 2 BY stream, event_ms, if(stream='quant.liquidation',source_id,'')
)
ORDER BY event_ms DESC, received_ms DESC, source_id DESC
LIMIT {per_stream:UInt32} BY stream
FORMAT JSONEachRow
"""


def decode(adapter: ExchangeAdapter, lines, cutoff: int):
    latest = {}
    for line in lines:
        obj = json.loads(line)
        stream = obj["stream"]
        kind = "candle" if stream == f"quant.candle.{adapter.timeframe}" else stream.removeprefix("quant.")
        event = adapter.event(
            kind,
            int(obj["event_ms"]),
            int(obj["received_ms"]),
            json.loads(obj["values_json"]),
            obj["source_id"],
        )
        if event.received_ms > cutoff or channel(event) != stream:
            raise ValueError("archive contract violation")
        key = (kind, event.event_ms, event.source_id if kind == "liquidation" else "")
        prev = latest.get(key)
        if prev is None or event.received_ms > prev.received_ms:
            latest[key] = event
        elif prev.received_ms == event.received_ms and prev != event:
            raise ValueError("conflicting archive revisions")
    return sorted(latest.values(), key=lambda e: (e.event_ms, e.kind, e.source_id))


class History:
    def __init__(self, sink: ClickHouseMarketSink):
        self.sink = sink

    async def read(self, adapter: ExchangeAdapter, cutoff: int, *, bars: int = 300):
        require_internal()
        if not 1 <= bars <= 10000 or not 0 < cutoff <= 4102444800000:
            raise ValueError("invalid history window")
        if self.sink.client is None:
            raise RuntimeError("archive not connected")
        params = {
            "database": self.sink.database,
            "query": READ_SQL,
            "param_schema": SCHEMA,
            "param_instrument": adapter.instrument.canonical_id,
            "param_venue": adapter.venue,
            "param_cutoff": cutoff,
            "param_candle": f"quant.candle.{adapter.timeframe}",
            "param_start": max(0, cutoff - bars * INTERVAL_MS[adapter.timeframe]),
            "param_recent": max(0, cutoff - 2 * HOUR),
            "param_per_stream": max(256, 2 * bars),
        }
        response = await self.sink.client.post(self.sink.endpoint, params=params)
        response.raise_for_status()
        return decode(adapter, response.text.splitlines(), cutoff)

    async def append(self, events: list[Event]):
        require_internal()
        if events:
            await self.sink.write_observations([observation(e) for e in events])


@asynccontextmanager
async def connect_history():
    require_internal()
    if os.getenv("VETO_RAW_STORE_MODE", "none") != "clickhouse":
        raise RuntimeError("ClickHouse required for Quant history")
    sink = ClickHouseMarketSink(
        os.getenv("VETO_CLICKHOUSE_URL", ""),
        os.getenv("VETO_CLICKHOUSE_DATABASE", "default"),
        os.getenv("VETO_CLICKHOUSE_USERNAME", "default"),
        os.getenv("VETO_CLICKHOUSE_PASSWORD", ""),
    )
    await sink.connect()
    try:
        yield History(sink)
    finally:
        await sink.close()
