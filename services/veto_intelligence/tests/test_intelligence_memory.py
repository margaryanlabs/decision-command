import unittest

from veto_intelligence.intelligence_memory import IntelligenceOutcome, summarize_source_performance


class IntelligenceMemoryTests(unittest.TestCase):
    def test_small_sample_is_suppressed(self) -> None:
        rows = [IntelligenceOutcome("a", "source-a", "USEFUL_EARLY_SIGNAL", 0.8)] * 5
        result = summarize_source_performance(rows, minimum_sample=20)[0]
        self.assertIsNone(result.reliability_score)
        self.assertEqual(result.n, 5)

    def test_useful_source_scores_above_noisy_source(self) -> None:
        useful = []
        noisy = []
        for index in range(30):
            useful.append(
                IntelligenceOutcome(
                    f"u-{index}",
                    "useful",
                    "PREVENTED_LOSS" if index % 3 == 0 else "USEFUL_EARLY_SIGNAL",
                    0.8,
                    lead_time_seconds=600,
                    changed_decision=index % 2 == 0,
                )
            )
            noisy.append(
                IntelligenceOutcome(
                    f"n-{index}",
                    "noisy",
                    "FALSE_ALARM" if index < 20 else "NON_MATERIAL",
                    0.2,
                    lead_time_seconds=30,
                    changed_decision=False,
                )
            )
        results = {row.source: row for row in summarize_source_performance(useful + noisy)}
        self.assertGreater(results["useful"].reliability_score or 0, results["noisy"].reliability_score or 0)
        self.assertGreater(results["useful"].prevented_loss_rate or 0, 0)

    def test_invalid_materiality_rejected(self) -> None:
        with self.assertRaises(ValueError):
            IntelligenceOutcome("a", "source", "FALSE_ALARM", 1.5)


if __name__ == "__main__":
    unittest.main()
