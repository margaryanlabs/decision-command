import json
import unittest
from threading import Lock
from veto_research.research_council import ROLES, run_council

IDS = ("MACRO", "RATES", "FX", "SEC_REVENUE", "SEC_OP_MARGIN", "SEC_FCF_MARGIN",
       "CRYPTO_CLOSE", "CRYPTO_RETURN20", "CRYPTO_VOL20", "RISK_CORRELATION20",
       "RISK_DRAWDOWN20", "RISK_STRESS", "RISK_CONCENTRATION", "ENERGY_SPOT",
       "ENERGY_RETURN20", "ENERGY_RANGE20", "EQUITY_CLOSE", "EQUITY_RETURN20",
       "EQUITY_DRAWDOWN20")
GEO = {"status": "OBSERVED", "headlines": [{"id": "GEO_1", "title": "Fixture headline"}]}


class FakeResponse:
    def __init__(self, role, fail):
        self.role = role
        self.fail = fail

    def raise_for_status(self):
        pass

    def json(self):
        return {"status": "incomplete" if self.fail else "completed", "id": "fixture_" + self.role,
                "output": [{"type": "message", "content": [{"type": "output_text", "text": self.role}]}]}


class FakeClient:
    def __init__(self, fail=None):
        self.fail = fail
        self.calls = []
        self.lock = Lock()

    def post(self, url, headers, json):
        role = next(name for name, instructions in ROLES.items() if json["instructions"].endswith(instructions))
        with self.lock:
            self.calls.append((role, json))
        return FakeResponse(role, role == self.fail)


def rows(missing=()):
    return [{"id": name, "status": "UNAVAILABLE" if name in missing else "OBSERVED",
             "value": None if name in missing else 1} for name in IDS]


class CouncilIntegrationTest(unittest.TestCase):
    def test_full_nine_roles_and_nineteen_receipts(self):
        client = FakeClient()
        result = run_council(client, "fixture", "fixture", "en", rows(), GEO)
        self.assertEqual(len(client.calls), 9)
        self.assertEqual({role for role, _ in client.calls}, set(ROLES))
        self.assertEqual(client.calls[-1][0], "synthesizer")
        for role, request in client.calls[:-1]:
            payload = json.loads(request["input"])
            self.assertNotIn("analyses", payload)
            self.assertFalse(request["store"])
            if role == "investment":
                self.assertEqual([row["id"] for row in payload["observations"]],
                                 ["SEC_REVENUE", "SEC_OP_MARGIN", "SEC_FCF_MARGIN"])
                self.assertEqual(payload["geopolitics"]["status"], "NOT_REQUESTED")
            if role == "challenger":
                self.assertEqual(len(payload["observations"]), 19)
        self.assertEqual(len(json.loads(client.calls[-1][1]["input"])["analyses"]), 8)
        self.assertEqual(result["status"], "COMPLETED")
        self.assertEqual(result["evidence_coverage"]["status"], "COMPLETE")
        self.assertEqual(result["evidence_coverage"]["observed"], 19)
        self.assertFalse(result["authorizes_trade"])
        self.assertEqual(result["decision"], "WAIT")

    def test_partial_evidence_not_full_coverage(self):
        missing = ("EQUITY_CLOSE", "EQUITY_RETURN20", "EQUITY_DRAWDOWN20")
        result = run_council(FakeClient(), "fixture", "fixture", "ru", rows(missing),
                             {"status": "UNAVAILABLE", "headlines": []})
        self.assertEqual(result["status"], "COMPLETED")
        self.assertEqual(result["evidence_coverage"], {"status": "PARTIAL", "requested": 19,
                         "observed": 16, "missing_ids": list(missing), "geopolitics_status": "UNAVAILABLE"})
        self.assertNotIn("equities", {stage["role"] for stage in result["stages"]})

    def test_failed_specialist_blocks_synthesis(self):
        client = FakeClient(fail="equities")
        result = run_council(client, "fixture", "fixture", "en", rows(), GEO)
        self.assertEqual(len(client.calls), 8)
        self.assertEqual(result["status"], "INCOMPLETE")
        self.assertEqual(result["evidence_coverage"]["status"], "COMPLETE")
        self.assertEqual(result["stages"][-1]["status"], "BLOCKED")

    def test_no_observed_evidence_no_provider_calls(self):
        client = FakeClient()
        result = run_council(client, "fixture", "fixture", "en", rows(IDS))
        self.assertFalse(client.calls)
        self.assertEqual(result["evidence_coverage"]["status"], "NONE")
        self.assertEqual(result["status"], "INCOMPLETE")
