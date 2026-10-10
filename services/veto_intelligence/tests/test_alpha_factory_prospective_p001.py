"""P001 genuine pre-label research gate, no financial execution."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest

from veto_intelligence.alpha_factory_prospective_p001 import (
    PROTOCOL, evaluate_locked, frozen_integrity, MIN_MATURITY,
)

CAPTURE = datetime(2026,10,10,18,15,59,tzinfo=timezone.utc)
SHA = "a"*64


def fixture(*, labels=True):
    frozen, current = [], []
    moves = [Decimal("2"),Decimal("-4"),Decimal("5"),Decimal("-1")]
    for event in range(4):
        event_ts=CAPTURE-timedelta(seconds=40-event)
        created=event_ts+timedelta(seconds=1)
        for side_idx,side in enumerate(("long","short")):
            sample_id=1000+event*2+side_idx
            available = event != 2
            prediction = (
                [Decimal("3"),Decimal("1")] if event == 0 else
                [Decimal("1"),Decimal("2")] if event == 1 else
                [None,None] if event == 2 else
                [Decimal("1"),Decimal("1")]
            )[side_idx]
            f = {
                "replay_id":sample_id,"symbol":f"SYM{event}","event_ts":event_ts.isoformat(),
                "created_at":created.isoformat(),
                "candidate_direction":side,"observed_decision":"WAIT",
                "score":Decimal("45.2") if False else 45.2,
                "confidence":0.41,"estimated_cost_bps":0.5,
                "forecast_available":available,
                "forecast_directional_bps":float(prediction) if prediction is not None else None,
                "required_edge_bps":"5.2",
                "methodology":"empirical-admission-edge-v2",
                "training_version":"admission-v0.3-empirical-edge",
                "future_label_at_capture":"UNRESOLVED",
            }
            evidence={
                "candidate_direction":side,
                "edge_forecast":{
                    "available":available,
                    "directional_edge_bps":float(prediction) if prediction is not None else None,
                    "methodology_version":"empirical-admission-edge-v2",
                    "training_model_version":"admission-v0.3-empirical-edge",
                },
                "required_edge_bps":"5.2",
            }
            r = {
                "id":sample_id,"symbol":f["symbol"],"event_ts":event_ts,
                "created_at":created,"decision":"WAIT","score":Decimal("45.2"),
                "confidence":Decimal("0.41"),"estimated_cost_bps":Decimal("0.5"),
                "forward_return_bps":moves[event] if labels else None,
                "resolved_at":CAPTURE+timedelta(minutes=6) if labels else None,
                "evidence":evidence,
            }
            frozen.append(f)
            current.append(r)
    return frozen,current


def evaluate(f,rows,time):
    return evaluate_locked(f,rows,capture_time=CAPTURE,evaluation_time=time,
                           reference_hash=SHA,manifest_hash="b"*64)


def test_prelabel_reference_is_eight_candidates_for_four_unique_market_events():
    snapshots,rows=fixture(labels=False)
    assert len(frozen_integrity(snapshots,rows,CAPTURE))==8
    result=evaluate(snapshots,rows,CAPTURE+timedelta(seconds=20))
    assert result["status"]=="PENDING_MATURITY"
    assert result["eligible"] is False
    assert result["unique_event_pairs"]==4


def test_unmatured_source_labels_never_invent_outcomes():
    snapshots,rows=fixture(labels=False)
    res=evaluate(snapshots,rows,CAPTURE+timedelta(minutes=8))
    assert res["status"]=="PENDING_LABELS"
    assert res["matured_labeled_rows"]==0
    assert res["eligible"] is False


def test_prospective_reconciliation_is_bounded_and_non_authoritative():
    snapshots,rows=fixture(labels=True)
    res=evaluate(snapshots,rows,CAPTURE+timedelta(minutes=8))
    assert res["status"]=="READY_FOR_PRIVATE_RECEIPT"
    assert res["eligible"] is True
    p=res["payload"]
    assert p["protocol"]==PROTOCOL
    assert p["outcomes_were_unresolved_when_frozen"] is True
    assert p["source_unchanged"] is True
    assert p["resolved_labels_after_capture"]==8
    assert p["unique_symbol_event_pairs"]==4
    assert p["selected_observed_pairs"]==2
    assert p["chosen_long"]==1
    assert p["chosen_short"]==1
    assert p["abstentions"]==2
    assert p["hypothetical_selected_mean_after_assumed_cost_bps"]==2.5
    assert p["fixed_long_mean_after_assumed_cost_bps"]==0.0
    assert p["fixed_short_mean_after_assumed_cost_bps"]==-1.0
    assert p["actual_trading_fills"]==0
    assert p["trading_permission"]=="NONE"
    assert p["alpha_validated"] is False
    assert p["training_cache_attested_point_in_time"] is False


@pytest.mark.parametrize("field,value",[
    ("score",Decimal("99")),
    ("created_at",CAPTURE+timedelta(seconds=5)),
    ("decision","ENTER_LONG"),
    ("estimated_cost_bps",Decimal("0.1")),
])
def test_any_mutated_source_prediction_fails_closed(field,value):
    f,rows=fixture()
    rows[0][field]=value
    with pytest.raises(ValueError):
        evaluate(f,rows,CAPTURE+timedelta(minutes=8))


def test_mispaired_future_return_never_passes_for_same_market_event():
    f,rows=fixture()
    rows[1]["forward_return_bps"]=Decimal("3")
    with pytest.raises(ValueError,match="labels disagree"):
        evaluate(f,rows,CAPTURE+timedelta(minutes=8))


def test_label_timestamp_cannot_precede_capture():
    f,rows=fixture()
    rows[2]["resolved_at"]=CAPTURE-timedelta(seconds=2)
    with pytest.raises(ValueError,match="before reference capture"):
        evaluate(f,rows,CAPTURE+timedelta(minutes=8))


def test_malformed_or_missing_rows_are_refused():
    f,rows=fixture()
    with pytest.raises(ValueError):
        evaluate(f,rows[:-1],CAPTURE+timedelta(minutes=8))
    f2=list(f)
    f2[-1]=dict(f2[-2])
    with pytest.raises(ValueError):
        evaluate(f2,rows,CAPTURE+timedelta(minutes=8))


def test_nonfinite_future_label_is_rejected():
    f,rows=fixture()
    rows[0]["forward_return_bps"]=float("nan")
    with pytest.raises(ValueError):
        evaluate(f,rows,CAPTURE+timedelta(minutes=8))
