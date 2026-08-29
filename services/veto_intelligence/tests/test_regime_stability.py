from __future__ import annotations

import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.regime_stability import (
    RegimeObservation,
    RegimeStabilityState,
    assess_regime_stability,
)


class RegimeStabilityTests(unittest.TestCase):
    def setUp(self) -> None:
        self.ts = datetime(2026, 8, 29, 7, 30, tzinfo=timezone.utc)

    def obs(
        self,
        primary: str,
        *,
        seconds: int,
        confidence: float = 80.0,
        probabilities: dict[str, float] | None = None,
    ) -> RegimeObservation:
        return RegimeObservation(
            observed_at=self.ts + timedelta(seconds=seconds),
            primary_regime=primary,
            confidence=confidence,
            probabilities=probabilities or {primary: 75.0, "OTHER": 25.0},
            model_version="regime-prob-v1",
        )

    def test_first_observation_is_data_gap_without_prior_evidence(self) -> None:
        result = assess_regime_stability(None, self.obs("TREND", seconds=0))
        self.assertEqual(result.state, RegimeStabilityState.DATA_GAP)
        self.assertEqual(result.persistence_count, 1)
        self.assertIn("NO_PRIOR_REGIME_OBSERVATION", result.reasons)

    def test_persistent_primary_is_confirmed(self) -> None:
        result = assess_regime_stability(
            self.obs("TREND", seconds=0),
            self.obs("TREND", seconds=5),
            previous_persistence_count=4,
        )
        self.assertEqual(result.state, RegimeStabilityState.CONFIRMED)
        self.assertEqual(result.persistence_count, 5)
        self.assertGreater(result.separation, 10.0)

    def test_confident_flip_is_only_transition_candidate(self) -> None:
        result = assess_regime_stability(
            self.obs("TREND", seconds=0),
            self.obs("STRESS", seconds=5),
            previous_persistence_count=12,
        )
        self.assertEqual(result.state, RegimeStabilityState.TRANSITION_CANDIDATE)
        self.assertEqual(result.persistence_count, 1)
        self.assertFalse(result.grants_regime_override_authority)
        self.assertFalse(result.grants_risk_authority)
        self.assertFalse(result.grants_execution_authority)

    def test_low_separation_is_ambiguous(self) -> None:
        result = assess_regime_stability(
            self.obs("TREND", seconds=0),
            self.obs(
                "STRESS",
                seconds=5,
                probabilities={"STRESS": 52.0, "TREND": 48.0},
            ),
        )
        self.assertEqual(result.state, RegimeStabilityState.AMBIGUOUS)
        self.assertIn("LOW_TOP_REGIME_SEPARATION", result.reasons)

    def test_low_confidence_is_ambiguous(self) -> None:
        result = assess_regime_stability(
            self.obs("TREND", seconds=0),
            self.obs("TREND", seconds=5, confidence=55.0),
        )
        self.assertEqual(result.state, RegimeStabilityState.AMBIGUOUS)
        self.assertIn("LOW_REGIME_CONFIDENCE", result.reasons)

    def test_stale_or_non_monotonic_observation_is_data_gap(self) -> None:
        stale = assess_regime_stability(
            self.obs("TREND", seconds=0),
            self.obs("TREND", seconds=31),
        )
        non_monotonic = assess_regime_stability(
            self.obs("TREND", seconds=5),
            self.obs("TREND", seconds=5),
        )
        self.assertEqual(stale.state, RegimeStabilityState.DATA_GAP)
        self.assertEqual(non_monotonic.state, RegimeStabilityState.DATA_GAP)

    def test_probability_delta_is_auditable(self) -> None:
        previous = self.obs(
            "TREND",
            seconds=0,
            probabilities={"TREND": 70.0, "STRESS": 30.0},
        )
        current = self.obs(
            "TREND",
            seconds=5,
            probabilities={"TREND": 65.0, "STRESS": 35.0},
        )
        result = assess_regime_stability(previous, current)
        self.assertEqual(result.probability_l1_delta, 10.0)


if __name__ == "__main__":
    unittest.main()
