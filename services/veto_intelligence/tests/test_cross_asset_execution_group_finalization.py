from decimal import Decimal

from veto_intelligence.cross_asset_execution_group_finalization import FinalFill, finalize_execution_group, should_accept_late_event


def fill(fid="f1", venue="Binance", notional="100", fee="1", pnl="5", prov=None):
    return FinalFill(fid, venue, Decimal(notional), Decimal(fee), Decimal(pnl), prov or f"p-{fid}")


def test_recovered_group_finalizes_with_stable_hash():
    kwargs = dict(execution_group_id="g1", verification_state="RECOVERED", fills=[fill()], unresolved_order_ids=[], account_exposure=Decimal("100"), target_exposure=Decimal("100"), account_provenance_hash="acct1")
    a = finalize_execution_group(**kwargs)
    b = finalize_execution_group(**kwargs)
    assert a.state == "FINALIZED"
    assert a.closure_hash == b.closure_hash
    assert a.total_realized_pnl == Decimal("5")


def test_unrecovered_group_cannot_finalize():
    r = finalize_execution_group(execution_group_id="g1", verification_state="PENDING", fills=[fill()], unresolved_order_ids=[], account_exposure=Decimal("100"), target_exposure=Decimal("100"), account_provenance_hash="acct1")
    assert r.state == "PENDING"


def test_orphan_orders_prevent_closure():
    r = finalize_execution_group(execution_group_id="g1", verification_state="RECOVERED", fills=[fill()], unresolved_order_ids=["o1"], account_exposure=Decimal("100"), target_exposure=Decimal("100"), account_provenance_hash="acct1")
    assert r.state == "PENDING"


def test_duplicate_fill_provenance_blocks():
    r = finalize_execution_group(execution_group_id="g1", verification_state="RECOVERED", fills=[fill("f1", prov="same"), fill("f2", prov="same")], unresolved_order_ids=[], account_exposure=Decimal("100"), target_exposure=Decimal("100"), account_provenance_hash="acct1")
    assert r.state == "BLOCKED"


def test_finalized_group_rejects_late_events():
    assert should_accept_late_event(group_finalized=True, event_execution_group_id="g1", execution_group_id="g1") is False
    assert should_accept_late_event(group_finalized=False, event_execution_group_id="g1", execution_group_id="g1") is True


def test_already_finalized_is_terminal():
    r = finalize_execution_group(execution_group_id="g1", verification_state="RECOVERED", fills=[fill()], unresolved_order_ids=[], account_exposure=Decimal("100"), target_exposure=Decimal("100"), account_provenance_hash="acct1", already_finalized=True)
    assert r.state == "FINALIZED"
