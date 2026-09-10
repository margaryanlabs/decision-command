from decimal import Decimal

from veto_intelligence.reservoir_memory_publisher import _db_numeric


def test_decision_memory_outcome_shares_use_exact_numeric_transport():
    positive = _db_numeric(16.1)
    negative = _db_numeric(83.9)

    assert positive == Decimal("16.1")
    assert negative == Decimal("83.9")
    assert positive + negative == Decimal("100.0")


def test_exact_numeric_transport_does_not_preserve_binary_float_tail():
    value = _db_numeric(41.4)

    assert value == Decimal("41.4")
    assert value != Decimal.from_float(41.4)
