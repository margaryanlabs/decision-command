from veto_intelligence.chatgpt_opportunities import rank_opportunity


def test_clean_enter_can_rank_as_watch():
    result = rank_opportunity({
        "symbol": "BTC",
        "direction": "long",
        "action": "ENTER",
        "score": 82,
        "confidence": 80,
        "evidence_coverage": 90,
        "net_edge_bps": 45,
        "required_edge_bps": 20,
        "hard_vetoes": [],
        "review_reasons": [],
        "reevaluate_when": [],
    })
    assert result["scanner_label"] in {"TOP_WATCH", "WATCH"}
    assert result["priority_score"] >= 70


def test_hard_veto_is_never_promoted():
    result = rank_opportunity({
        "symbol": "SOL",
        "direction": "long",
        "action": "ENTER",
        "score": 99,
        "confidence": 99,
        "evidence_coverage": 99,
        "net_edge_bps": 100,
        "required_edge_bps": 10,
        "hard_vetoes": ["EVENT_RISK"],
        "review_reasons": [],
        "reevaluate_when": ["event window closes"],
    })
    assert result["scanner_label"] == "VETO"
    assert result["priority_score"] <= 20


def test_wait_is_first_class_no_trade_state():
    result = rank_opportunity({
        "symbol": "XAU",
        "direction": "short",
        "action": "WAIT",
        "score": 88,
        "confidence": 90,
        "evidence_coverage": 90,
        "net_edge_bps": 60,
        "required_edge_bps": 20,
        "hard_vetoes": [],
        "review_reasons": ["macro conflict"],
        "reevaluate_when": ["macro conflict resolves"],
    })
    assert result["scanner_label"] == "WAIT"
    assert result["priority_score"] <= 55
