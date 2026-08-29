import unittest

from veto_intelligence.autonomy_closed_loop_runner import (
    PaperEvidenceSample,
    summarize_paper_samples,
)


class AutonomyClosedLoopTests(unittest.TestCase):
    def sample(
        self,
        *,
        mode: str = "ALGORITHMIC_PAPER",
        strategy_id: str = "trend-follow",
        strategy_family: str | None = "TREND",
        market_regime: str = "TRENDING",
        horizon: int = 60,
        expected: float = 12.0,
        predicted: float = 3.0,
        modeled: float = 4.0,
        observed: float = 10.0,
    ) -> PaperEvidenceSample:
        return PaperEvidenceSample(
            mode=mode,
            strategy_id=strategy_id,
            strategy_family=strategy_family,
            market_regime=market_regime,
            observation_horizon_seconds=horizon,
            expected_edge_bps=expected,
            predicted_cost_bps=predicted,
            modeled_cost_bps=modeled,
            signed_post_fill_return_bps=observed,
            paper_net_edge_bps=observed - modeled,
        )

    def test_small_sample_never_becomes_authoritative(self) -> None:
        summary = summarize_paper_samples([self.sample() for _ in range(39)])
        self.assertEqual(summary.sample_status, "INSUFFICIENT_HISTORY")
        self.assertFalse(summary.grants_execution_authority)
        self.assertEqual(summary.evidence_class, "PAPER_EXECUTION_EVIDENCE")

    def test_minimum_sample_is_only_observed_paper_evidence(self) -> None:
        summary = summarize_paper_samples([self.sample() for _ in range(40)])
        self.assertEqual(summary.sample_status, "OBSERVED_PAPER_SAMPLE")
        self.assertFalse(summary.grants_execution_authority)

    def test_metrics_are_aggregated_without_double_counting_cost(self) -> None:
        rows = [
            self.sample(expected=15.0, predicted=3.0, modeled=4.0, observed=12.0),
            self.sample(expected=9.0, predicted=2.0, modeled=3.0, observed=-1.0),
        ]
        summary = summarize_paper_samples(rows, minimum_sample=2)
        self.assertEqual(summary.mean_expected_edge_bps, 12.0)
        self.assertEqual(summary.mean_predicted_cost_bps, 2.5)
        self.assertEqual(summary.mean_modeled_cost_bps, 3.5)
        self.assertEqual(summary.mean_signed_post_fill_return_bps, 5.5)
        self.assertEqual(summary.mean_paper_net_edge_bps, 2.0)
        self.assertEqual(summary.positive_net_edge_rate, 0.5)

    def test_different_modes_cannot_share_a_segment(self) -> None:
        with self.assertRaises(ValueError):
            summarize_paper_samples(
                [self.sample(mode="ALGORITHMIC_PAPER"), self.sample(mode="EXECUTION_AGENT")]
            )

    def test_different_strategy_family_cannot_share_a_segment(self) -> None:
        with self.assertRaises(ValueError):
            summarize_paper_samples(
                [self.sample(strategy_family="TREND"), self.sample(strategy_family="MEAN_REVERSION")]
            )

    def test_different_horizons_cannot_share_a_segment(self) -> None:
        with self.assertRaises(ValueError):
            summarize_paper_samples([self.sample(horizon=60), self.sample(horizon=300)])

    def test_invalid_minimum_sample_is_rejected(self) -> None:
        with self.assertRaises(ValueError):
            summarize_paper_samples([self.sample()], minimum_sample=0)

    def test_empty_sample_is_rejected(self) -> None:
        with self.assertRaises(ValueError):
            summarize_paper_samples([])


if __name__ == "__main__":
    unittest.main()
