from services.veto_intelligence.veto_intelligence.execution_admission import apply_execution_plan_to_admission
from services.veto_intelligence.veto_intelligence.execution_router import ExecutionPlan


def plan(state: str) -> ExecutionPlan:
    return ExecutionPlan(state,100_000,100_000,4.0,(),(),("reason",))


def test_execution_veto_blocks_enter():
    assert apply_execution_plan_to_admission("ENTER",plan("VETO")).final_state=="VETO"


def test_execution_wait_degrades_enter():
    assert apply_execution_plan_to_admission("ENTER",plan("WAIT")).final_state=="WAIT"


def test_route_does_not_upgrade_wait():
    assert apply_execution_plan_to_admission("WAIT",plan("ROUTE")).final_state=="WAIT"
