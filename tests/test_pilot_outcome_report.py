from services.veto_intelligence.veto_intelligence.pilot_outcome_report import PilotDecisionOutcome, summarize_pilot_outcomes


def test_unattributed_workspace_never_claims_value():
    result=summarize_pilot_outcomes([],attributed_decisions=0)
    assert result.attribution_status=="UNATTRIBUTED"
    assert result.avoided_loss_bps is None
    assert "no_explicit_workspace_decision_attribution" in result.limitations


def test_small_verified_sample_is_insufficient():
    rows=[PilotDecisionOutcome("VETO",-100,"TRUE_VETO") for _ in range(5)]
    result=summarize_pilot_outcomes(rows,attributed_decisions=5)
    assert result.attribution_status=="INSUFFICIENT"
    assert result.true_veto_count==5
    assert result.avoided_loss_bps==500


def test_attributed_report_separates_avoided_loss_and_missed_opportunity():
    rows=[]
    rows.extend(PilotDecisionOutcome("VETO",-100,"TRUE_VETO") for _ in range(6))
    rows.extend(PilotDecisionOutcome("VETO",80,"FALSE_VETO") for _ in range(2))
    rows.extend(PilotDecisionOutcome("ENTER",60,"TRUE_APPROVAL",40,5) for _ in range(2))
    result=summarize_pilot_outcomes(rows,attributed_decisions=10)
    assert result.attribution_status=="ATTRIBUTED"
    assert result.avoided_loss_bps==600
    assert result.missed_opportunity_bps==160
    assert result.mean_realized_net_edge_bps==40
    assert result.positive_net_edge_rate==1.0
