from decimal import Decimal

from veto_intelligence.event_regime_classifier import EventRegimeInputs, classify_event_regime


def test_macro_window_labels_cpi():
    result = classify_event_regime(EventRegimeInputs(scheduled_macro_event="CPI", minutes_from_scheduled_event=5))
    assert result.event_type == "CPI"


def test_liquidation_cascade_beats_generic_shock():
    result = classify_event_regime(EventRegimeInputs(liquidation_pressure=Decimal("0.9"), realized_vol_z=Decimal("3"), spread_z=Decimal("5")))
    assert result.event_type == "LIQUIDATION_CASCADE"


def test_venue_outage_is_highest_priority():
    result = classify_event_regime(EventRegimeInputs(venue_health_critical=True, liquidation_pressure=Decimal("1"), realized_vol_z=Decimal("5")))
    assert result.event_type == "VENUE_OUTAGE"


def test_funding_shock_detected():
    result = classify_event_regime(EventRegimeInputs(funding_z=Decimal("4.5")))
    assert result.event_type == "FUNDING_SHOCK"


def test_multi_feature_dislocation_becomes_other_shock():
    result = classify_event_regime(EventRegimeInputs(spread_z=Decimal("5"), depth_z=Decimal("-5")))
    assert result.event_type == "OTHER_SHOCK"


def test_normal_market_stays_normal():
    result = classify_event_regime(EventRegimeInputs())
    assert result.event_type == "NORMAL"
