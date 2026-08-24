import unittest

from veto_intelligence.regime_model_governance import MarketRegime, RegimeAuthority
from veto_intelligence.regime_policy import apply_regime_policy


class RegimePolicyTests(unittest.TestCase):
    def test_liquidity_stress_is_shadow_only(self):
        result = apply_regime_policy(
            regime=MarketRegime.LIQUIDITY_STRESS,
            requested=RegimeAuthority.LIVE_CANARY,
        )
        self.assertEqual(result.allowed, RegimeAuthority.SHADOW_ONLY)
        self.assertTrue(result.capped)

    def test_crisis_live_canary_is_capped_to_assisted(self):
        result = apply_regime_policy(
            regime=MarketRegime.CRISIS,
            requested=RegimeAuthority.LIVE_CANARY,
        )
        self.assertEqual(result.allowed, RegimeAuthority.ASSISTED)

    def test_trend_live_canary_can_remain_live_canary(self):
        result = apply_regime_policy(
            regime=MarketRegime.TREND,
            requested=RegimeAuthority.LIVE_CANARY,
        )
        self.assertEqual(result.allowed, RegimeAuthority.LIVE_CANARY)
        self.assertFalse(result.capped)

    def test_blocked_remains_blocked(self):
        result = apply_regime_policy(
            regime=MarketRegime.EVENT,
            requested=RegimeAuthority.BLOCKED,
        )
        self.assertEqual(result.allowed, RegimeAuthority.BLOCKED)


if __name__ == "__main__":
    unittest.main()
