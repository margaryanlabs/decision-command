from veto_intelligence.chatgpt_counterfactual import build_counterfactual


def test_counterfactual_uses_only_persisted_conditions():
    result = build_counterfactual({
        "decision_id": "d1",
        "instrument_id": "BTC-USD",
        "decision": "WAIT",
        "confidence": 78.0,
        "reconsideration_conditions": [
            {
                "condition_id": "c1",
                "metric": "funding_z",
                "operator": "<",
                "threshold": 1.0,
                "current_value": 2.4,
                "description": "Funding normalizes",
                "source": "derivatives",
                "calculation_version": "v1",
            }
        ],
    })
    assert result["status"] == "OBSERVED"
    assert result["current_decision"] == "WAIT"
    assert result["conditions"][0]["threshold"] == 1.0
    assert "guarantee" in result["semantics"].lower()


def test_counterfactual_fails_closed_without_conditions():
    result = build_counterfactual({
        "decision_id": "d2",
        "decision": "VETO",
        "reconsideration_conditions": [],
    })
    assert result["status"] == "INSUFFICIENT_EVIDENCE"
    assert result["conditions"] == []
