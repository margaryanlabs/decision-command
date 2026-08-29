import unittest
from datetime import datetime, timedelta, timezone
from math import exp

from veto_intelligence.portfolio_correlation import PriceObservation, build_empirical_correlations


class PortfolioCorrelationTests(unittest.TestCase):
    def test_builds_positive_and_negative_empirical_pairs(self):
        start = datetime(2026, 8, 28, tzinfo=timezone.utc)
        rows = []
        btc = 100.0
        eth = 200.0
        sol = 50.0
        for index in range(40):
            shock = 0.002 if index % 2 == 0 else -0.001
            btc *= exp(shock)
            eth *= exp(shock * 0.95)
            sol *= exp(-shock)
            ts = start + timedelta(minutes=5 * index)
            rows.extend([
                PriceObservation("BTC", ts, btc),
                PriceObservation("ETH", ts, eth),
                PriceObservation("SOL", ts, sol),
            ])

        evidence = build_empirical_correlations(rows, minimum_return_samples=24)
        self.assertGreater(evidence.correlations[("BTC", "ETH")], 0.95)
        self.assertLess(evidence.correlations[("BTC", "SOL")], -0.95)
        self.assertEqual(evidence.correlations[("BTC", "BTC")], 1.0)
        self.assertGreaterEqual(evidence.sample_counts[("BTC", "ETH")], 24)

    def test_refuses_pair_when_aligned_sample_is_too_small(self):
        start = datetime(2026, 8, 28, tzinfo=timezone.utc)
        rows = []
        for index in range(10):
            ts = start + timedelta(minutes=5 * index)
            rows.append(PriceObservation("BTC", ts, 100 + index))
            rows.append(PriceObservation("ETH", ts, 200 + index * 2))

        evidence = build_empirical_correlations(rows, minimum_return_samples=24)
        self.assertNotIn(("BTC", "ETH"), evidence.correlations)

    def test_large_observation_gap_is_not_turned_into_one_return(self):
        start = datetime(2026, 8, 28, tzinfo=timezone.utc)
        rows = [
            PriceObservation("BTC", start, 100.0),
            PriceObservation("BTC", start + timedelta(minutes=60), 120.0),
        ]
        evidence = build_empirical_correlations(rows, minimum_return_samples=2)
        self.assertNotIn(("BTC", "BTC"), evidence.correlations)

    def test_matrix_freshness_uses_oldest_latest_constituent(self):
        start = datetime(2026, 8, 28, tzinfo=timezone.utc)
        rows = []
        btc = 100.0
        eth = 200.0
        for index in range(30):
            ts = start + timedelta(minutes=5 * index)
            btc *= exp(0.001 if index % 2 == 0 else -0.0005)
            eth *= exp(0.0009 if index % 2 == 0 else -0.00045)
            rows.append(PriceObservation("BTC", ts, btc))
            rows.append(PriceObservation("ETH", ts, eth))
        rows.append(PriceObservation("BTC", start + timedelta(hours=8), btc * 1.01))

        evidence = build_empirical_correlations(rows, minimum_return_samples=24)
        expected_eth_latest = start + timedelta(minutes=5 * 29)
        self.assertEqual(evidence.latest_observed_at, expected_eth_latest)


if __name__ == "__main__":
    unittest.main()
