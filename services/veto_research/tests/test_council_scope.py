import unittest
from veto_research.council_scope import specialist_evidence


class CouncilScopeTest(unittest.TestCase):
    def setUp(self):
        ids = ("MACRO", "RATES", "FX", "SEC_REVENUE", "SEC_OP_MARGIN", "SEC_FCF_MARGIN",
               "CRYPTO_CLOSE", "RISK_STRESS", "ENERGY_SPOT", "EQUITY_CLOSE")
        self.public = {"locale": "ru", "observations": [
            {"id": name, "status": "UNAVAILABLE" if name == "SEC_FCF_MARGIN" else "OBSERVED"}
            for name in ids], "geopolitics": {"status": "OBSERVED", "headlines": [{"id": "GEO_1"}]}}

    def test_specialists_receive_only_assigned_groups(self):
        for role, ids in {"analyst": ["MACRO", "RATES", "FX"],
                          "investment": ["SEC_REVENUE", "SEC_OP_MARGIN", "SEC_FCF_MARGIN"],
                          "digital_assets": ["CRYPTO_CLOSE"], "portfolio_risk": ["RISK_STRESS"],
                          "commodities": ["ENERGY_SPOT"], "equities": ["EQUITY_CLOSE"]}.items():
            data = specialist_evidence(role, self.public)
            self.assertEqual([r["id"] for r in data["observations"]], ids)
            self.assertEqual(data["geopolitics"], {"status": "NOT_REQUESTED", "headlines": []})
            self.assertEqual(data["locale"], "ru")

    def test_missing_sec_receipt_is_preserved(self):
        result = specialist_evidence("investment", self.public)
        self.assertEqual(result["observations"][-1]["status"], "UNAVAILABLE")

    def test_geo_only_and_full_review(self):
        result = specialist_evidence("geopolitics", self.public)
        self.assertEqual(result["observations"], [])
        self.assertEqual(result["geopolitics"], self.public["geopolitics"])
        for role in ("challenger", "synthesizer"):
            self.assertEqual(specialist_evidence(role, self.public), self.public)

    def test_unknown_role_is_rejected(self):
        with self.assertRaises(ValueError):
            specialist_evidence("unknown", self.public)
