import pytest

from veto_intelligence.outcome_resolver import forward_return_bps


def test_forward_return_bps_positive_and_negative():
    assert forward_return_bps(100.0, 101.0) == pytest.approx(100.0)
    assert forward_return_bps(100.0, 99.0) == pytest.approx(-100.0)


def test_forward_return_rejects_non_positive_prices():
    with pytest.raises(ValueError):
        forward_return_bps(0.0, 100.0)
