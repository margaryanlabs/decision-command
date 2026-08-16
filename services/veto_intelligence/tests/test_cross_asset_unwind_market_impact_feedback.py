from decimal import Decimal

from veto_intelligence.cross_asset_unwind_market_impact_feedback import (
    SliceImpactObservation,
    assess_unwind_market_impact,
)


def _obs(slice_id, exp_s, real_s, exp_i, real_i, p="p"):
    return SliceImpactObservation(
        slice_id=slice_id,
        expected_slippage_bps=Decimal(exp_s),
        realized_slippage_bps=Decimal(real_s),
        expected_impact_bps=Decimal(exp_i),
        realized_impact_bps=Decimal(real_i),
        participation_rate=Decimal("0.08"),
        provenance_hash=f"{p}-{slice_id}",
    )


def test_continue_when_realized_matches_forecast():
    result = assess_unwind_market_impact(
        observations=[_obs("s1", "1.0", "1.05", "1.2", "1.25")],
        current_participation_rate=Decimal("0.08"),
    )
    assert result.action == "CONTINUE"
    assert result.next_participation_rate == Decimal("0.08")


def test_reduce_participation_on_warning():
    result = assess_unwind_market_impact(
        observations=[_obs("s1", "1", "1.4", "1", "1.3")],
        current_participation_rate=Decimal("0.08"),
    )
    assert result.action == "REDUCE_PARTICIPATION"
    assert result.next_participation_rate == Decimal("0.040")


def test_hold_when_impact_materially_exceeds_forecast():
    result = assess_unwind_market_impact(
        observations=[_obs("s1", "1", "1.8", "1", "1.9")],
        current_participation_rate=Decimal("0.08"),
    )
    assert result.action == "HOLD"
    assert result.next_participation_rate == 0


def test_block_on_extreme_market_impact():
    result = assess_unwind_market_impact(
        observations=[_obs("s1", "1", "2.8", "1", "3.0")],
        current_participation_rate=Decimal("0.08"),
    )
    assert result.action == "BLOCK"


def test_switch_passive_at_minimum_participation():
    result = assess_unwind_market_impact(
        observations=[_obs("s1", "1", "1.3", "1", "1.3")],
        current_participation_rate=Decimal("0.015"),
        min_participation_rate=Decimal("0.01"),
    )
    assert result.action == "SWITCH_PASSIVE"
    assert result.next_participation_rate == Decimal("0.01")


def test_duplicate_provenance_blocks():
    a = _obs("s1", "1", "1", "1", "1", p="same")
    b = SliceImpactObservation(
        slice_id="s2", expected_slippage_bps=Decimal("1"), realized_slippage_bps=Decimal("1"),
        expected_impact_bps=Decimal("1"), realized_impact_bps=Decimal("1"),
        participation_rate=Decimal("0.08"), provenance_hash=a.provenance_hash,
    )
    result = assess_unwind_market_impact(
        observations=[a, b], current_participation_rate=Decimal("0.08")
    )
    assert result.action == "BLOCK"


def test_no_feedback_holds():
    result = assess_unwind_market_impact(
        observations=[], current_participation_rate=Decimal("0.08")
    )
    assert result.action == "HOLD"
