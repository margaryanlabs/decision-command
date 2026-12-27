"""Offline audit CLI. Uses an isolated embedded ClickHouse unless --configured-db is explicit."""

import argparse
import asyncio
import json
from contextlib import asynccontextmanager, closing
from pathlib import Path
from tempfile import TemporaryDirectory

import httpx

from veto_intelligence.hierarchical_kill_switch import KillSwitchState
from veto_intelligence.market_storage import ClickHouseMarketSink
from veto_intelligence.quant_v3.history import History, connect_history, require_internal
from veto_intelligence.quant_v3.replay import replay_sleeves
from veto_intelligence.quant_v3.sleeves.archive import load_archive, recover
from veto_intelligence.quant_v3.sleeves.panel import append_panel
from veto_intelligence.quant_v3.sleeves.reference import Reference


@asynccontextmanager
async def embedded():
    from chdb.session import Session

    from verify_quant_history import transport

    with TemporaryDirectory() as path, closing(Session(path)) as db:
        db.query(Path(__file__).with_name("clickhouse").joinpath("quant_sleeve_hours.sql").read_text())
        sink = ClickHouseMarketSink("http://offline.invalid", "default", "default", "")
        async with httpx.AsyncClient(transport=transport(db)) as sink.client:
            yield History(sink)


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--period", choices=("2026-01", "2026-07"), required=True)
    parser.add_argument("--reference", type=Path)
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--configured-db", action="store_true")
    parser.add_argument("--audit", type=Path)
    args = parser.parse_args()
    require_internal()
    if args.download:
        recover(args.cache, args.period)
    rows = load_archive(args.cache, args.period)
    reference = Reference(args.reference) if args.reference else None

    def write_trace(strategy, gate, cost, events):
        args.audit.mkdir(exist_ok=True, parents=True)
        name = f"{args.period}-{strategy}-rv{int(gate)}-{cost}.jsonl"
        with (args.audit / name).open("w") as stream:
            for e in events:
                print(json.dumps(e, sort_keys=True, allow_nan=False), file=stream)

    async with connect_history() if args.configured_db else embedded() as store:
        dataset = await append_panel(store, rows, mode="ARCHIVE_MODEL")
        report = await replay_sleeves(
            store,
            dataset,
            rows[-1].available,
            switches=KillSwitchState(),
            mode="ARCHIVE_MODEL",
            validate=True,
            reference=reference,
            audit=write_trace if args.audit else None,
        )
    print(json.dumps(report, sort_keys=True, allow_nan=False, indent=2))


if __name__ == "__main__":
    asyncio.run(main())
