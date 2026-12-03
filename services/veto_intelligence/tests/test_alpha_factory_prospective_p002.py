"""P002 six-hour independent-episode research: deterministic slots and fail-closed proofs."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest

from veto_intelligence.alpha_factory_prospective_p002 import (
    ANCHOR, PROTOCOL, expected_slot, assess_reference,
)

REF_HASH = "a"*64
CAPTURE = ANCHOR+timedelta(minutes=49,seconds=36)
EVT = CAPTURE-timedelta(seconds=1)
CREATED = EVT+timedelta(milliseconds=200)


def reference(slot=ANCHOR, *, sides=("long","short"), forecasts=(True,True),
              predictions=(1.1,1.4)):
    frozen=[]
    source=[]
    for i,side in enumerate(sides):
        fid=100+i
        one={
            "replay_id":fid,"symbol":"BTC","event_ts":EVT.isoformat(),
            "created_at":CREATED.isoformat(),
            "candidate_direction":side,
            "observed_decision":"WAIT",
            "score":46.12,"confidence":0.428,
            "estimated_cost_bps":Decimal("0.7"),
            "forecast_available":forecasts[i],
            "forecast_directional_bps":predictions[i],
            "required_edge_bps":"5.3",
            "methodology":"empirical-admission-edge-v2",
            "training_version":"admission-v0.3-empirical-edge",
            "forward_label_at_capture":"UNRESOLVED",
        }
        frozen.append(one)
        source.append({
            "id":fid,"symbol":"BTC","event_ts":EVT,"created_at":CREATED,
            "decision":"WAIT","score":Decimal("46.12"),
            "confidence":Decimal("0.428"),"estimated_cost_bps":Decimal("0.7"),
            "forward_return_bps":Decimal("4.2"),
            "resolved_at":CAPTURE+timedelta(minutes=11),
            "evidence":{
                "candidate_direction":side,"required_edge_bps":"5.3",
                "edge_forecast":{
                    "available":forecasts[i],
                    "directional_edge_bps":predictions[i],
                    "methodology_version":"empirical-admission-edge-v2",
                    "training_model_version":"admission-v0.3-empirical-edge",
                },
            }
        })
    payload={
        "protocol":PROTOCOL,"research_only":True,
        "training_attested":False,"execution_authority":"NONE",
        "slot_start_utc":slot.isoformat(),"slot_index":0,
        "deterministic_symbol":"BTC","captured_at":CAPTURE.isoformat(),
        "sample_rows":2,"unique_symbol_times":1,
        "frozen":frozen,
    }
    return payload,source


def check(payload,src,age_minutes=15):
    return assess_reference(payload,CAPTURE+timedelta(milliseconds=500),src,
                            CAPTURE+timedelta(minutes=age_minutes),REF_HASH)


def test_utc_six_hour_windows_are_non_overlapping_and_asset_rotation_is_fixed():
    assert expected_slot(ANCHOR) == (ANCHOR,0,"BTC")
    assert expected_slot(ANCHOR+timedelta(hours=5,minutes=59))[2] == "BTC"
    assert expected_slot(ANCHOR+timedelta(hours=6)) == (ANCHOR+timedelta(hours=6),1,"ETH")
    assert expected_slot(ANCHOR+timedelta(hours=12))[2] == "SOL"
    assert expected_slot(ANCHOR+timedelta(hours=60))[2] == "BTC"
    with pytest.raises(ValueError):
        expected_slot(ANCHOR-timedelta(seconds=1))
    with pytest.raises(ValueError):
        expected_slot(datetime(2026,10,10,18))


def test_source_future_labels_can_be_captured_before_maturity_but_not_reported():
    p,s=reference()
    for row in s:
        row["resolved_at"]=None
        row["forward_return_bps"]=None
    pending=check(p,s,age_minutes=5)
    assert pending["status"]=="PENDING_MATURITY"
    assert pending["resolved_source_rows"]==0
    assert pending["execution_authority"]=="NONE"


def test_matured_status_refuses_labels_with_a_timestamp_later_than_current_evaluation():
    p,s=reference()
    with pytest.raises(ValueError,match="Future label cannot be visible"):
        check(p,s,age_minutes=10)


def test_missing_future_labels_remain_pending_not_fabricated():
    p,s=reference()
    s[0]["forward_return_bps"]=None
    s[0]["resolved_at"]=None
    pending=check(p,s)
    assert pending["status"]=="PENDING_LABELS"
    assert pending["resolved_source_rows"]==1


def test_realized_source_labels_are_descriptive_counterfactuals_not_execution():
    p,s=reference()
    result=check(p,s)
    assert result["status"]=="READY_FOR_IMMUTABLE_OUTCOME"
    assert result["selected_direction"]=="SHORT"
    assert result["selected_modelled_after_assumed_cost_bps"]==-4.9
    assert result["fixed_long_modelled_after_assumed_cost_bps"]==3.5
    assert result["fixed_short_modelled_after_assumed_cost_bps"]==-4.9
    assert result["positive_selected_event"] is False
    assert result["actual_trading_fills"]==0
    assert result["no_statistical_alpha_claim"] is True
    assert result["point_in_time_training_attested"] is False


def test_unavailable_forecast_or_tied_direction_abstains():
    p,s=reference(forecasts=(True,False),predictions=(1.1,None))
    outcome=check(p,s)
    assert outcome["selected_direction"]=="ABSTAIN"
    assert outcome["selected_modelled_after_assumed_cost_bps"] is None
    p,s=reference(predictions=(1.4,1.4))
    assert check(p,s)["selected_direction"]=="ABSTAIN"


@pytest.mark.parametrize("mutation",[
    ("score",Decimal("77")),
    ("confidence",Decimal("0.99")),
    ("estimated_cost_bps",Decimal("2.0")),
    ("decision","ENTER_LONG"),
    ("symbol","ETH"),
    ("created_at",CAPTURE+timedelta(seconds=3)),
    ("event_ts",CAPTURE+timedelta(seconds=2)),
])
def test_original_source_must_match_source_locked_before_labels(mutation):
    p,s=reference()
    s[0][mutation[0]]=mutation[1]
    with pytest.raises(ValueError):
        check(p,s)


def test_resolved_label_cannot_be_backdated_or_inconsistent():
    p,s=reference()
    s[0]["resolved_at"]=CAPTURE-timedelta(seconds=1)
    with pytest.raises(ValueError,match="Lookahead"):
        check(p,s)
    p,s=reference()
    s[1]["forward_return_bps"]=Decimal("8")
    with pytest.raises(ValueError,match="labels disagree"):
        check(p,s)


def test_integrity_rejects_wrong_symbol_future_slot_and_duplicate_source_ids():
    p,s=reference()
    p["slot_index"]=1
    with pytest.raises(ValueError,match="rotation"):
        check(p,s)
    p,s=reference()
    p["deterministic_symbol"]="ETH"
    with pytest.raises(ValueError,match="rotation"):
        check(p,s)
    p,s=reference()
    s[1]["id"]=s[0]["id"]
    with pytest.raises(ValueError,match="Duplicate"):
        check(p,s)
    p,s=reference()
    p["captured_at"]=(ANCHOR+timedelta(hours=2)).isoformat()
    with pytest.raises(ValueError,match="one-hour slot"):
        check(p,s)


def test_missing_source_missing_manifest_or_changed_training_fails_closed():
    p,s=reference()
    with pytest.raises(ValueError):
        check(p,s[:1])
    p,s=reference()
    p["frozen"].pop()
    with pytest.raises(ValueError):
        check(p,s)
    p,s=reference()
    s[0]["evidence"]["edge_forecast"]["training_model_version"]="unknown"
    with pytest.raises(ValueError,match="differs"):
        check(p,s)
