import json
import unittest
from threading import Lock
from veto_research.research_council import run_council, council_roles, specialist_payload

class Response:
    def __init__(self, role, status="completed"):
        self.role, self.status = role, status
    def raise_for_status(self):
        pass
    def json(self):
        return {"status": self.status, "id": "resp_" + self.role, "output": [
            {"type": "message", "content": [{"type": "output_text", "text": "Evidence assessment " + self.role}]}
        ]}

class FakeClient:
    def __init__(self, fail=None):
        self.calls, self.lock, self.fail = [], Lock(), fail
    def post(self, url, headers, json):
        content = __import__("json").loads(json["input"])
        role = "synthesizer" if "analyses" in content else "analyst" if "Describe the observed" in json["instructions"] else "investment" if "Independently analyze only SEC" in json["instructions"] else "digital_assets" if "Independently assess only" in json["instructions"] else "portfolio_risk" if "Assess only the hypothetical" in json["instructions"] else "commodities" if "Analyze only the EIA" in json["instructions"] else "geopolitics" if "Assess only the supplied GEO" in json["instructions"] else "equities" if "Assess only EQUITY_CLOSE" in json["instructions"] else "challenger"
        with self.lock:
            self.calls.append((role, content, json))
        return Response(role, "incomplete" if role == self.fail else "completed")

class CouncilTest(unittest.TestCase):
    def setUp(self):
        self.rows = [{"id":"MACRO","status":"OBSERVED","value":2.1},
                     {"id":"RATES","status":"OBSERVED","value":4.2},
                     {"id":"FX","status":"UNAVAILABLE","value":None}]
    def test_independence_and_synthesis(self):
        client = FakeClient()
        result = run_council(client, "fixture-key", "fixture-model", "en", self.rows)
        self.assertEqual(result["status"], "COMPLETED")
        self.assertEqual({c[0] for c in client.calls[:2]}, {"analyst", "challenger"})
        self.assertNotIn("analyses", client.calls[0][1])
        self.assertNotIn("analyses", client.calls[1][1])
        self.assertEqual(client.calls[2][0], "synthesizer")
        self.assertEqual(len(client.calls[2][1]["analyses"]), 2)
        self.assertTrue(all(c[2]["store"] is False for c in client.calls))
        self.assertEqual(result["decision"], "WAIT")
        self.assertFalse(result["authorizes_trade"])
        self.assertEqual(len(result["evidence_hash"]), 64)
    def test_failed_agent_blocks_synthesis(self):
        client = FakeClient("challenger")
        result = run_council(client, "fixture", "fixture", "ru", self.rows)
        self.assertEqual(len(client.calls), 2)
        self.assertEqual(result["status"], "INCOMPLETE")
        self.assertEqual(result["stages"][-1]["status"], "BLOCKED")
    def test_no_evidence_no_model_calls(self):
        client = FakeClient()
        result = run_council(client, "fixture", "fixture", "en", self.rows[:1])
        self.assertEqual(client.calls, [])
        self.assertEqual(result["status"], "INCOMPLETE")
        self.assertTrue(all(s["status"] == "BLOCKED" for s in result["stages"]))

    def test_specialist_and_call_budget(self):
        rows = self.rows + [{"id":"SEC_REVENUE","status":"OBSERVED","value":100}]
        client = FakeClient()
        result = run_council(client, "fixture", "fixture", "en", rows)
        self.assertEqual(len(client.calls), 4)
        self.assertEqual({c[0] for c in client.calls[:3]}, {"analyst", "challenger", "investment"})
        self.assertEqual(client.calls[-1][0], "synthesizer")
        self.assertEqual(result["status"], "COMPLETED")

    def test_one_filing_not_multiple_independent_sources(self):
        rows = [{"id":name,"status":"OBSERVED","value":100}
                for name in ("SEC_REVENUE","SEC_OP_MARGIN","SEC_FCF_MARGIN")]
        self.assertEqual(council_roles(rows), [])
        client = FakeClient()
        result = run_council(client, "fixture", "fixture", "en", rows)
        self.assertEqual(client.calls, [])
        self.assertEqual(result["status"], "INCOMPLETE")

    def test_digital_asset_specialist_and_full_budget(self):
        rows = self.rows + [{"id":"SEC_REVENUE","status":"OBSERVED","value":100},
                            {"id":"CRYPTO_CLOSE","status":"OBSERVED","value":120}]
        client = FakeClient()
        result = run_council(client, "fixture", "fixture", "en", rows)
        self.assertEqual(len(client.calls), 5)
        self.assertEqual({c[0] for c in client.calls[:4]}, {"analyst","challenger","investment","digital_assets"})
        self.assertEqual(client.calls[-1][0], "synthesizer")
        self.assertEqual(result["status"], "COMPLETED")

    def test_crypto_metrics_not_independent_sources(self):
        rows = [{"id":name,"status":"OBSERVED","value":100}
                for name in ("CRYPTO_CLOSE","CRYPTO_RETURN20","CRYPTO_VOL20")]
        self.assertEqual(council_roles(rows), [])

    def test_portfolio_specialist_budget(self):
        rows = self.rows + [{"id":"SEC_REVENUE","status":"OBSERVED","value":100},
                            {"id":"CRYPTO_CLOSE","status":"OBSERVED","value":120},
                            {"id":"RISK_DRAWDOWN20","status":"OBSERVED","value":-12}]
        client = FakeClient()
        result = run_council(client, "fixture", "fixture", "en", rows)
        self.assertEqual(len(client.calls), 6)
        self.assertIn("portfolio_risk", {c[0] for c in client.calls[:5]})
        self.assertEqual(result["status"], "COMPLETED")

    def test_crypto_risk_not_independent_family(self):
        self.assertEqual(council_roles([{"id":"CRYPTO_CLOSE","status":"OBSERVED"},
                                        {"id":"RISK_STRESS","status":"OBSERVED"}]), [])

    def test_energy_specialist_and_family(self):
        rows = self.rows + [{"id":"ENERGY_SPOT","status":"OBSERVED","value":80},
                            {"id":"ENERGY_RETURN20","status":"OBSERVED","value":5}]
        client = FakeClient()
        result = run_council(client, "fixture", "fixture", "en", rows)
        self.assertEqual(len(client.calls), 4)
        self.assertIn("commodities", {c[0] for c in client.calls[:3]})
        self.assertEqual(result["status"], "COMPLETED")
        self.assertEqual(council_roles(rows[-2:]), [])

    def test_geopolitics_uses_attributed_headlines(self):
        geo = {"status":"OBSERVED","headlines":[{"id":"GEO_1","title":"Tariffs discussed"}]}
        client = FakeClient()
        result = run_council(client, "fixture", "fixture", "en", self.rows, geo)
        self.assertEqual(len(client.calls), 4)
        self.assertIn("geopolitics", {c[0] for c in client.calls[:3]})
        self.assertEqual(result["geopolitics"], geo)
        self.assertEqual(council_roles(self.rows, {"status":"EMPTY","headlines":[]}), ["analyst","challenger"])
        self.assertEqual(council_roles(self.rows[:1], geo), [])

    def test_equities_specialist_and_family(self):
        rows = self.rows + [{"id":"EQUITY_CLOSE","status":"OBSERVED","value":120},
                            {"id":"EQUITY_RETURN20","status":"OBSERVED","value":5}]
        client = FakeClient()
        result = run_council(client, "fixture", "fixture", "en", rows)
        self.assertEqual(len(client.calls), 4)
        self.assertIn("equities", {c[0] for c in client.calls[:3]})
        self.assertEqual(result["status"], "COMPLETED")
        self.assertEqual(council_roles(rows[-2:]), [])

    def test_role_scoped_evidence_and_independent_challenge(self):
        rows = self.rows + [{"id":"SEC_REVENUE","status":"OBSERVED","value":100},
                            {"id":"CRYPTO_CLOSE","status":"OBSERVED","value":120},
                            {"id":"RISK_DRAWDOWN20","status":"OBSERVED","value":-12},
                            {"id":"ENERGY_SPOT","status":"OBSERVED","value":80},
                            {"id":"EQUITY_CLOSE","status":"OBSERVED","value":90}]
        geo = {"status":"OBSERVED","headlines":[{"id":"GEO_1","title":"Tariffs discussed"}]}
        client = FakeClient()
        result = run_council(client, "fixture", "fixture", "en", rows, geo)
        calls = {role: payload for role, payload, _ in client.calls}
        self.assertEqual(len(client.calls), 9)
        expected = {"analyst": ["MACRO","RATES","FX"], "investment":["SEC_REVENUE"],
                    "digital_assets":["CRYPTO_CLOSE"], "portfolio_risk":["CRYPTO_CLOSE","RISK_DRAWDOWN20"],
                    "commodities":["ENERGY_SPOT"], "equities":["EQUITY_CLOSE"], "geopolitics":[]}
        for role, ids in expected.items():
            self.assertEqual([row["id"] for row in calls[role]["observations"]], ids)
            self.assertEqual(calls[role]["geopolitics"], geo if role == "geopolitics" else {"status":"NOT_REQUESTED","headlines":[]})
            self.assertNotIn("analyses", calls[role])
        self.assertEqual(calls["challenger"]["observations"], rows)
        self.assertEqual(calls["challenger"]["geopolitics"], geo)
        self.assertEqual(len(calls["synthesizer"]["analyses"]), 8)
        self.assertEqual(result["status"], "COMPLETED")

    def test_empty_provider_response_id_blocks_synthesis(self):
        class EmptyIdClient(FakeClient):
            def post(self, url, headers, json):
                response = super().post(url, headers, json)
                if response.role == "challenger":
                    original = response.json
                    response.json = lambda: {**original(), "id": " "}
                return response
        client = EmptyIdClient()
        result = run_council(client, "fixture", "fixture", "en", self.rows)
        self.assertEqual(result["status"], "INCOMPLETE")
        self.assertEqual(result["stages"][-1]["status"], "BLOCKED")
        self.assertEqual(len(client.calls), 2)

if __name__ == "__main__":
    unittest.main()
