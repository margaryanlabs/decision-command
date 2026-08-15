from decimal import Decimal

from veto_intelligence.cross_asset_residual_distribution import (
    ResidualMoveSample,
    assess_residual_edge,
    fit_residual_move_distribution,
)


def samples(values, continued=True, reversed=False):
    return [ResidualMoveSample(Decimal(str(v)), continued, reversed) for v in values]


def test_robust_residual_distribution_survives_costs_and_tail():
    dist = fit_residual_move_distribution(
        "BTC", "ETH",
        samples([4, 5, 6, 7, 8, 5, 6, 7, 5, 6] * 3),
    )
    assessment = assess_residual_edge(dist, execution_cost_bps=Decimal("1"))
    assert assessment.state == "ROBUST"
    assert assessment.net_p50_bps > 0
    assert assessment.size_multiplier > 0


def test_negative_net_median_is_adverse():
    dist = fit_residual_move_distribution(
        "BTC", "ETH",
        samples([0.5, 0.8, 1.0, 1.2, 0.4] * 5),
    )
    assessment = assess_residual_edge(dist, execution_cost_bps=Decimal("1.5"))
    assert assessment.state == "ADVERSE"
    assert assessment.size_multiplier == 0


def test_high_reversal_probability_blocks_even_positive_median():
    raw = []
    for i in range(24):
        raw.append(ResidualMoveSample(Decimal("4"), continued=i < 10, reversed=i >= 10))
    dist = fit_residual_move_distribution("BTC", "ETH", raw)
    assessment = assess_residual_edge(dist, execution_cost_bps=Decimal("1"))
    assert assessment.state == "ADVERSE"


def test_thin_left_tail_only_allows_small_shadow_size():
    values = [-8, -6, -4, 3, 4, 5, 6, 7, 8, 9] * 3
    dist = fit_residual_move_distribution("BTC", "ETH", samples(values))
    assessment = assess_residual_edge(dist, execution_cost_bps=Decimal("1"))
    assert assessment.state in {"THIN", "ROBUST"}
    if assessment.state == "THIN":
        assert assessment.size_multiplier <= Decimal("0.25")


def test_small_sample_is_insufficient():
    dist = fit_residual_move_distribution("BTC", "ETH", samples([3, 4, 5, 6]))
    assessment = assess_residual_edge(dist, execution_cost_bps=Decimal("1"))
    assert assessment.state == "INSUFFICIENT"
    assert assessment.size_multiplier == 0
