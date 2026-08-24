import unittest
from decimal import Decimal

from veto_intelligence.regime_consensus import (
    RegimeConsensusState,
    RegimeVote,
    build_regime_consensus,
)
from veto_intelligence.regime_model_governance import MarketRegime


class RegimeConsensusTests(unittest.TestCase):
    def test_consensus_requires_weighted_majority(self):
        result = build_regime_consensus((
            RegimeVote("price_structure", MarketRegime.TREND, Decimal("0.90")),
            RegimeVote("volatility", MarketRegime.TREND, Decimal("0.80")),
            RegimeVote("macro", MarketRegime.RANGE, Decimal("0.65")),
        ))
        self.assertEqual(result.state, RegimeConsensusState.CONSENSUS)
        self.assertEqual(result.regime, MarketRegime.TREND)

    def test_detector_disagreement_returns_no_regime(self):
        result = build_regime_consensus((
            RegimeVote("a", MarketRegime.TREND, Decimal("0.80")),
            RegimeVote("b", MarketRegime.RANGE, Decimal("0.80")),
        ), consensus_share=Decimal("0.67"))
        self.assertEqual(result.state, RegimeConsensusState.DISAGREEMENT)
        self.assertIsNone(result.regime)

    def test_unhealthy_and_low_confidence_votes_are_excluded(self):
        result = build_regime_consensus((
            RegimeVote("a", MarketRegime.TREND, Decimal("0.90"), healthy=False),
            RegimeVote("b", MarketRegime.TREND, Decimal("0.50")),
            RegimeVote("c", MarketRegime.TREND, Decimal("0.90")),
        ), minimum_sources=2)
        self.assertEqual(result.state, RegimeConsensusState.INSUFFICIENT)

    def test_duplicate_sources_fail_closed(self):
        with self.assertRaises(ValueError):
            build_regime_consensus((
                RegimeVote("same", MarketRegime.TREND, Decimal("0.80")),
                RegimeVote("same", MarketRegime.TREND, Decimal("0.90")),
            ))


if __name__ == "__main__":
    unittest.main()
