from services.veto_intelligence.veto_intelligence.allocation_admission import apply_allocation_to_admission
from services.veto_intelligence.veto_intelligence.capital_allocation import CapitalAllocation


def alloc(state: str, maximum: float) -> CapitalAllocation:
    return CapitalAllocation(state, maximum, 10.0, "TEST", {"TEST": maximum}, ("test",))


def test_veto_allocation_blocks_enter():
    result = apply_allocation_to_admission("ENTER", 100_000, alloc("VETO", 0))
    assert result.final_state == "VETO"
    assert result.permitted_notional_usd == 0


def test_smaller_allowed_size_degrades_enter_to_wait():
    result = apply_allocation_to_admission("ENTER", 100_000, alloc("ALLOW", 40_000))
    assert result.final_state == "WAIT"
    assert result.permitted_notional_usd == 40_000
    assert result.size_reduction_required is True


def test_allocation_never_upgrades_wait():
    result = apply_allocation_to_admission("WAIT", 100_000, alloc("ALLOW", 100_000))
    assert result.final_state == "WAIT"
