from services.veto_intelligence.veto_intelligence.execution_router import route_execution
from services.veto_intelligence.veto_intelligence.venue_context import VenueContext


def venue(name: str, bid: float, ask: float, *, health=100.0, status="HEALTHY", oi=1_000_000_000.0):
    return VenueContext(name,"BTC",bid,ask,(bid+ask)/2,0.0,oi,health_status=status,health_score=health)


def test_routes_across_low_cost_venues():
    rows=[venue("binance",100.0,100.02),venue("okx",100.0,100.03),venue("bybit",100.0,100.04)]
    plan=route_execution(rows,requested_notional_usd=150_000,expected_edge_bps=30.0,
        capacity_usd_by_venue={"binance":80_000,"okx":80_000,"bybit":80_000})
    assert plan.state=="ROUTE"
    assert len(plan.slices)>=2
    assert abs(plan.routable_notional_usd-150_000)<1


def test_quarantined_venue_is_never_routed():
    rows=[venue("binance",100.0,100.02,status="QUARANTINED",health=20),venue("okx",100.0,100.03)]
    plan=route_execution(rows,requested_notional_usd=50_000,expected_edge_bps=30.0,
        capacity_usd_by_venue={"binance":100_000,"okx":100_000})
    assert all(s.venue!="binance" for s in plan.slices)
    assert "binance" in plan.rejected_venues


def test_execution_cost_can_veto_positive_signal():
    rows=[venue("binance",100.0,100.20)]
    plan=route_execution(rows,requested_notional_usd=10_000,expected_edge_bps=5.0,
        capacity_usd_by_venue={"binance":10_000},maximum_execution_cost_bps=50.0)
    assert plan.state=="VETO"
    assert "EXECUTION_COST_CONSUMES_EXPECTED_EDGE" in plan.reasons
