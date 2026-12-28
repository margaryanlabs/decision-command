"""Compare fixed D02B and train-only plateau selection on pinned ClickHouse panels."""

import argparse
import asyncio
import json
from pathlib import Path

from verify_sleeves import embedded
from veto_intelligence.hierarchical_kill_switch import KillSwitchState
from veto_intelligence.quant_v3.history import require_internal
from veto_intelligence.quant_v3.sleeves.archive import STRESS, TRAINING, WARMUP, load_archive, recover
from veto_intelligence.quant_v3.sleeves.panel import append_panel, features, read_panel
from veto_intelligence.quant_v3.sleeves.signals import S2
from veto_intelligence.quant_v3.sleeves.simulation import MAKER, TAKER
from veto_intelligence.quant_v3.sleeves.validation import GRIDS, TEST, TRAIN, challenger

PROTOCOL = "79ad97e5c043236e5dc2517e823754fb166c5e2e"
PREVIOUS = Path(__file__).with_name("reports") / "sleeve2_stability" / "results.json"


async def audit(folder, download=False):
    require_internal()
    previous = json.loads(PREVIOUS.read_text())["windows"]
    windows = {}
    modes = []

    def source(period):
        if download:
            recover(folder / period, period)
        return load_archive(folder / period, period)

    async with embedded() as store:
        for period in ("2026-07", STRESS):
            original = source(period)
            old_key = await append_panel(store, original, mode="ARCHIVE_MODEL")
            if old_key != previous[period]["dataset_id"]:
                raise ValueError("changed evaluation data")
            key = old_key
            if period == STRESS:
                prior = source(TRAINING)
                if len(prior) != TRAIN + WARMUP or prior[-WARMUP:] != original[:WARMUP]:
                    raise ValueError("inconsistent training overlap")
                key = await append_panel(store, prior[:-WARMUP] + original, mode="ARCHIVE_MODEL")
            rows = await read_panel(store, key, original[-1].available, mode="ARCHIVE_MODEL")
            frames = features(rows, WARMUP)
            if period == STRESS and any(not h.btc_dvol or not h.eth_dvol for h in rows):
                raise ValueError("incomplete DVOL panel")
            result = {
                "source_dataset": old_key,
                "dataset_id": key,
                "first_test_close_ms": frames[TRAIN].hour.end,
                "last_complete_fold_close_ms": frames[TRAIN + 3 * TEST].hour.end,
                "last_panel_close_ms": frames[-1].hour.end,
                "scenarios": {},
            }
            for cost in (MAKER, TAKER):
                paired = challenger(key, frames, S2, cost, KillSwitchState(), include_tail=period == STRESS)
                if (
                    paired["status"] != "EVALUATED"
                    or paired["oos_count"] != 2016
                    or paired["initial_choice"] != 4
                ):
                    raise ValueError("incomplete comparison")
                if period == "2026-07":
                    ref = previous[period]["scenarios"][cost.name]["attribution"]
                    if [f["fixed_start_net_pct"] for f in paired["folds"]] != ref["fixed_from_cash"][
                        "fold_net_pct"
                    ]:
                        raise ValueError("fixed control drift")
                else:
                    if paired["unused_tail"] != 167:
                        raise ValueError("wrong stress window")
                    modes.append(paired["including_tail"]["mode"])
                modes.append(paired["mode"])
                result["scenarios"][cost.name] = paired
            windows[period] = result
    return {
        "schema": "veto.helix.plateau.v1",
        "protocol_commit": PROTOCOL,
        "clock_mode": "ARCHIVE_MODEL",
        "environment": "REPLAY",
        "execution_authorized": False,
        "axes": GRIDS[S2],
        "strategy": S2,
        "windows": windows,
        "mode": "STATIC_PREFERRED" if "STATIC_PREFERRED" in modes else "PLATEAU_HYSTERESIS",
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--download", action="store_true")
    args = parser.parse_args()
    print(
        json.dumps(asyncio.run(audit(args.cache, args.download)), indent=2, sort_keys=True, allow_nan=False)
    )
