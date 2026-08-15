from decimal import Decimal

from veto_intelligence.cross_asset_mutation_attribution import (
    AblationCoalitionResult,
    assess_mutation_attribution,
)


def c(dims, edge, n=40):
    return AblationCoalitionResult(tuple(dims), Decimal(edge), n)


def test_exact_two_component_shapley_attributes_incremental_edge():
    assessment = assess_mutation_attribution(
        ("ENTRY", "STOP"),
        [
            c((), "0"),
            c(("ENTRY",), "3"),
            c(("STOP",), "1"),
            c(("ENTRY", "STOP"), "5"),
        ],
    )
    assert assessment.state == "COMPLETE"
    by_dim = {x.dimension: x for x in assessment.components}
    assert by_dim["ENTRY"].shapley_edge_bps == Decimal("3.5")
    assert by_dim["STOP"].shapley_edge_bps == Decimal("1.5")
    assert by_dim["ENTRY"].inherit_recommended is True
    assert by_dim["STOP"].inherit_recommended is True


def test_negative_component_is_not_recommended_for_inheritance():
    assessment = assess_mutation_attribution(
        ("ENTRY", "STOP"),
        [
            c((), "0"),
            c(("ENTRY",), "4"),
            c(("STOP",), "-1"),
            c(("ENTRY", "STOP"), "3"),
        ],
    )
    assert assessment.state == "COMPLETE"
    by_dim = {x.dimension: x for x in assessment.components}
    assert by_dim["ENTRY"].inherit_recommended is True
    assert by_dim["STOP"].inherit_recommended is False


def test_missing_coalition_fails_closed():
    assessment = assess_mutation_attribution(
        ("ENTRY", "STOP"),
        [c((), "0"), c(("ENTRY",), "3"), c(("ENTRY", "STOP"), "5")],
    )
    assert assessment.state == "INSUFFICIENT"


def test_duplicate_coalition_is_confounding():
    assessment = assess_mutation_attribution(
        ("ENTRY", "STOP"),
        [
            c((), "0"), c((), "0.1"), c(("ENTRY",), "3"), c(("STOP",), "1"), c(("ENTRY", "STOP"), "5")
        ],
    )
    assert assessment.state == "CONFOUNDED"


def test_thin_ablation_sample_is_insufficient():
    assessment = assess_mutation_attribution(
        ("ENTRY", "STOP"),
        [c((), "0"), c(("ENTRY",), "3", 10), c(("STOP",), "1"), c(("ENTRY", "STOP"), "5")],
    )
    assert assessment.state == "INSUFFICIENT"
