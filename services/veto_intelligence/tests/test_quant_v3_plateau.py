"""Training-only decisions, corrected exact block test, and published walk-forward comparisons."""

import json
from itertools import product
from pathlib import Path

import numpy as np
import pytest

from veto_intelligence.quant_v3.helix import (
    Experiment,
    Sample,
    block_sign_test,
    evaluate,
    plateau_choice,
    preference,
)
from veto_intelligence.quant_v3.sleeves.validation import GRIDS, S2

AXES = GRIDS[S2]


def training(n=256):
    # The highest training cell is isolated. The broad plateau is centered near cell 0.
    offsets = np.array([0.0095, 0.0094, 0.0001, 0.0093, 0.0092, 0.0001, 0.0001, 0.0001, 0.01])
    return np.tile([-0.002, 0.002], n // 2)[:, None] + offsets


def test_centroid_wins_over_isolated_peak_and_holds_any_incumbent_inside():
    a = training()
    change = plateau_choice(a, AXES, 0.9, 2, 1)
    assert change["choice"] == 0
    meta = change["selection"]
    assert meta["reason"] == "SWITCH_TO_CENTROID" and meta["plateau"] == [0, 1, 3, 4]
    assert meta["p_value"] == pytest.approx(2**-16) and meta["p_value"] <= meta["alpha"]
    assert np.argmax(meta["train_scores"]) == 8
    for i in meta["plateau"]:
        keep = plateau_choice(a, AXES, 0.9, i, 2)
        assert keep["choice"] == i and keep["selection"]["reason"] == "INSIDE_PLATEAU"
    reject = plateau_choice(a, AXES, 0.9, 8, 1)
    assert reject["choice"] == 8 and reject["selection"]["reason"] == "NO_SHARPE_GAIN"


def test_no_plateau_short_train_and_insignificant_improvement_keep_incumbent():
    a = training()
    assert plateau_choice(-a, AXES, 0.9, 2, 1)["selection"]["reason"] == "NO_TRAIN_PLATEAU"
    assert plateau_choice(a[:24], AXES, 0.9, 2, 1)["selection"]["reason"] == "INSUFFICIENT_BLOCKS"
    # Better Sharpe, yet the candidate only wins eight of the paired blocks.
    a[:, 2] = a[:, 0] + np.repeat([-0.005, 0.0049] * 8, 16)
    result = plateau_choice(a, AXES, 0.9, 2, 1)
    assert result["choice"] == 2 and result["selection"]["reason"] == "NOT_SIGNIFICANT"
    assert result["selection"]["mean_gain"] > 0
    assert result["selection"]["p_value"] > result["selection"]["alpha"]
    # A very late look cannot spend the same alpha as the first look.
    assert plateau_choice(training(), AXES, 0.9, 2, 20)["choice"] == 2


def test_exact_block_test_agrees_with_enumeration_including_ties():
    x = np.repeat([1, 2, 0, -1, 2, 3, 4, -3], 4)
    blocks = np.array([sum(v) for v in np.split(x, 8)])
    count = sum(np.dot(sign, blocks) >= sum(blocks) for sign in product((-1, 1), repeat=8))
    assert block_sign_test(x) == count / 256
    assert block_sign_test(np.zeros(100)) == 1.0
    assert block_sign_test(x[:-1]) is None
    with pytest.raises(ValueError):
        block_sign_test([float("nan")] * 40)


def test_walk_forward_purges_delayed_labels_and_carries_incumbent():
    matrix = training(384)
    rows = [
        Sample(
            decision_ms=100 + 10 * i,
            features_available_ms=100 + 10 * i,
            label_available_ms=105 + 10 * i,
            net_returns=row.tolist(),
        )
        for i, row in enumerate(matrix)
    ]
    options = {
        "dataset_id": "causal",
        "axes": AXES,
        "train": 256,
        "test": 64,
        "blocks": 4,
        "independent_trials": 9,
        "embargo_ms": 10,
        "initial_choice": 2,
        "as_of_ms": 10000,
    }
    spec = Experiment(samples=rows, **options)
    result = evaluate(spec)
    first, second = result["folds"]
    assert first["purged"] == 1 and first["choice"] == 0
    assert second["selection"]["incumbent"] == first["choice"]
    assert result["mode"] == "PLATEAU_HYSTERESIS"
    assert result["execution_authorized"] is False
    # Change both the final purged training outcome and later outcomes.
    changed = [
        s if i < 255 else s.model_copy(update={"net_returns": list(reversed(s.net_returns))})
        for i, s in enumerate(rows)
    ]
    later = evaluate(Experiment(samples=changed, **options))
    assert later["folds"][0]["selection"] == first["selection"]
    assert later["folds"][0]["choice"] == first["choice"]
    with pytest.raises(ValueError, match="outside grid"):
        Experiment(samples=rows, **(options | {"initial_choice": 9}))


def test_static_preference_compares_like_for_like():
    assert preference(-1.0, -1.0) == "STATIC_PREFERRED"
    assert preference(2.0, 1.0) == "STATIC_PREFERRED"
    assert preference(-2.0, -1.0) == "PLATEAU_HYSTERESIS"
    with pytest.raises(ValueError):
        preference(0.0, float("nan"))


def test_archived_comparisons_match_cash_controls_and_recompute_decisions():
    reports = Path(__file__).resolve().parents[1] / "reports"
    study = json.loads((reports / "helix_plateau/results.json").read_text())
    previous = json.loads((reports / "sleeve2_stability/results.json").read_text())
    assert study["mode"] == "STATIC_PREFERRED" and not study["execution_authorized"]
    assert set(study["windows"]) == {"2024-09", "2026-07"}
    for period, window in study["windows"].items():
        old = previous["windows"][period]
        assert window["source_dataset"] == old["dataset_id"]
        assert window["last_complete_fold_close_ms"] - window["first_test_close_ms"] == 2016 * 3600000
        for name, r in window["scenarios"].items():
            assert r["flat_start_fixed"] == r["flat_start_oos"]
            assert r["initial_choice"] == 4 and r["mode"] == "STATIC_PREFERRED"
            assert not r["execution_authorized"] and r["challenger"] == "REJECT"
            assert r["oos_count"] == 2016 and len(r["folds"]) == 3
            for f in r["folds"] + ([r["tail"]] if "tail" in r else []):
                assert f["choice"] == 4 and f["selection"]["reason"] == "NO_TRAIN_PLATEAU"
                from veto_intelligence.quant_v3.helix import find_stability

                assert not find_stability(f["selection"]["train_scores"], AXES, 0.9)["plateau"]
            if period == "2026-07":
                control = old["scenarios"][name]["attribution"]["fixed_from_cash"]["net_pct"]
                assert r["flat_start_fixed"]["return_pct"] == control
            else:
                assert r["unused_tail"] == 167
                final = r["including_tail"]
                assert final["fixed"] == final["selected"]
                assert final["fixed"]["return_pct"] == pytest.approx(
                    (1 + r["flat_start_fixed"]["return_pct"] / 100) * (100 + r["tail"]["fixed_start_net_pct"])
                    - 100
                )
