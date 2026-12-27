import numpy as np
import pytest

from veto_intelligence.quant_v3.helix import (
    Experiment,
    Sample,
    evaluate,
    expected_max,
    find_stability,
    pbo,
    psr,
    walk_forward,
)


def panel(n=80):
    rng = np.random.default_rng(101)
    values = rng.normal(0, 0.01, size=(n, 4)) + [0.004, 0.002, 0.001, -0.002]
    return [
        Sample(
            decision_ms=100 + i * 10,
            features_available_ms=99 + i * 10,
            label_available_ms=115 + i * 10,
            net_returns=x.tolist(),
        )
        for i, x in enumerate(values)
    ]


def spec(rows, **options):
    return Experiment(
        dataset_id="synthetic",
        as_of_ms=options.get("asof", 10000),
        samples=rows,
        axes={"fast": [2.0, 3.0], "slow": [5.0, 6.0]},
        train=16,
        test=8,
        embargo_ms=6,
        blocks=4,
        independent_trials=4,
    )


def test_walk_forward_is_left_only_purged_with_embargo():
    rows = panel()
    folds = list(walk_forward(rows, 16, 8, 6))
    assert len(folds) == 8
    for train, test in folds:
        assert len(train) == 14
        assert max(rows[i].label_available_ms for i in train) + 6 < rows[test[0]].decision_ms
        assert max(train) < min(test)


def test_future_features_and_duplicate_times_rejected():
    rows = panel()
    with pytest.raises(ValueError):
        spec([rows[0], *rows])
    with pytest.raises(ValueError):
        Sample(decision_ms=1, features_available_ms=2, label_available_ms=3, net_returns=[0.1, 0.2])


def test_future_labels_do_not_change_prior_folds():
    rows = panel()
    cut = rows[63].label_available_ms
    assert evaluate(spec(rows, asof=cut)) == evaluate(spec(rows[:64], asof=cut))
    altered = rows.copy()
    altered[16] = rows[16].model_copy(update={"net_returns": [0.9, -0.2, -0.2, -0.2]})
    base = evaluate(spec(rows))
    assert base["folds"][0]["choice"] == evaluate(spec(altered))["folds"][0]["choice"]
    assert base["oos_count"] == 64 and base["dsr"] <= base["psr"]
    assert "OVERLAPPING_OUTCOMES" in base["reasons"] and base["challenger"] != "PASS"
    assert base == evaluate(spec(rows))


def test_psr_and_dsr_against_reference_values():
    assert psr([-1.0, 1.0, -1.0, 1.0]) == 0.5
    assert expected_max([-1.0, 0.0, 1.0], 10) == pytest.approx(1.5746, abs=0.001)
    with pytest.raises(ValueError):
        psr([0.0] * 12)


def test_cscv_always_inverts_or_preserves_ranks():
    x = np.array([1.0, 2.0, 3.0, 4.0])
    good = np.column_stack((x, -x))
    assert pbo(np.vstack([good] * 4), 4) == 0
    # Each training winner loses on the complementary blocks.
    assert pbo(np.vstack([good, good, good, -good * 10]), 4) == 1
    with pytest.raises(ValueError):
        pbo(good, 4)


def test_surface_excludes_isolated_peak_and_diagonals():
    axes = {"x": [1, 2, 3], "y": [1, 2, 3]}
    stable = find_stability([9, 9, 0, 9, 9, 0, 0, 0, 10], axes, 0.9)
    assert len(stable["plateau"]) == 4 and stable["center"] == {"x": 1, "y": 1}
    assert not find_stability([9, 0, 0, 0, 10, 0, 0, 0, 9], axes, 0.9)["plateau"]
    assert not find_stability([-1] * 9, axes, 0.9)["plateau"]


def test_3d_grid_and_degenerate_trials():
    axes = {"x": [1, 2], "y": [1, 2], "z": [1, 2]}
    assert len(find_stability([1] * 8, axes, 0.95)["plateau"]) == 8
    rows = [x.model_copy(update={"net_returns": [0.0] * 4}) for x in panel()]
    with pytest.raises(ValueError):
        evaluate(spec(rows))


def test_helix_transport_and_axis_order(monkeypatch):
    from fastapi.testclient import TestClient

    from veto_intelligence.quant_v3.api import app

    monkeypatch.setenv("VETO_QUANT_INTERNAL_TOKEN", "q" * 32)
    data = spec(panel()).model_dump(mode="json")
    client = TestClient(app)
    response = client.post("/v3/helix", json=data, headers={"Authorization": "Bearer " + "q" * 32})
    assert response.status_code == 200
    assert response.json()["data"] == evaluate(spec(panel()))
    data["axes"] = dict(reversed(data["axes"].items()))
    denied = client.post("/v3/helix", json=data, headers={"Authorization": "Bearer " + "q" * 32})
    assert denied.status_code == 422 and "data" not in denied.json()


@pytest.mark.parametrize("direction,expected", [(1, "PASS"), (-1, "REJECT")])
def test_challenger_policy_for_control_panels(direction, expected):
    rows = panel(176)
    rng = np.random.default_rng(234)
    noise = rng.normal(0, 0.001, 176)
    samples = [
        r.model_copy(
            update={
                "label_available_ms": r.decision_ms + 5,
                "net_returns": [
                    float(noise[i] + direction * 0.002 + delta + rng.normal(0, 0.000001))
                    for delta in [0, 0.00001, 0.00002, 0.00003]
                ],
            }
        )
        for i, r in enumerate(rows)
    ]
    assert evaluate(spec(samples))["challenger"] == expected


def test_copies_of_one_trial_cannot_pass():
    samples = [
        r.model_copy(update={"net_returns": [r.net_returns[0] + 0.001 * j for j in range(4)]})
        for r in panel()
    ]
    assert "TRIAL_COUNT_EXCEEDS_RANK" in evaluate(spec(samples))["reasons"]


@pytest.mark.parametrize(
    "axes",
    [
        {"slow": [5.0, 6.0, 7.0], "fast": [2.0, 3.0]},
        {"fast": [2.0, 3.0], "vol": [4.0, 5.0], "slow": [5.0, 6.0, 7.0]},
    ],
)
def test_asymmetric_axes_do_not_silently_relabel_return_columns(axes):
    request = spec(panel()).model_dump()
    request["axes"] = axes
    n = int(np.prod([len(axis) for axis in axes.values()]))
    for row in request["samples"]:
        row["net_returns"] = [row["net_returns"][0] + i * 0.001 for i in range(n)]
    with pytest.raises(ValueError, match="lexicographic"):
        Experiment(**request)
    request["axes"] = dict(sorted(axes.items()))
    result = evaluate(Experiment(**request))
    cells = result["surface"]["cells"]
    assert cells[-1]["parameters"] == {k: v[-1] for k, v in axes.items()}
    assert cells[1]["parameters"] == {k: v[int(k == max(axes))] for k, v in axes.items()}
    assert cells[-1]["score"] == result["surface"]["peak"]


def test_long_outcome_covers_multiple_later_decisions_and_excludes_exact_boundary():
    rows = [r.model_copy(update={"label_available_ms": r.decision_ms + 5}) for r in panel()]
    assert evaluate(spec(rows))["overlapping_decisions"] == 0
    # The short labels at indices 1 and 2 expire before their next decisions.
    rows[0] = rows[0].model_copy(update={"label_available_ms": rows[4].decision_ms})
    result = evaluate(spec(rows))
    assert result["overlapping_decisions"] == 3
    assert result["reasons"].count("OVERLAPPING_OUTCOMES") == 1
    assert result["challenger"] != "PASS"


@pytest.mark.parametrize("benchmark", [0.0, 0.12])
def test_psr_uses_one_sample_scale_for_sharpe_and_higher_moments(benchmark):
    from math import sqrt
    from statistics import NormalDist, mean, stdev

    values = [-0.05, -0.01, 0.003, 0.09, 0.18]
    m, sd = mean(values), stdev(values)
    sr = m / sd
    z = [(v - m) / sd for v in values]
    variance = 1 - mean(v**3 for v in z) * sr + (mean(v**4 for v in z) - 1) * sr**2 / 4
    expected = NormalDist().cdf((sr - benchmark) * sqrt((len(values) - 1) / variance))
    assert psr(values, benchmark) == pytest.approx(expected, abs=1e-14)
