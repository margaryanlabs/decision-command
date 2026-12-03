from __future__ import annotations

import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.decision_object import DecisionState, Direction, TradeProposal
from veto_intelligence.historical import (
    ReplayDecisionInput,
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
            maximum_gap=timedelta(minutes=3),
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
            [PricePoint(self.at + timedelta(minutes=5), 110, self.at, 100, 110)],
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
            maximum_gap=timedelta(minutes=3),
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
            maximum_gap=timedelta(minutes=3),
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
            [PricePoint(self.at + timedelta(minutes=5), 90, self.at, 90, 100)],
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
            [PricePoint(self.at + timedelta(minutes=5), 90, self.at, 90, 100)],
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

    def test_sparse_path_retains_return_and_leaves_barrier_results_unknown(self) -> None:
        end = self.at + timedelta(hours=1)
        sparse = [PricePoint(self.at, 100), PricePoint(end, 101)]
        with_stop = [*sparse, PricePoint(self.at + timedelta(minutes=30), 94)]
        for points, expected_stop in ((sparse, None), (with_stop, True)):
            with self.subTest(expected_stop=expected_stop):
                outcome = measure_horizon(
                    self.trade, points, decision_at=self.at, horizon="1h",
                    duration=timedelta(hours=1), maximum_gap=timedelta(seconds=5),
                )
                assert outcome is not None and outcome.path_coverage is not None
                self.assertEqual(outcome.signed_return_bps, 100)
                self.assertIs(outcome.stop_hit, expected_stop)
                self.assertIsNone(outcome.target_hit)
                self.assertIsNone(outcome.time_to_stop_seconds)
                self.assertFalse(outcome.path_coverage.complete)
                self.assertEqual(classify_counterfactual(DecisionState.ENTER, outcome),
                                 CounterfactualClass.INDETERMINATE)

    def test_gap_policy_includes_the_start_and_end_of_the_window(self) -> None:
        end = self.at + timedelta(seconds=10)
        for start_offset, end_offset, covered in ((5, 10, True), (5.001, 10, False), (0, 4.999, False)):
            with self.subTest(start_offset=start_offset, end_offset=end_offset):
                outcome = measure_horizon(
                    self.trade,
                    [PricePoint(self.at + timedelta(seconds=start_offset), 100),
                     PricePoint(self.at + timedelta(seconds=end_offset), 101),
                     PricePoint(end + timedelta(seconds=1), 90)],
                    decision_at=self.at, horizon="test", duration=timedelta(seconds=10),
                    maximum_gap=timedelta(seconds=5),
                )
                assert outcome is not None and outcome.path_coverage is not None
                self.assertIs(outcome.path_coverage.complete, covered)
                self.assertIs(outcome.stop_hit, False if covered else None)
                self.assertEqual(outcome.future_price, 101)

    def test_bar_ranges_capture_both_touches_without_an_invented_order(self) -> None:
        end = self.at + timedelta(minutes=5)
        bar = PricePoint(end, 101, self.at, 94, 111)
        outcome = measure_horizon(
            self.trade, [bar, bar], decision_at=self.at, horizon="5m", duration=timedelta(minutes=5),
        )
        assert outcome is not None and outcome.path_coverage is not None
        self.assertTrue(outcome.path_coverage.complete)
        self.assertEqual(outcome.path_coverage.observations, 1)
        self.assertTrue(outcome.stop_hit)
        self.assertTrue(outcome.target_hit)
        self.assertIsNone(outcome.time_to_stop_seconds)
        self.assertIsNone(outcome.time_to_target_seconds)
        self.assertEqual(classify_counterfactual(DecisionState.ENTER, outcome), CounterfactualClass.INDETERMINATE)
        self.assertIsNone(measure_horizon(
            self.trade, [bar, PricePoint(end, 101, self.at, 98, 111)],
            decision_at=self.at, horizon="5m", duration=timedelta(minutes=5),
        ))

    def test_contiguous_bars_establish_order_with_shuffled_inputs(self) -> None:
        middle = self.at + timedelta(minutes=2)
        end = self.at + timedelta(minutes=5)
        stop_bar = PricePoint(middle, 98, self.at, 94, 103)
        target_bar = PricePoint(end, 102, middle, 99, 111)
        outcome = measure_horizon(
            self.trade, [target_bar, stop_bar], decision_at=self.at, horizon="5m", duration=timedelta(minutes=5),
        )
        assert outcome is not None
        self.assertEqual(classify_counterfactual(DecisionState.ENTER, outcome), CounterfactualClass.FALSE_APPROVAL)

    def test_bar_overlapping_decision_cannot_supply_barrier_evidence(self) -> None:
        end = self.at + timedelta(minutes=5)
        outcome = measure_horizon(
            self.trade,
            [PricePoint(self.at + timedelta(minutes=1), 100, self.at - timedelta(minutes=1), 90, 112),
             PricePoint(end, 101)],
            decision_at=self.at, horizon="5m", duration=timedelta(minutes=5),
        )
        assert outcome is not None
        self.assertIsNone(outcome.stop_hit)
        self.assertIsNone(outcome.target_hit)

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


if __name__ == "__main__":
    unittest.main()
