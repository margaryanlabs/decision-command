from services.veto_intelligence.veto_intelligence.fund_stress import FundStressResult
from services.veto_intelligence.veto_intelligence.stress_admission import apply_stress_to_admission


def stress(state: str, loss: float) -> FundStressResult:
    return FundStressResult("SCENARIO", -loss * 10000, loss, 0, 0, 1.0, state, (), ())


def test_veto_stress_blocks_enter():
    result = apply_stress_to_admission("ENTER", (stress("VETO", 12.0),))
    assert result.final_state == "VETO"


def test_watch_stress_degrades_enter():
    result = apply_stress_to_admission("ENTER", (stress("WATCH", 6.0),))
    assert result.final_state == "WAIT"


def test_stress_never_upgrades_wait():
    result = apply_stress_to_admission("WAIT", (stress("CLEAR", 1.0),))
    assert result.final_state == "WAIT"
