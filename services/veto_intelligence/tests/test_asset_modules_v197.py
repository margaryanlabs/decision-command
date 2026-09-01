import unittest

from veto_intelligence.asset_modules import ASSET_MODULE_REGISTRY_VERSION, AssetModuleRegistry, ModuleState


class AssetModuleRegistryV197Tests(unittest.TestCase):
    def setUp(self) -> None:
        self.registry = AssetModuleRegistry()

    def test_registry_version_is_v2(self) -> None:
        self.assertEqual(ASSET_MODULE_REGISTRY_VERSION, "asset-modules-v2")

    def test_primary_crypto_remains_active(self) -> None:
        crypto = self.registry.get("crypto-core")
        self.assertEqual(crypto.state, ModuleState.ACTIVE)
        self.assertEqual(crypto.assets, ("BTC", "ETH", "SOL"))
        self.assertIn("fresh canonical admission", crypto.admission_requirements)

    def test_equities_do_not_reuse_crypto_decision_model(self) -> None:
        equities = self.registry.get("equity-risk-context")
        crypto = self.registry.get("crypto-core")
        self.assertEqual(equities.asset_class, "equity")
        self.assertNotEqual(equities.decision_model, crypto.decision_model)
        self.assertIn("point-in-time fundamentals", equities.admission_requirements)

    def test_indices_are_separate_from_single_stock_model(self) -> None:
        indices = self.registry.get("index-risk-context")
        self.assertEqual(indices.asset_class, "index")
        self.assertIn("SPX", indices.assets)
        self.assertIn("breadth", indices.feature_families)
        self.assertIn("constituent point-in-time membership", indices.admission_requirements)

    def test_gold_keeps_dedicated_factor_model(self) -> None:
        gold = self.registry.get("gold")
        self.assertEqual(gold.state, ModuleState.ENGINE_READY)
        self.assertEqual(gold.decision_model, "gold-factor-v1")
        self.assertIn("curve", gold.feature_families)

    def test_rwa_is_contract_required_not_live(self) -> None:
        rwa = self.registry.get("rwa-intelligence")
        self.assertEqual(rwa.asset_class, "rwa")
        self.assertEqual(rwa.state, ModuleState.CONTRACT_REQUIRED)
        self.assertIn("legal_structure", rwa.feature_families)
        self.assertIn("reserve/collateral verification", rwa.admission_requirements)
        self.assertNotEqual(rwa.state, ModuleState.ACTIVE)

    def test_asset_lookup_returns_expected_modules(self) -> None:
        btc_modules = {row.module_id for row in self.registry.for_asset("btc")}
        xau_modules = {row.module_id for row in self.registry.for_asset("XAU")}
        nvda_modules = {row.module_id for row in self.registry.for_asset("NVDA")}
        rwa_modules = {row.module_id for row in self.registry.for_asset("TBILL-RWA")}

        self.assertIn("crypto-core", btc_modules)
        self.assertIn("gold", xau_modules)
        self.assertIn("equity-risk-context", nvda_modules)
        self.assertIn("rwa-intelligence", rwa_modules)


if __name__ == "__main__":
    unittest.main()
