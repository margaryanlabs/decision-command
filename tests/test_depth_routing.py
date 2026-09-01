from services.veto_intelligence.veto_intelligence.depth_routing import route_with_depth
from services.veto_intelligence.veto_intelligence.orderbook_impact import BookLevel,BookSnapshot
from services.veto_intelligence.veto_intelligence.venue_context import VenueContext


def vc(name,bid,ask):
    return VenueContext(name,"BTC",bid,ask,(bid+ask)/2,0.0,1_000_000_000,health_score=100.0)


def test_router_prefers_real_depth_over_pretty_top_quote():
    venues=[vc("binance",100.0,100.01),vc("okx",100.0,100.03)]
    books=(
        BookSnapshot("binance","BTC",(BookLevel(100.0,1),),(BookLevel(100.01,0.2),BookLevel(101.0,0.2))),
        BookSnapshot("okx","BTC",(BookLevel(100.0,1),),(BookLevel(100.03,1000),BookLevel(100.04,1000))),
    )
    plan=route_with_depth(venues,books,side="BUY",requested_notional_usd=50_000,expected_edge_bps=30.0,maximum_slippage_bps=15)
    assert plan.state=="ROUTE"
    assert plan.slices
    # Slices are allocated by cost, so a tiny cheaper clip can appear first.
    # Available depth must determine where the bulk of the order can execute.
    primary = max(plan.slices, key=lambda item: item.notional_usd)
    assert primary.venue == "okx"
    assert primary.notional_usd > 49_900
    assert sum(item.notional_usd for item in plan.slices if item.venue == "binance") <= 20.01
    assert abs(sum(item.notional_usd for item in plan.slices) - 50_000) < .01
