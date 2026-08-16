from decimal import Decimal

from veto_intelligence.cross_asset_transition_execution_mode import govern_transition_execution


def test_stable_preserves_upstream_constraints():
    result = govern_transition_execution(
        transition_state="STABLE", upstream_allocation=Decimal("0.03"),
        baseline_min_net_edge_bps=Decimal("4"), baseline_holding_minutes=60,
    )
    assert result.mode == "NORMAL"
    assert result.allocation_cap == Decimal("0.03")
    assert result.min_net_edge_bps == Decimal("4")
    assert result.leverage_expansion_allowed is True


def test_boundary_is_defensive_and_monotone():
    result = govern_transition_execution(
        transition_state="BOUNDARY", upstream_allocation=Decimal("0.04"),
        baseline_min_net_edge_bps=Decimal("4"), baseline_holding_minutes=60,
    )
    assert result.mode == "DEFENSIVE"
    assert result.entry_style == "PASSIVE_ONLY"
    assert result.allocation_cap == Decimal("0.04")
    assert result.min_net_edge_bps == Decimal("6.0")
    assert result.max_holding_minutes == 30
    assert result.leverage_expansion_allowed is False


def test_boundary_caps_large_upstream_risk():
    result = govern_transition_execution(
        transition_state="BOUNDARY", upstream_allocation=Decimal("0.40"),
        baseline_min_net_edge_bps=Decimal("3"), baseline_holding_minutes=20,
    )
    assert result.allocation_cap == Decimal("0.10")


def test_unstable_waits_with_zero_allocation():
    result = govern_transition_execution(
        transition_state="UNSTABLE", upstream_allocation=Decimal("0.02"),
        baseline_min_net_edge_bps=Decimal("3"), baseline_holding_minutes=20,
    )
    assert result.mode == "WAIT"
    assert result.entry_style == "NONE"
    assert result.allocation_cap == 0
    assert result.leverage_expansion_allowed is False


def test_bad_provenance_blocks():
    result = govern_transition_execution(
        transition_state="STABLE", upstream_allocation=Decimal("0.02"),
        baseline_min_net_edge_bps=Decimal("3"), baseline_holding_minutes=20,
        provenance_valid=False,
    )
    assert result.mode == "BLOCK"
    assert result.allocation_cap == 0


def test_invalid_inputs_fail_closed():
    try:
        govern_transition_execution(
            transition_state="BOUNDARY", upstream_allocation=Decimal("-0.1"),
            baseline_min_net_edge_bps=Decimal("3"), baseline_holding_minutes=20,
        )
    except ValueError:
        pass
    else:
        raise AssertionError("negative upstream allocation must be rejected")
