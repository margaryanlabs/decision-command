from veto_intelligence.live_regime_publisher import _dict_row, _json_value


def test_regime_publisher_normalizes_mapping_rows():
    row = _dict_row({"primary_regime": "TREND", "confidence": 83})
    assert row["primary_regime"] == "TREND"
    assert row["confidence"] == 83


def test_regime_publisher_decodes_json_without_fabricating_fallback():
    assert _json_value('{"TREND":72,"RANGE":28}', {}) == {"TREND": 72, "RANGE": 28}
    assert _json_value("not-json", {}) == {}
