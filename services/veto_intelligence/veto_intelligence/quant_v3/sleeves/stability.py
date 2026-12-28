"""Frozen, offline D02B sizing-lock comparison. No candidate selection on new windows."""

from itertools import product
from math import isclose

from ...hierarchical_kill_switch import KillSwitchState
from ..exchange import HOUR
from .archive import SMOKE, STRESS, WARMUP, dates
from .panel import LAG, features, read_panel
from .signals import S2, Active
from .simulation import INITIAL, MAKER, TAKER, Costs, metrics, simulate
from .validation import GRIDS, challenger

DOUBLE = Costs("double_taker", 10.0, 20.0, 4.0)
SCENARIOS = (MAKER, TAKER, DOUBLE)
PROTOCOL = "9d70adc3f41087792c27f6244722de85c366941d"
DISCOVERY = ("2026-01", "2026-07")


def increased(previous, current):
    """Count new legs, reversals and increases in filled units, excluding roundoff."""
    for s, new in current.items():
        old = previous.get(s, 0.0)
        if new * old < 0 or abs(new) > abs(old) * (1 + 1e-12):
            return True
    return False


def count_events(run, lock):
    # Independently reconstruct the restricted interval, including the veto decision.
    if not run.audit or len(run.audit) != len(run.returns):
        raise ValueError("missing decision trace")
    restricted = previous_veto = False
    previous = {}
    hours = immediate = additions = vetoes = 0
    for i, (decision, current) in enumerate(zip(run.audit, run.units_after_fill, strict=True)):
        if i % 48 == 0:
            restricted = previous_veto = False
        sizing = decision["sizing_veto"]
        vetoes += int(sizing)
        restricted = restricted or sizing
        if decision["locked"] != (lock and restricted):
            raise ArithmeticError("inconsistent lock state")
        if restricted:
            hours += 1
            if increased(previous, current):
                additions += 1
                immediate += int(previous_veto)
        previous_veto, previous = sizing, current
    return {
        "sizing_vetoes": vetoes,
        "restricted_hours": hours,
        "addition_hours_in_interval": additions,
        "addition_hours_immediately_after_veto": immediate,
    }


def paired(frames, cost):
    results = {}
    for lock, name in ((False, "baseline"), (True, "candidate")):
        run = simulate(
            frames,
            Active(),
            cost,
            switches=KillSwitchState(),
            trace=True,
            record_units=True,
            lock_after_veto=lock,
        )
        results[name] = run.summary | count_events(run, lock)
    return results


def restart(frames, cost, folds, selected):
    """Re-establish from cash per fold. Attribute costs on the same simulated holdings path."""
    grid = list(product(*GRIDS[S2].values()))
    returns = []
    fold_net = []
    components = dict.fromkeys(("price_pnl", "funding", "fees", "slippage"), 0.0)
    scale = 1.0
    for fold in folds:
        start, end = fold["test_start"], fold["test_end"]
        model = Active()
        if selected:
            target, band = grid[fold["choice"]]
            model = Active(dvol_target=target, rebal_deadband=band)
        run = simulate(frames[start : end + 2], model, cost, switches=KillSwitchState())
        if selected and not isclose(run.summary["return_pct"], fold["flat_start_net_pct"], abs_tol=1e-9):
            raise ArithmeticError("selected fold mismatch")
        fold_net.append(run.summary["return_pct"])
        returns.extend(run.returns)
        # Scale each separately capitalized fold to its contribution to compounded OOS.
        for key in components:
            components[key] += run.summary[key] * scale * 100 / INITIAL
        scale *= run.summary["ending_equity"] / INITIAL
    net = metrics(returns)["return_pct"]
    reconstructed = (
        components["price_pnl"] + components["funding"] - components["fees"] - components["slippage"]
    )
    if not isclose(net, reconstructed, abs_tol=1e-9):
        raise ArithmeticError("OOS attribution mismatch")
    return {"net_pct": net, "components_pp": components, "fold_net_pct": fold_net}


def attribution(dataset, frames, cost, published):
    """Match each HELIX choice and its clock against the previously published run."""
    result = challenger(dataset, frames, S2, cost, KillSwitchState(), reproduce_1085=True)
    folds = result["folds"]
    for key in ("folds", "diagnostic_oos_pct", "flat_start_oos", "challenger", "psr", "dsr", "pbo"):
        if result[key] != published["helix"][key]:
            raise ArithmeticError("HELIX replay drift")
    fixed = simulate(frames, Active(), cost, switches=KillSwitchState())
    full = fixed.summary["return_pct"]
    if not isclose(full, published["return_pct"], abs_tol=1e-9):
        raise ArithmeticError("baseline drift")
    aligned = [r for f in folds for r in fixed.returns[f["test_start"] : f["test_end"] + 1]]
    same_hours = metrics(aligned)["return_pct"]
    continuous = result["diagnostic_oos_pct"]
    grid = list(product(*GRIDS[S2].values()))
    selected = restart(frames, cost, folds, True)
    fixed_reset = restart(frames, cost, folds, False)
    return {
        "oos_hours": len(aligned),
        "test_folds": [
            {
                "test_start": f["test_start"],
                "test_end": f["test_end"],
                "choice": f["choice"],
                "selected": dict(zip(GRIDS[S2], grid[f["choice"]], strict=True)),
            }
            for f in folds
        ],
        "full_fixed_pct": full,
        "aligned_fixed_pct": same_hours,
        "aligned_selected_pct": continuous,
        "fixed_from_cash": fixed_reset,
        "selected_from_cash": selected,
        "bridge_pp": {
            "window": same_hours - full,
            "select_continuous_columns": continuous - same_hours,
            "restart_selected": selected["net_pct"] - continuous,
        },
        "selection_from_cash_pp": selected["net_pct"] - fixed_reset["net_pct"],
        "challenger": result["challenger"],
        "psr": result["psr"],
        "dsr": result["dsr"],
        "pbo": result["pbo"],
    }


async def compare(history, dataset, cutoff, period, published=None):
    times = dates(period)
    rows = await read_panel(history, dataset, cutoff, mode="ARCHIVE_MODEL")
    frames = features(rows, WARMUP)
    start = times[0] + (WARMUP + 1) * HOUR if period == SMOKE else times[1]
    if frames[0].hour.end != start or frames[-1].hour.end != times[-1] - HOUR:
        raise ValueError("wrong evaluation window")
    if period in DISCOVERY:
        if not published or published["dataset_id"] != dataset:
            raise ValueError("unrecognized discovery panel")
    elif any(not h.btc_dvol or not h.eth_dvol for h in rows):
        raise ValueError("incomplete DVOL coverage")
    report = {
        "period": period,
        "dataset_id": dataset,
        "first_close_ms": start,
        "last_close_ms": frames[-1].hour.end,
        "hours": len(frames),
        "assets": len(frames[0].inputs),
        "scenarios": {},
        "execution_authorized": False,
    }
    for cost in SCENARIOS:
        pair = paired(frames, cost)
        if period in DISCOVERY and cost != DOUBLE:
            (original,) = [
                run
                for run in published["runs"]
                if run["strategy"] == S2 and run["scenario"] == cost.name and not run["enable_rv_q75_gate"]
            ]
            pair["attribution"] = attribution(dataset, frames, cost, original)
        report["scenarios"][cost.name] = pair
    return report


def decide(windows):
    """Only the preregistered stress test can qualify a candidate for further study."""
    checks = {}
    for period in (STRESS, SMOKE):
        window = windows[period]
        if window["period"] != period or window["hours"] != (2184 if period == STRESS else 65):
            raise ValueError("incomplete evaluation")
        for cost in SCENARIOS:
            pair = window["scenarios"][cost.name]
            b, c = pair["baseline"], pair["candidate"]
            checks[f"{period}/{cost.name}/lock"] = c["addition_hours_in_interval"] == 0
            if period == SMOKE:
                continue
            checks[f"{cost.name}/positive"] = c["return_pct"] > 0
            if cost != DOUBLE:
                checks[f"{cost.name}/turnover"] = c["turnover"] < b["turnover"]
                checks[f"{cost.name}/net"] = c["return_pct"] >= b["return_pct"]
                checks[f"{cost.name}/drawdown"] = c["max_dd_pct"] <= b["max_dd_pct"]
    return {
        "schema": "veto.sleeve2.stability.v1",
        "protocol_commit": PROTOCOL,
        "execution_authorized": False,
        "decision": "FURTHER_RESEARCH_ONLY" if all(checks.values()) else "REJECT",
        "checks": checks,
        "clock_mode": "ARCHIVE_MODEL",
        "lag_ms": LAG,
        "warmup_hours": WARMUP,
        "initial_equity": INITIAL,
        "costs_bps": {s.name: {"perp": s.perp_bps, "slip": s.slip_bps} for s in SCENARIOS},
        "windows": windows,
    }
