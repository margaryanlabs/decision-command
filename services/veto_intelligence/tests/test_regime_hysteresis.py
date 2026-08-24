import unittest
from decimal import Decimal

from veto_intelligence.regime_hysteresis import (
    RegimeHysteresis,
    RegimeHysteresisConfig,
    RegimeObservation,
    RegimeObservationState,
)
from veto_intelligence.regime_model_governance import MarketRegime


class RegimeHysteresisTests(unittest.TestCase):
    def test_requires_repeated_confirmation_before_switch(self):
        guard = RegimeHysteresis(active_regime=MarketRegime.TREND)
        first = guard.observe(RegimeObservation(MarketRegime.RANGE, Decimal("0.80"), 100))
        second = guard.observe(RegimeObservation(MarketRegime.RANGE, Decimal("0.82"), 110))
        third = guard.observe(RegimeObservation(MarketRegime.RANGE, Decimal("0.81"), 120))
        self.assertEqual(first.state, RegimeObservationState.TRANSITION)
        self.assertEqual(second.state, RegimeObservationState.TRANSITION)
        self.assertEqual(third.state, RegimeObservationState.CONFIRMED)
        self.assertEqual(third.active_regime, MarketRegime.RANGE)

    def test_low_confidence_returns_unknown_without_switch(self):
        guard = RegimeHysteresis(active_regime=MarketRegime.TREND)
        result = guard.observe(RegimeObservation(MarketRegime.CRISIS, Decimal("0.55"), 100))
        self.assertEqual(result.state, RegimeObservationState.UNKNOWN)
        self.assertEqual(result.active_regime, MarketRegime.TREND)
        self.assertIn("CONFIDENCE_BELOW_THRESHOLD", result.reason_codes)

    def test_candidate_flip_resets_confirmation_progress(self):
        guard = RegimeHysteresis(active_regime=MarketRegime.TREND)
        guard.observe(RegimeObservation(MarketRegime.RANGE, Decimal("0.80"), 100))
        result = guard.observe(RegimeObservation(MarketRegime.EVENT, Decimal("0.85"), 110))
        self.assertEqual(result.confirmation_progress, 1)
        self.assertEqual(result.candidate_regime, MarketRegime.EVENT)

    def test_high_confidence_override_can_confirm_immediately(self):
        guard = RegimeHysteresis(active_regime=MarketRegime.TREND)
        result = guard.observe(RegimeObservation(MarketRegime.CRISIS, Decimal("0.96"), 100))
        self.assertEqual(result.state, RegimeObservationState.CONFIRMED)
        self.assertEqual(result.active_regime, MarketRegime.CRISIS)

    def test_cooldown_blocks_flip_flop_without_override(self):
        config = RegimeHysteresisConfig(confirmation_count=2, cooldown_seconds=300)
        guard = RegimeHysteresis(active_regime=MarketRegime.TREND, config=config)
        guard.observe(RegimeObservation(MarketRegime.RANGE, Decimal("0.80"), 100))
        guard.observe(RegimeObservation(MarketRegime.RANGE, Decimal("0.80"), 110))
        result = guard.observe(RegimeObservation(MarketRegime.TREND, Decimal("0.80"), 120))
        self.assertEqual(result.state, RegimeObservationState.TRANSITION)
        self.assertEqual(result.active_regime, MarketRegime.RANGE)
        self.assertIn("TRANSITION_COOLDOWN_ACTIVE", result.reason_codes)

    def test_large_observation_gap_resets_pending_candidate(self):
        config = RegimeHysteresisConfig(confirmation_count=3, maximum_gap_seconds=30)
        guard = RegimeHysteresis(active_regime=MarketRegime.TREND, config=config)
        guard.observe(RegimeObservation(MarketRegime.RANGE, Decimal("0.80"), 100))
        result = guard.observe(RegimeObservation(MarketRegime.RANGE, Decimal("0.80"), 200))
        self.assertEqual(result.confirmation_progress, 1)
        self.assertIn("OBSERVATION_GAP_RESET", result.reason_codes)


if __name__ == "__main__":
    unittest.main()
