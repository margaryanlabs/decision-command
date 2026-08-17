from decimal import Decimal
from veto_intelligence.cross_asset_compensation_verification import CompensationActionStatus, verify_compensation_execution


def action(aid, kind, req, filled, ack, prov=None, venue="Binance"):
    return CompensationActionStatus(aid, kind, venue, Decimal(req), Decimal(filled), ack, prov or f"p-{aid}")


def test_recovered_requires_confirmed_cancel_reduce_and_target_exposure():
    r = verify_compensation_execution(target_exposure=Decimal("100"), actual_exposure=Decimal("100"), actions=[action("c1","CANCEL","0","0","CONFIRMED"), action("r1","REDUCE_ONLY","10","10","CONFIRMED")], orphan_order_ids=[])
    assert r.state == "RECOVERED"


def test_pending_reduce_fill_does_not_close_saga():
    r = verify_compensation_execution(target_exposure=Decimal("100"), actual_exposure=Decimal("105"), actions=[action("r1","REDUCE_ONLY","10","5","CONFIRMED")], orphan_order_ids=[])
    assert r.state == "PENDING"


def test_cancel_without_venue_ack_is_pending():
    r = verify_compensation_execution(target_exposure=Decimal("100"), actual_exposure=Decimal("100"), actions=[action("c1","CANCEL","0","0","PENDING")], orphan_order_ids=[])
    assert r.state == "PENDING"


def test_orphan_orders_force_hold():
    r = verify_compensation_execution(target_exposure=Decimal("100"), actual_exposure=Decimal("100"), actions=[], orphan_order_ids=["o1"])
    assert r.state == "HOLD"


def test_exposure_above_tolerance_stays_hold_even_after_confirmed_actions():
    r = verify_compensation_execution(target_exposure=Decimal("100"), actual_exposure=Decimal("101"), actions=[action("r1","REDUCE_ONLY","10","10","CONFIRMED")], orphan_order_ids=[])
    assert r.state == "HOLD"


def test_bad_account_position_provenance_blocks():
    r = verify_compensation_execution(target_exposure=Decimal("100"), actual_exposure=Decimal("100"), actions=[], orphan_order_ids=[], account_position_provenance_valid=False)
    assert r.state == "BLOCKED"


def test_duplicate_action_provenance_blocks():
    r = verify_compensation_execution(target_exposure=Decimal("100"), actual_exposure=Decimal("100"), actions=[action("a","CANCEL","0","0","CONFIRMED",prov="same"), action("b","CANCEL","0","0","CONFIRMED",prov="same")], orphan_order_ids=[])
    assert r.state == "BLOCKED"
