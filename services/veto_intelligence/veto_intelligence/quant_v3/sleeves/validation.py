"""Fixed grids, common-clock post-cost candidate panels, purged HELIX validation."""

from itertools import product
from math import prod

from ..exchange import HOUR
from ..helix import Experiment, Sample, evaluate, preference
from .signals import S1, S2, Active, Carry
from .simulation import metrics, simulate

GRIDS = {
    S1: {"entry_bps": [0.8, 1.2, 1.6], "min_hold_hours": [168, 240, 312]},
    S2: {"dvol_target": [50.0, 55.0, 60.0], "rebal_deadband": [0.015, 0.030, 0.045]},
}
TRAIN = 1536
TEST = 672


def challenger(
    dataset, frames, strategy, cost, switches, *, gate=False, reproduce_1085=False, include_tail=False
):
    if len(frames) - 1 < TRAIN + 2 * TEST:
        return {"status": "UNAVAILABLE", "reason": "insufficient folds", "execution_authorized": False}
    axes = GRIDS[strategy]

    def make(params):
        if strategy == S1:
            if gate:
                raise ValueError("RV gate belongs to D02B")
            return Carry(*params)
        return Active(dvol_target=params[0], rebal_deadband=params[1], enable_rv_q75_gate=gate)

    coords = list(product(*axes.values()))
    runs = [simulate(frames, make(p), cost, switches=switches) for p in coords]
    samples = [
        Sample(
            decision_ms=f.hour.available,
            features_available_ms=f.hour.available,
            label_available_ms=nxt.hour.available,
            net_returns=list(values),
        )
        for f, nxt, values in zip(
            frames[:-1], frames[1:], zip(*(run.returns for run in runs), strict=True), strict=True
        )
    ]
    exp = Experiment(
        dataset_id=dataset,
        axes=axes,
        as_of_ms=frames[-1].hour.available,
        samples=samples,
        train=TRAIN,
        test=TEST,
        embargo_ms=HOUR,
        blocks=6,
        independent_trials=len(coords),
    )
    try:
        result = evaluate(exp, reproduce_1085=reproduce_1085)
    except ValueError as error:
        if "degenerate" not in str(error):
            raise
        return sparse_report(exp, str(error))

    # HELIX's diagnostic series selects columns, which can implicitly inherit open trades.
    # Also run each selected test from cash, with entry and terminal exit costs.
    def reset_run(start, end, index):
        model = make(coords[index])
        if gate:
            # Preserve prior RV observations only. All positions and holdings start flat.
            for t in range(0, start, 48):
                model.propose(frames[t], t, 100000.0, {}, False)
        return simulate(frames[start : end + 2], model, cost, switches=switches)

    reset = []
    fixed = []
    for fold in result["folds"]:
        start, end = fold["test_start"], fold["test_end"]
        run = reset_run(start, end, fold["choice"])
        if not reproduce_1085:
            control = reset_run(start, end, result["initial_choice"])
            fixed.extend(control.returns)
            fold["fixed_start_net_pct"] = control.summary["return_pct"]
        reset.extend(run.returns)
        fold["flat_start_net_pct"] = run.summary["return_pct"]
    curve = result.pop("oos_curve")
    result["diagnostic_oos_pct"] = 100 * (curve[-1]["equity"] - 1) if curve else None
    result["flat_start_oos"] = metrics(reset)
    result["candidate_count"] = prod(map(len, axes.values()))
    result["status"] = "EVALUATED"
    result["unused_tail"] = len(samples) - TRAIN - result["oos_count"]
    if not reproduce_1085:
        result["flat_start_fixed"] = metrics(fixed)
        result["mode_basis"] = "FLAT_START"
        result["mode"] = preference(
            result["flat_start_fixed"]["return_pct"], result["flat_start_oos"]["return_pct"]
        )
        if include_tail and result["unused_tail"]:
            import numpy as np

            from ..helix import plateau_choice, walk_forward

            start = TRAIN + result["oos_count"]
            # A separate decision for the short tail, never used by CSCV.
            indices, _ = next(walk_forward(samples[start - TRAIN :], TRAIN, result["unused_tail"], HOUR))
            rows = [samples[start - TRAIN + i] for i in indices]
            decision = plateau_choice(
                np.array([r.net_returns for r in rows]),
                axes,
                exp.threshold,
                result["folds"][-1]["choice"],
                len(result["folds"]) + 1,
            )
            tail = reset_run(start, len(samples) - 1, decision["choice"])
            control = reset_run(start, len(samples) - 1, result["initial_choice"])
            full_fixed = metrics(fixed + control.returns)
            full_selected = metrics(reset + tail.returns)
            result["tail"] = {
                **decision,
                "test_start": start,
                "test_end": len(samples) - 1,
                "last_label_ms": max(r.label_available_ms for r in rows),
                "fixed_start_net_pct": control.summary["return_pct"],
                "flat_start_net_pct": tail.summary["return_pct"],
            }
            result["including_tail"] = {
                "fixed": full_fixed,
                "selected": full_selected,
                "mode": preference(full_fixed["return_pct"], full_selected["return_pct"]),
            }
    return result


def sparse_report(exp, message):
    """Keep undefined grid cells explicit. Do not tune a replacement grid after observing OOS."""
    import numpy as np

    from ..helix import psr, sharpe, walk_forward

    def nullable(metric, series):
        try:
            return float(metric(series))
        except ValueError:
            return None

    eligible = []
    for sample in exp.samples:
        if sample.label_available_ms > exp.as_of_ms:
            break
        eligible.append(sample)
    if len(eligible) < exp.train + 2 * exp.test:
        return {"status": "UNAVAILABLE", "reason": "insufficient folds", "execution_authorized": False}
    matrix = np.array([s.net_returns for s in eligible])
    splits = []
    oos = []
    for train, test in walk_forward(eligible, exp.train, exp.test, exp.embargo_ms):
        oos.extend(test)
        scores = [nullable(sharpe, c) for c in matrix[train].T]
        splits.append(
            {
                "train_start": train[0],
                "train_end": train[-1],
                "purged": exp.train - len(train),
                "last_label_ms": max(exp.samples[i].label_available_ms for i in train),
                "test_start": test[0],
                "test_end": test[-1],
                "training_scores": scores,
            }
        )
    cells = []
    for params, column in zip(product(*exp.axes.values()), matrix[oos].T, strict=True):
        cells.append(
            {
                "parameters": dict(zip(exp.axes, params, strict=True)),
                "score": nullable(sharpe, column),
                "fixed_psr": nullable(psr, column),
                "nonzero_hours": int(np.count_nonzero(column)),
            }
        )
    return {
        "status": "UNAVAILABLE",
        "reason": message,
        "challenger": "REVISE",
        "folds": splits,
        "oos_count": len(oos),
        "surface": {"cells": cells, "plateau": None, "center": None},
        "psr": None,
        "dsr": None,
        "pbo": None,
        "execution_authorized": False,
    }
