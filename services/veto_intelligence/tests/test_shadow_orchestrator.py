from datetime import datetime, timezone
from decimal import Decimal

from veto_intelligence.shadow_orchestrator import ShadowOrchestrator


def _orchestrator():
    return ShadowOrchestrator(
        pool=None,session_id="00000000-0000-0000-0000-000000000001",exchange="binance",
        book_provider=None,price_path_provider=None,taker_fee_bps=Decimal("4"),
    )


def test_row_mapping_long_scalp_and_rr():
    row={
        "decision_id":"00000000-0000-0000-0000-000000000002",
        "instrument_id":"BTCUSDT","direction":"LONG","entry":100,"stop":99,"target":103,
        "position_size":2,"account_size":100,"horizon":"5m","strategy_tag":"scalp_breakout",
        "confidence":"0.82","expected_value":{"expected_move_bps":"35","net_edge_bps":"20"},
        "regime_probabilities":{"EXPANSION":0.8,"RANGE":0.2},"created_at":datetime.now(timezone.utc),
    }
    d=_orchestrator()._row_to_decision(row)
    assert d.side=="BUY"
    assert d.strategy_mode=="SCALP"
    assert d.risk_reward==Decimal("3")
    assert d.leverage==Decimal("2")
    assert d.expected_net_edge_bps==Decimal("20")


def test_row_mapping_short_intraday():
    row={
        "decision_id":"00000000-0000-0000-0000-000000000003",
        "instrument_id":"ETHUSDT","direction":"SHORT","entry":100,"stop":102,"target":96,
        "position_size":1,"account_size":50,"horizon":"1h","strategy_tag":"trend",
        "confidence":"0.7","expected_value":{},"regime_probabilities":{},"created_at":datetime.now(timezone.utc),
    }
    d=_orchestrator()._row_to_decision(row)
    assert d.side=="SELL"
    assert d.strategy_mode=="INTRADAY"
    assert d.risk_reward==Decimal("2")
