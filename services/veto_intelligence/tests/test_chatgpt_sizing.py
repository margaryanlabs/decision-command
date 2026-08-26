from veto_intelligence.chatgpt_sizing import calculate_public_position_size


def test_risk_budget_sizes_from_stop_distance():
    result = calculate_public_position_size(
        capital_usd=100_000,
        max_loss_pct=1.0,
        entry=100.0,
        stop=95.0,
        max_notional_pct=100.0,
    )
    assert result["risk_budget_usd"] == 1000.0
    assert result["recommended_units"] == 200.0
    assert result["recommended_notional_usd"] == 20_000.0
    assert result["loss_if_stop_hit_usd"] == 1000.0
    assert "STOP_RISK_BUDGET" in result["binding_constraints"]


def test_notional_cap_can_bind_before_risk_budget():
    result = calculate_public_position_size(
        capital_usd=100_000,
        max_loss_usd=5_000,
        entry=100.0,
        stop=99.0,
        max_notional_pct=10.0,
    )
    assert result["recommended_notional_usd"] == 10_000.0
    assert "NOTIONAL_CAP" in result["binding_constraints"]
    assert result["loss_if_stop_hit_usd"] == 100.0


def test_confidence_scaling_only_reduces_size():
    base = calculate_public_position_size(
        capital_usd=50_000,
        max_loss_pct=1.0,
        entry=200.0,
        stop=190.0,
        max_notional_pct=100.0,
    )
    scaled = calculate_public_position_size(
        capital_usd=50_000,
        max_loss_pct=1.0,
        entry=200.0,
        stop=190.0,
        max_notional_pct=100.0,
        confidence=0.5,
        confidence_scaling=True,
    )
    assert scaled["recommended_notional_usd"] < base["recommended_notional_usd"]
    assert scaled["loss_if_stop_hit_usd"] <= base["loss_if_stop_hit_usd"]


def test_exactly_one_loss_budget_required():
    try:
        calculate_public_position_size(
            capital_usd=10_000,
            entry=100.0,
            stop=95.0,
            max_loss_usd=100.0,
            max_loss_pct=1.0,
        )
    except ValueError as exc:
        assert "exactly one" in str(exc)
    else:
        raise AssertionError("expected ValueError")
