from veto_intelligence.chatgpt_similarity import _numeric_mapping, _top_driver_overlap


def test_numeric_mapping_ignores_non_numeric_values() -> None:
    assert _numeric_mapping({"a": 1, "b": "2.5", "c": None, "d": "x"}) == {"a": 1.0, "b": 2.5}


def test_top_driver_overlap_is_bounded_and_explainable() -> None:
    rows = _top_driver_overlap(
        {"funding_z": 0.2, "order_flow": 0.8, "volatility": 1.0},
        {"funding_z": 0.25, "order_flow": 0.7, "volatility": -1.0},
    )
    assert rows
    assert rows[0]["metric"] in {"funding_z", "order_flow"}
    assert all(0.0 <= float(row["closeness"]) <= 1.0 for row in rows)
