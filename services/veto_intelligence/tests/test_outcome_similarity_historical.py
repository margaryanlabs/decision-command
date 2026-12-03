from __future__ import annotations

import unittest
from dataclasses import replace
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from veto_intelligence.decision_object import DecisionState, Direction, TradeProposal
from veto_intelligence.historical import (
    ReplayDecisionInput,
    ReplayEvidence,
    ValidationAssumptions,
    walk_forward_windows,
)
from veto_intelligence.outcome_core import (
    CounterfactualClass,
    FailureClass,
    PricePoint,
    classify_counterfactual,
    classify_failure,
    measure_horizon,
)
from veto_intelligence.similarity import HistoricalState, find_similar_states


class OutcomeSimilarityHistoricalTests(unittest.TestCase):
    def setUp(self) -> None:
        self.at = datetime(2026, 8, 14, 12, 0, tzinfo=timezone.utc)
        self.trade = TradeProposal(
            "BTC-USDT:perpetual",
            Direction.LONG,
            100.0,
            95.0,
            110.0,
            1_000.0,
            10_000.0,
            "5m",
        )

    def test_outcome_measures_path_not_only_terminal_return(self) -> None:
        points = [
            PricePoint(self.at + timedelta(minutes=1), 111),
            PricePoint(self.at + timedelta(minutes=2), 94),
            PricePoint(self.at + timedelta(minutes=5), 102),
        ]
        outcome = measure_horizon(
            self.trade,
            points,
            decision_at=self.at,
            horizon="5m",
            duration=timedelta(minutes=5),
        )
        assert outcome is not None
        self.assertTrue(outcome.target_hit)
        self.assertTrue(outcome.stop_hit)
        self.assertEqual(outcome.time_to_target_seconds, 60)
        self.assertEqual(outcome.time_to_stop_seconds, 120)
        self.assertAlmostEqual(outcome.maximum_favorable_excursion_bps, 1100)
        self.assertAlmostEqual(outcome.maximum_adverse_excursion_bps, 600)

    def test_counterfactual_labels_do_not_claim_causality(self) -> None:
        outcome = measure_horizon(
            self.trade,
            [PricePoint(self.at + timedelta(minutes=5), 110)],
            decision_at=self.at,
            horizon="5m",
            duration=timedelta(minutes=5),
        )
        assert outcome is not None
        self.assertEqual(
            classify_counterfactual(DecisionState.WAIT, outcome),
            CounterfactualClass.FALSE_VETO,
        )
        self.assertEqual(
            classify_counterfactual(DecisionState.ENTER, outcome),
            CounterfactualClass.TRUE_APPROVAL,
        )

    def test_counterfactual_respects_first_barrier_hit(self) -> None:
        target_then_stop = measure_horizon(
            self.trade,
            [
                PricePoint(self.at + timedelta(minutes=1), 111),
                PricePoint(self.at + timedelta(minutes=2), 94),
                PricePoint(self.at + timedelta(minutes=5), 96),
            ],
            decision_at=self.at,
            horizon="5m",
            duration=timedelta(minutes=5),
        )
        stop_then_target = measure_horizon(
            self.trade,
            [
                PricePoint(self.at + timedelta(minutes=1), 94),
                PricePoint(self.at + timedelta(minutes=2), 111),
                PricePoint(self.at + timedelta(minutes=5), 104),
            ],
            decision_at=self.at,
            horizon="5m",
            duration=timedelta(minutes=5),
        )
        assert target_then_stop is not None and stop_then_target is not None
        self.assertEqual(
            classify_counterfactual(DecisionState.ENTER, target_then_stop),
            CounterfactualClass.TRUE_APPROVAL,
        )
        self.assertEqual(
            classify_counterfactual(DecisionState.ENTER, stop_then_target),
            CounterfactualClass.FALSE_APPROVAL,
        )

    def test_unavailable_and_partial_actions_are_not_scored_as_binary_vetoes(self) -> None:
        outcome = measure_horizon(
            self.trade,
            [PricePoint(self.at + timedelta(minutes=5), 110)],
            decision_at=self.at,
            horizon="5m",
            duration=timedelta(minutes=5),
        )
        assert outcome is not None
        for decision in (DecisionState.UNAVAILABLE, DecisionState.REDUCE, DecisionState.EXIT):
            self.assertEqual(
                classify_counterfactual(decision, outcome),
                CounterfactualClass.INDETERMINATE,
            )

    def test_successful_veto_does_not_create_a_failure_correction(self) -> None:
        outcome = measure_horizon(
            self.trade,
            [PricePoint(self.at + timedelta(minutes=5), 90)],
            decision_at=self.at,
            horizon="5m",
            duration=timedelta(minutes=5),
        )
        assert outcome is not None
        classification = classify_counterfactual(DecisionState.VETO, outcome)
        failure = classify_failure(
            outcome=outcome,
            data_quality_status="GOOD",
            regime_changed=False,
            unexpected_event=False,
            liquidity_deteriorated=False,
            execution_slippage_bps=None,
            expected_slippage_bps=None,
            human_override=False,
            model_confidence=0.9,
            counterfactual=classification,
        )
        self.assertEqual(classification, CounterfactualClass.TRUE_VETO)
        self.assertEqual(failure, FailureClass.NONE)

    def test_failure_classification_prioritizes_data_quality(self) -> None:
        outcome = measure_horizon(
            self.trade,
            [PricePoint(self.at + timedelta(minutes=5), 90)],
            decision_at=self.at,
            horizon="5m",
            duration=timedelta(minutes=5),
        )
        assert outcome is not None
        failure = classify_failure(
            outcome=outcome,
            data_quality_status="DEGRADED",
            regime_changed=True,
            unexpected_event=False,
            liquidity_deteriorated=False,
            execution_slippage_bps=None,
            expected_slippage_bps=None,
            human_override=False,
            model_confidence=0.9,
        )
        self.assertEqual(failure, FailureClass.DATA_QUALITY)

    def test_similarity_suppresses_unsupported_statistics(self) -> None:
        history = [
            HistoricalState(
                str(index),
                {"trend": 1.0},
                {"TREND": 1.0},
                10.0,
                20.0,
                5.0,
                "2025",
            )
            for index in range(10)
        ]
        result = find_similar_states(
            {"trend": 1.0},
            {"TREND": 1.0},
            history,
            feature_keys=("trend",),
            regime_keys=("TREND",),
            minimum_sample=30,
        )
        self.assertFalse(result.available)
        self.assertEqual(result.sample_size, 10)
        self.assertIsNone(result.positive_rate)

    def test_historical_replay_blocks_lookahead(self) -> None:
        valid = ReplayDecisionInput(
            self.at,
            self.at,
            self.at,
            "decision-v1",
            ("funding-v1",),
        )
        valid.assert_no_lookahead()
        with self.assertRaisesRegex(ValueError, "requires source availability evidence"):
            valid.assert_no_lookahead(require_verified_availability=True)
        with self.assertRaises(ValueError):
            ReplayDecisionInput(
                self.at,
                self.at,
                self.at + timedelta(seconds=1),
                "decision-v1",
                ("funding-v1",),
            ).assert_no_lookahead()

    def test_walk_forward_windows_never_overlap_segments(self) -> None:
        timestamps = [self.at + timedelta(days=index) for index in range(20)]
        windows = walk_forward_windows(
            timestamps,
            train_size=8,
            validation_size=4,
            test_size=3,
        )
        self.assertGreaterEqual(len(windows), 2)
        for window in windows:
            self.assertLess(window.train_end, window.validation_start)
            self.assertLess(window.validation_end, window.test_start)

    def test_validation_assumptions_require_explicit_costs_and_policy(self) -> None:
        assumptions = ValidationAssumptions(
            fee_bps=5,
            slippage_bps=3,
            latency_ms=100,
            market_impact_model="sqrt-impact-v1",
            survivorship_policy="point-in-time universe",
            universe_as_of=self.at,
            random_seed=7,
        )
        assumptions.validate()
        with self.assertRaises(ValueError):
            ValidationAssumptions(
                fee_bps=-1,
                slippage_bps=0,
                latency_ms=0,
                market_impact_model="none",
                survivorship_policy="point-in-time",
                universe_as_of=self.at,
                random_seed=7,
            ).validate()


class ReplayAvailabilityTests(unittest.TestCase):
    def setUp(self) -> None:
        self.cutoff = datetime(2025, 5, 29, 20, 0, tzinfo=timezone.utc)
        self.tick = timedelta(milliseconds=1)
        self.original = ReplayEvidence(
            source_id="test-filings",
            record_id="company-quarter",
            revision="original",
            content_sha256="a" * 64,
            observed_at=self.cutoff - timedelta(days=30),
            published_at=self.cutoff - timedelta(days=3),
            acquired_at=self.cutoff - timedelta(days=3) + self.tick,
            admitted_at=self.cutoff - timedelta(days=3) + 2 * self.tick,
        )
        self.replay = ReplayDecisionInput(
            decision_at=self.cutoff + timedelta(minutes=1),
            feature_cutoff=self.cutoff,
            observation_max_timestamp=self.original.observed_at,
            model_version="decision-v1",
            feature_versions=("earnings-v1",),
            evidence=(self.original,),
        )

    def test_original_is_eligible_and_later_amendment_is_not(self) -> None:
        self.replay.assert_no_lookahead(require_verified_availability=True)
        amendment = replace(
            self.original,
            revision="amended",
            content_sha256="b" * 64,
            published_at=self.cutoff + self.tick,
            acquired_at=self.cutoff + 2 * self.tick,
            admitted_at=self.cutoff + 3 * self.tick,
        )
        self.assertLess(amendment.admitted_at, self.replay.decision_at)
        replay = replace(self.replay, evidence=(amendment,))
        with self.assertRaisesRegex(ValueError, "after the feature cutoff"):
            replay.assert_no_lookahead(require_verified_availability=True)

    def test_last_admission_sets_cutoff_even_for_an_older_observation(self) -> None:
        for offset in (-self.tick, timedelta(0), self.tick):
            with self.subTest(offset=offset):
                macro_vintage = replace(
                    self.original,
                    source_id="test-macro-vintages",
                    record_id="monthly-indicator",
                    revision="second-vintage",
                    observed_at=self.original.observed_at - timedelta(days=1),
                    published_at=self.cutoff - 3 * self.tick,
                    acquired_at=self.cutoff - 2 * self.tick,
                    admitted_at=self.cutoff + offset,
                )
                replay = replace(self.replay, evidence=(self.original, macro_vintage))
                if offset > timedelta(0):
                    with self.assertRaisesRegex(ValueError, "after the feature cutoff"):
                        replay.assert_no_lookahead(require_verified_availability=True)
                else:
                    replay.assert_no_lookahead(require_verified_availability=True)

    def test_late_receipt_rejects_a_version_published_before_cutoff(self) -> None:
        version = replace(
            self.original,
            revision="republished",
            published_at=self.cutoff - self.tick,
            acquired_at=self.cutoff + self.tick,
            admitted_at=self.cutoff + 2 * self.tick,
        )
        with self.assertRaisesRegex(ValueError, "after the feature cutoff"):
            replace(self.replay, evidence=(version,)).assert_no_lookahead(require_verified_availability=True)

    def test_candle_with_unknown_publication_stays_unverified(self) -> None:
        candle = replace(
            self.original,
            source_id="test-exchange",
            record_id="BTC-USDT-closed-candle",
            observed_at=self.cutoff - timedelta(minutes=1),
            published_at=None,
            acquired_at=self.cutoff - self.tick,
            admitted_at=self.cutoff,
        )
        replay = replace(self.replay, observation_max_timestamp=candle.observed_at, evidence=(candle,))
        replay.assert_no_lookahead()
        with self.assertRaisesRegex(ValueError, "requires the source publication time"):
            replay.assert_no_lookahead(require_verified_availability=True)
        delayed = replace(
            candle,
            acquired_at=self.cutoff + self.tick,
            admitted_at=self.cutoff + 2 * self.tick,
        )
        with self.assertRaisesRegex(ValueError, "after the feature cutoff"):
            replace(replay, evidence=(delayed,)).assert_no_lookahead()

    def test_native_archive_uses_recorded_admission_without_claiming_publication(self) -> None:
        cutoff_ms = int(self.cutoff.timestamp() * 1000)
        receipt = {
            "schema": "native-market-archive-clock-v1",
            "source_id": "binance_us",
            "record_id": f"SOLUSDT:1h:{cutoff_ms - 3_600_000}",
            "content_sha256": "c" * 64,
            "observed_at_ms": cutoff_ms - 3_600_000,
            "published_at_ms": None,
            "acquired_at_ms": cutoff_ms - 20,
            "admitted_at_ms": cutoff_ms,
        }
        record = ReplayEvidence.from_native_market_archive(receipt)
        self.assertEqual(record.acquired_at, self.cutoff - timedelta(milliseconds=20))
        self.assertEqual(record.admitted_at, self.cutoff)
        self.assertEqual(record.content_sha256, receipt["content_sha256"])
        replay = replace(self.replay, observation_max_timestamp=record.observed_at, evidence=(record,))
        replay.assert_no_lookahead()
        with self.assertRaisesRegex(ValueError, "after the feature cutoff"):
            replace(replay, feature_cutoff=self.cutoff - self.tick).assert_no_lookahead()
        with self.assertRaisesRegex(ValueError, "requires the source publication time"):
            replay.assert_no_lookahead(require_verified_availability=True)
        with self.assertRaisesRegex(ValueError, "unknown source publication time"):
            ReplayEvidence.from_native_market_archive({**receipt, "published_at_ms": cutoff_ms - 21})
        with self.assertRaisesRegex(ValueError, "integer millisecond timestamp"):
            ReplayEvidence.from_native_market_archive({**receipt, "admitted_at_ms": str(cutoff_ms)})

    def test_invalid_clock_order_identity_and_offsets_are_rejected(self) -> None:
        invalid = (
            ({"published_at": self.original.observed_at - self.tick}, "publication"),
            ({"published_at": self.original.acquired_at + self.tick}, "publication"),
            ({"acquired_at": self.original.admitted_at + self.tick}, "acquisition"),
            ({"admitted_at": self.original.admitted_at.replace(tzinfo=None)}, "timezone-aware"),
            ({"revision": " "}, "revision is required"),
            ({"content_sha256": "not-a-digest"}, "SHA-256"),
        )
        for changes, error in invalid:
            with self.subTest(changes=changes), self.assertRaisesRegex(ValueError, error):
                replace(self.original, **changes)
        with self.assertRaisesRegex(ValueError, "feature_cutoff must be timezone-aware"):
            replace(self.replay, feature_cutoff=self.cutoff.replace(tzinfo=None)).assert_no_lookahead(
                require_verified_availability=True
            )

    def test_evidence_matches_the_declared_observation_maximum(self) -> None:
        for timestamp in (self.original.observed_at - self.tick, self.original.observed_at + self.tick):
            with self.subTest(timestamp=timestamp), self.assertRaisesRegex(ValueError, "declared maximum"):
                replace(self.replay, observation_max_timestamp=timestamp).assert_no_lookahead(
                    require_verified_availability=True
                )

    def test_repeated_dst_hour_is_compared_as_an_absolute_instant(self) -> None:
        new_york = ZoneInfo("America/New_York")
        cutoff = datetime(2025, 11, 2, 1, 45, tzinfo=new_york, fold=0)
        admission = datetime(2025, 11, 2, 1, 15, tzinfo=new_york, fold=1)
        record = replace(self.original, admitted_at=admission)
        replay = replace(
            self.replay,
            decision_at=admission,
            feature_cutoff=cutoff,
            evidence=(record,),
        )
        with self.assertRaisesRegex(ValueError, "after the feature cutoff"):
            replay.assert_no_lookahead(require_verified_availability=True)


if __name__ == "__main__":
    unittest.main()
