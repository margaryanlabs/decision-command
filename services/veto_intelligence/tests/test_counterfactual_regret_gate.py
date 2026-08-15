from decimal import Decimal

from veto_intelligence.counterfactual_regret_gate import RegretAdmission


def test_regret_admission_shape_is_risk_only():
    allow = RegretAdmission('ALLOW', Decimal('1'), 'ok', 10, Decimal('0.1'), Decimal('0.2'), Decimal('1'))
    reduce = RegretAdmission('REDUCE', Decimal('0.5'), 'reduce', 100, Decimal('0.2'), Decimal('0.7'), Decimal('5'))
    block = RegretAdmission('NO_TRADE', Decimal('0'), 'block', 100, Decimal('0.7'), Decimal('0.2'), Decimal('8'))
    assert allow.size_multiplier == 1
    assert Decimal('0') <= reduce.size_multiplier <= 1
    assert block.size_multiplier == 0
