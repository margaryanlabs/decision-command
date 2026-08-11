from veto_intelligence.model_specs import CHAMPION
from veto_intelligence.research_factory import (
    CostModel,
    InteractionEvidence,
    benjamini_hochberg,
    cost_adjusted_edge,
    generate_candidates,
    purged_embargo_splits,
)


def test_bh_q_values_are_monotone_in_ranked_order():
    p=[.001,.01,.04,.2]
    q=benjamini_hochberg(p)
    assert len(q)==4
    assert q[0] <= q[1] <= q[2] <= q[3]
    assert all(0 <= x <= 1 for x in q)


def test_purged_embargo_splits_do_not_overlap():
    folds=purged_embargo_splits(1000,train=240,test=60,purge=10,embargo=10)
    assert folds
    for train,test in folds:
        assert max(train) < min(test)
        assert min(test)-max(train)-1 >= 10
    for (_,prev_test),(next_train,_) in zip(folds,folds[1:]):
        assert max(prev_test) < max(next_train)


def test_cost_adjustment_is_conservative_round_trip():
    cost=CostModel(taker_fee_bps=2,slippage_bps=1,adverse_selection_bps=1)
    assert cost.round_trip_bps == 7
    assert cost_adjusted_edge(10,cost) == 3


def test_factory_rejects_small_sample_even_with_large_spread():
    ev=InteractionEvidence("order_flow_imbalance","microprice_edge_bps","long","5m",120,50,.001)
    c=generate_candidates(CHAMPION,[ev],cost=CostModel(taker_fee_bps=1,slippage_bps=.5,adverse_selection_bps=.5))[0]
    assert c.status == "RESEARCH_HOLD"
    assert "below 250" in c.reasons[0]


def test_factory_requires_edge_to_survive_costs():
    ev=InteractionEvidence("order_flow_imbalance","microprice_edge_bps","long","5m",400,8,.001)
    c=generate_candidates(CHAMPION,[ev],cost=CostModel(taker_fee_bps=3,slippage_bps=1,adverse_selection_bps=1))[0]
    assert c.net_edge_bps < 0
    assert c.status == "RESEARCH_HOLD"


def test_factory_marks_only_mature_fdr_and_cost_survivor_eligible():
    ev=InteractionEvidence("order_flow_imbalance","microprice_edge_bps","long","30m",500,25,.001)
    c=generate_candidates(CHAMPION,[ev],cost=CostModel(taker_fee_bps=1,slippage_bps=.5,adverse_selection_bps=.5))[0]
    assert c.status == "RESEARCH_ELIGIBLE"
    assert c.q_value <= .10
    assert c.net_edge_bps > 0
    assert abs(c.params["safety_weight"]+c.params["flow_weight"]+c.params["continuation_weight"]-1) < .001


def test_factory_is_bounded_to_max_candidates():
    evs=[InteractionEvidence("order_flow_imbalance","microprice_edge_bps","long",f"h{i}",500,20+i,.001) for i in range(10)]
    out=generate_candidates(CHAMPION,evs,cost=CostModel(taker_fee_bps=1,slippage_bps=.5,adverse_selection_bps=.5),max_candidates=3)
    assert len(out)==3
