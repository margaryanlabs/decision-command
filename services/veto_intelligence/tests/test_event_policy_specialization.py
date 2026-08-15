from decimal import Decimal

from veto_intelligence.event_policy_specialization import EventPolicyEvidence, select_event_policy


def evidence(event="FOMC", role="CHAMPION", mean="4", recent="3", liq="0.98", dd="-120"):
    return EventPolicyEvidence(
        policy_id="event-p1",
        event_regime=event,
        role=role,
        eval_n=140,
        holdout_windows=4,
        mean_edge_bps=Decimal(mean),
        win_rate=Decimal("0.57"),
        max_drawdown_bps=Decimal(dd),
        recent_edge_bps=Decimal(recent),
        liquidity_pass_rate=Decimal(liq),
    )


def test_general_policy_is_not_used_for_event_regime():
    result = select_event_policy("FOMC", [])
    assert result.decision == "NO_TRADE"


def test_event_champion_is_capped():
    result = select_event_policy("FOMC", [evidence()])
    assert result.decision == "ALLOW"
    assert result.allocation_cap == Decimal("0.25")


def test_event_challenger_is_more_tightly_bounded():
    result = select_event_policy("FOMC", [evidence(role="CHALLENGER")])
    assert result.decision == "REDUCE"
    assert result.allocation_cap == Decimal("0.05")


def test_venue_outage_never_activates_event_policy():
    result = select_event_policy("VENUE_OUTAGE", [evidence(event="VENUE_OUTAGE")])
    assert result.decision == "NO_TRADE"


def test_poor_liquidity_blocks_shock_policy():
    result = select_event_policy("LIQUIDATION_CASCADE", [evidence(event="LIQUIDATION_CASCADE", liq="0.70")])
    assert result.decision == "NO_TRADE"
