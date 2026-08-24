import unittest
from decimal import Decimal

from veto_intelligence.model_weight_versions import create_weight_version
from veto_intelligence.regime_model_governance import MarketRegime
from veto_intelligence.regime_weight_registry import RegimeWeightBinding, RegimeWeightRegistry


class RegimeWeightRegistryTests(unittest.TestCase):
    def test_resolves_weights_per_regime(self):
        trend = create_weight_version(
            version_id="trend-v1",
            weights={"liquidity": Decimal("0.7"), "macro": Decimal("0.3")},
        )
        crisis = create_weight_version(
            version_id="crisis-v1",
            weights={"liquidity": Decimal("0.3"), "macro": Decimal("0.7")},
        )
        registry = RegimeWeightRegistry((
            RegimeWeightBinding(MarketRegime.TREND, trend),
            RegimeWeightBinding(MarketRegime.CRISIS, crisis),
        ))
        self.assertNotEqual(registry.resolve_weights(MarketRegime.TREND), registry.resolve_weights(MarketRegime.CRISIS))

    def test_same_version_cannot_be_shared_across_regimes(self):
        shared = create_weight_version(
            version_id="shared-v1",
            weights={"liquidity": Decimal("1")},
        )
        registry = RegimeWeightRegistry((RegimeWeightBinding(MarketRegime.TREND, shared),))
        with self.assertRaises(ValueError):
            registry.bind(MarketRegime.CRISIS, shared)

    def test_unknown_regime_binding_fails_closed(self):
        registry = RegimeWeightRegistry()
        with self.assertRaises(KeyError):
            registry.resolve_weights(MarketRegime.EVENT)


if __name__ == "__main__":
    unittest.main()
