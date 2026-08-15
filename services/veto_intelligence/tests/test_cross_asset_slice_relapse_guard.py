from decimal import Decimal

from veto_intelligence.cross_asset_slice_relapse_guard import assess_slice_relapse


def test_clean_recovered_slice_has_no_relapse():
    d = assess_slice_relapse(relapse_count=0, current_posterior_alive=Decimal("0.88"), p50_retention=Decimal("0.90"), reversal_probability=Decimal("0.10"))
    assert d.state == "NONE"
    assert d.size_multiplier == 1


def test_weakening_recovered_slice_is_watch_only():
    d = assess_slice_relapse(relapse_count=1, current_posterior_alive=Decimal("0.70"), p50_retention=Decimal("0.55"), reversal_probability=Decimal("0.20"))
    assert d.state == "WATCH"
    assert d.size_multiplier == Decimal("0.10")


def test_severe_post_recovery_decay_requarantines():
    d = assess_slice_relapse(relapse_count=1, current_posterior_alive=Decimal("0.35"), p50_retention=Decimal("0.30"), reversal_probability=Decimal("0.45"))
    assert d.state == "RELAPSED"
    assert d.size_multiplier == 0


def test_repeated_severe_relapse_becomes_chronic_and_requires_more_samples():
    d = assess_slice_relapse(relapse_count=3, current_posterior_alive=Decimal("0.30"), p50_retention=Decimal("0.20"), reversal_probability=Decimal("0.50"))
    assert d.state == "CHRONIC"
    assert d.required_recovery_samples >= 100
    assert d.posterior_floor >= Decimal("0.84")
