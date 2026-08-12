from veto_intelligence.safety import SafetyScore
from veto_intelligence.tactical import build_tactical_signal


def safety(verdict="CLEAN", score=82):
    return SafetyScore(score, 10, 10, 10, 10, 10, 10, 10, verdict, [], [])


def test_veto_never_emits_entry_action():
    f = {"order_flow_imbalance": .9, "microprice_edge_bps": 4, "depth_imbalance": .8}
    signal = build_tactical_signal(f, safety("VETO", 20))
    assert signal.action == "SKIP"
    assert signal.confidence <= .79


def test_aligned_clean_flow_is_observable_not_buy_signal():
    f = {
        "order_flow_imbalance": .8,
        "microprice_edge_bps": 3,
        "depth_imbalance": .7,
        "return_bps": 4,
        "data_quality_score": 100,
        "data_quality_status": "GOOD",
    }
    signal = build_tactical_signal(f, safety())
    assert signal.bias == "LONG_LEAN"
    assert signal.action in {"SETUP_OBSERVABLE", "WATCH"}
    assert "BUY" not in signal.action and "SELL" not in signal.action


def test_divergence_blocks_chasing():
    f = {
        "order_flow_imbalance": -.8,
        "microprice_edge_bps": -1,
        "depth_imbalance": -.2,
        "return_bps": 5,
        "cvd_price_divergence": .8,
        "data_quality_score": 100,
        "data_quality_status": "GOOD",
    }
    signal = build_tactical_signal(f, safety("CAUTION", 62))
    assert signal.action == "DO_NOT_CHASE"
