"""Offline integration check against an isolated embedded ClickHouse database."""

import asyncio
import os
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

import httpx
from chdb.session import Session

from veto_intelligence.market_storage import ClickHouseMarketSink
from veto_intelligence.quant_v3.exchange import HOUR, ExchangeAdapter
from veto_intelligence.quant_v3.feeds import clock
from veto_intelligence.quant_v3.history import History
from veto_intelligence.quant_v3.replay import replay


def transport(db):
    """Execute the actual sink inserts and parameterized archive query in chDB."""

    def handle(request):
        args = request.url.params
        sql = args["query"]
        if request.content:
            db.query(sql + "\n" + request.content.decode() + "\n")
            return httpx.Response(200)
        params = {k[6:]: v for k, v in args.items() if k.startswith("param_")}
        return httpx.Response(200, text=str(db.query(sql, params=params)))

    return httpx.MockTransport(handle)


async def verify(directory):
    schema = Path(__file__).with_name("clickhouse").joinpath("schema.sql").read_text()
    adapter = ExchangeAdapter("binance", "BTC", "5m")
    t = clock() // HOUR * HOUR - HOUR
    values = {"open": 100, "close": 100, "low": 91, "high": 102, "volume_base": 1}
    original = adapter.event("candle", t, t + 10, values)
    correction = adapter.event("candle", t, t + 100, values | {"close": 99})
    hourly = ExchangeAdapter("binance", "BTC", "1h").event("candle", t, t + 10, values)
    sink = ClickHouseMarketSink("http://offline.invalid", "default", "default", "")
    history = History(sink)
    with closing(Session(directory)) as db:
        for table in ("raw_observations", "normalized_observations"):
            prefix = "create table if not exists " + table
            db.query(prefix + schema.split(prefix, 1)[1].split(";", 1)[0])
        async with httpx.AsyncClient(transport=transport(db)) as sink.client:
            await history.append([original, hourly])
            await history.append([correction, correction])
        db.query("OPTIMIZE TABLE normalized_observations FINAL")
    with closing(Session(directory)) as db:
        async with httpx.AsyncClient(transport=transport(db)) as sink.client:
            assert not await history.read(adapter, t)
            assert await history.read(adapter, t + 10) == [original]
            assert await history.read(adapter, t + 100) == [correction]
            for delay, price in ((10, 100), (100, 99)):
                data = await replay(history, adapter, t + delay, 1)
                assert data["coverage"]["missing_count"] == 0
                assert data["chart"].candles[-1].close == price
                assert data["atlas"]["channels"]["candle"]["values"]["close"] == price
                assert all(s["status"] == "UNAVAILABLE" for s in data["strategies"])
                assert not data["execution_authorized"]


if __name__ == "__main__":
    os.environ["DATA_LICENSE_MODE"] = "INTERNAL"
    with TemporaryDirectory() as directory:
        asyncio.run(verify(directory))
    print("ClickHouse replay passed after compaction and reopen")
