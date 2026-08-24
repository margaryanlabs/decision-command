import unittest
from decimal import Decimal

from veto_intelligence.regime_hysteresis import RegimeHysteresisResult, RegimeObservationState
from veto_intelligence.regime_model_governance import MarketRegime
from veto_intelligence.regime_uncertainty_gate import (
    RegimeUncertaintyAction,
    evaluate_regime_uncertainty,
)


class RegimeUncertaintyGateTests(unittest.TestCase):
    def test_unknown_is_shadow_only(self):
        result = RegimeHysteresisResult(MarketRegime.TREND, RegimeObservationState.UNKNOWN, None, 0, ("LOW_CONFIDENCE",))
        decision = evaluate_regime_uncertainty(result)
        self.assertEqual(decision.action, RegimeUncertaintyAction.SHADOW_ONLY)
        self.assertEqual(decision.risk_multiplier, Decimal("0"))

    def test_transition_reduces_risk(self):
        result = RegimeHysteresisResult(MarketRegime.TREND, RegimeObservationState.TRANSITION, MarketRegime.RANGE, 2, ("AWAITING_CONFIRMATIONS",))
        decision = evaluate_regime_uncertainty(result)
        self.assertEqual(decision.action, RegimeUncertaintyAction.REDUCE)
        self.assertEqual(decision.risk_multiplier, Decimal("0.35"))

    def test_confirmed_regime_allows_normal_risk(self):
        result = RegimeHysteresisResult(MarketRegime.RANGE, RegimeObservationState.CONFIRMED, MarketRegime.RANGE, 3, ())
        decision = evaluate_regime_uncertainty(result)
        self.assertEqual(decision.action, RegimeUncertaintyAction.ALLOW)
        self.assertEqual(decision.risk_multiplier, Decimal("1"))

    def test_missing_active_regime_halts(self):
        result = RegimeHysteresisResult(None, RegimeObservationState.CONFIRMED, None, 0, ())
        decision = evaluate_regime_uncertainty(result)
        self.assertEqual(decision.action, RegimeUncertaintyAction.HALT_NEW_RISK)


if __name__ == "__main__":
    unittest.main()
