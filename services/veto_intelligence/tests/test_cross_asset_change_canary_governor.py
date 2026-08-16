from decimal import Decimal

from veto_intelligence.cross_asset_change_canary_governor import CanaryObservation, evaluate_change_canary


def obs(**overrides):
    data = dict(
        change_id="chg-1",
        stage="SHADOW",
        observed_episodes=40,
        independent_windows=4,
        expected_cost_bps=Decimal("2"),
        realized_cost_bps=Decimal("2.5"),
        expected_loss_bps=Decimal("4"),
        realized_loss_bps=Decimal("5"),
        behavior_divergence=Decimal("0.10"),
        safety_invariants_ok=True,
        reconciliation_ok=True,
        protective_orders_ok=True,
        provenance_valid=True,
    )
    data.update(overrides)
    return CanaryObservation(**data)


def test_shadow_advances_only_one_stage():
    d = evaluate_change_canary(obs(), upstream_cap=Decimal("0.20"))
    assert d.action == "ADVANCE"
    assert d.next_stage == "ONE_PERCENT"
    assert d.max_allocation == Decimal("0.01")


def test_upstream_cap_is_never_raised():
    d = evaluate_change_canary(obs(stage="ONE_PERCENT"), upstream_cap=Decimal("0.005"))
    assert d.action == "ADVANCE"
    assert d.max_allocation == Decimal("0.005")


def test_behavior_divergence_rolls_back():
    d = evaluate_change_canary(obs(stage="FIVE_PERCENT", behavior_divergence=Decimal("0.30")), upstream_cap=Decimal("0.20"))
    assert d.action == "ROLLBACK"
    assert d.next_stage == "SHADOW"
    assert d.max_allocation == 0


def test_cost_overrun_rolls_back():
    d = evaluate_change_canary(obs(realized_cost_bps=Decimal("5")), upstream_cap=Decimal("0.20"))
    assert d.action == "ROLLBACK"


def test_loss_overrun_rolls_back():
    d = evaluate_change_canary(obs(realized_loss_bps=Decimal("8")), upstream_cap=Decimal("0.20"))
    assert d.action == "ROLLBACK"


def test_hard_safety_failure_rolls_back_immediately():
    d = evaluate_change_canary(obs(stage="CONTROLLED", protective_orders_ok=False), upstream_cap=Decimal("0.20"))
    assert d.action == "ROLLBACK"
    assert d.max_allocation == 0


def test_invalid_provenance_blocks():
    d = evaluate_change_canary(obs(provenance_valid=False), upstream_cap=Decimal("0.20"))
    assert d.action == "BLOCK"
    assert d.max_allocation == 0


def test_thin_evidence_holds_current_stage():
    d = evaluate_change_canary(obs(stage="ONE_PERCENT", observed_episodes=12), upstream_cap=Decimal("0.20"))
    assert d.action == "HOLD"
    assert d.next_stage == "ONE_PERCENT"
    assert d.max_allocation == Decimal("0.01")


def test_controlled_never_auto_expands():
    d = evaluate_change_canary(obs(stage="CONTROLLED"), upstream_cap=Decimal("0.50"))
    assert d.action == "HOLD"
    assert d.max_allocation == Decimal("0.10")
