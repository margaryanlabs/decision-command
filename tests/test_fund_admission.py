from services.veto_intelligence.veto_intelligence.fund_admission import apply_fund_risk_to_admission
from services.veto_intelligence.veto_intelligence.fund_risk import FundRiskAssessment


def risk(state: str) -> FundRiskAssessment:
    return FundRiskAssessment(state, 1.0, {"BTC_BETA": 1.1}, ("BTC_BETA",), True, ("hidden concentration",))


def test_fund_veto_can_block_enter():
    result = apply_fund_risk_to_admission("ENTER", risk("VETO"))
    assert result.final_state == "VETO"


def test_fund_watch_degrades_enter_to_wait():
    result = apply_fund_risk_to_admission("ENTER", risk("WATCH"))
    assert result.final_state == "WAIT"


def test_clear_fund_risk_never_upgrades_wait():
    result = apply_fund_risk_to_admission("WAIT", risk("CLEAR"))
    assert result.final_state == "WAIT"
