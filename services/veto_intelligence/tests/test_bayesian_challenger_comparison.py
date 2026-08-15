from decimal import Decimal

from veto_intelligence.bayesian_challenger_comparison import PairedShadowEpisode, compare_challenger


def test_insufficient_pairs_do_not_promote():
    result = compare_challenger([PairedShadowEpisode(Decimal("0"), Decimal("2")) for _ in range(10)])
    assert result.decision == "INSUFFICIENT"


def test_consistently_worse_challenger_is_rejected():
    eps = [PairedShadowEpisode(Decimal("2"), Decimal("-1")) for _ in range(50)]
    result = compare_challenger(eps)
    assert result.decision == "REJECT"


def test_clear_material_improvement_can_promote_in_shadow_only():
    eps = [PairedShadowEpisode(Decimal("0"), Decimal("2")) for _ in range(60)]
    result = compare_challenger(eps)
    assert result.decision == "PROMOTE_SHADOW"
    assert result.posterior_prob_better > Decimal("0.95")


def test_small_edge_stays_watch_even_if_positive():
    eps = [PairedShadowEpisode(Decimal("0"), Decimal("0.2")) for _ in range(60)]
    result = compare_challenger(eps)
    assert result.decision == "WATCH"
