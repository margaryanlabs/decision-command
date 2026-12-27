"""Replay the frozen sizing-lock protocol in a disposable ClickHouse database."""

import argparse
import asyncio
import json
from pathlib import Path

from verify_sleeves import embedded
from veto_intelligence.quant_v3.history import require_internal
from veto_intelligence.quant_v3.sleeves.archive import SMOKE, STRESS, load_archive, recover
from veto_intelligence.quant_v3.sleeves.panel import append_panel
from veto_intelligence.quant_v3.sleeves.stability import DISCOVERY, compare, decide


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--download", action="store_true")
    args = parser.parse_args()
    require_internal()
    windows = {}
    async with embedded() as history:
        for period in (*DISCOVERY, STRESS, SMOKE):
            folder = args.cache / period
            if args.download:
                recover(folder, period)
            rows = load_archive(folder, period)
            dataset = await append_panel(history, rows, mode="ARCHIVE_MODEL")
            published = None
            if period in DISCOVERY:
                source = Path(__file__).with_name("reports") / "sleeve_parity" / f"{period}.json"
                published = json.loads(source.read_text())
            windows[period] = await compare(history, dataset, rows[-1].available, period, published)
    print(json.dumps(decide(windows), sort_keys=True, allow_nan=False, indent=2))


if __name__ == "__main__":
    asyncio.run(main())
