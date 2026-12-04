"""Exercise maximum supported Council scope without spending model quota or calling a provider."""
import os
import unittest
from unittest.mock import patch
from uuid import UUID

from pydantic import ValidationError
from veto_research import api, copilot
from veto_research.research_council import council_roles

IDS = (
    "MACRO", "RATES", "FX",
    "SEC_REVENUE", "SEC_OP_MARGIN", "SEC_FCF_MARGIN",
    "CRYPTO_CLOSE", "CRYPTO_RETURN20", "CRYPTO_VOL20",
    "RISK_CORRELATION20", "RISK_DRAWDOWN20", "RISK_STRESS", "RISK_CONCENTRATION",
    "ENERGY_SPOT", "ENERGY_RETURN20", "ENERGY_RANGE20",
    "EQUITY_CLOSE", "EQUITY_RETURN20", "EQUITY_DRAWDOWN20",
)
ACTOR = UUID("11111111-1111-4111-8111-111111111111")

def unavailable(id):
    return dict(id=id, status="UNAVAILABLE", source="Official", sourceUrl=None,
                period=None, retrievedAt=None, value=None, unit=None, detail=None)

class CouncilScopeTest(unittest.TestCase):
    def test_full_scope_passes_request_and_handler_without_evidence(self):
        request = api.CouncilRequest(locale="en", observations=[unavailable(id) for id in IDS])
        self.assertEqual(len(request.observations), 19)
        with patch.dict(os.environ, {"VETO_GLOBAL_COUNCIL_ENABLED":"true",
                                      "VETO_GLOBAL_COUNCIL_MEMORY_ENABLED":"false"}), \
             patch.object(copilot, "active_provider", return_value="fixture-only"), \
             patch.object(api.httpx, "Client") as client, \
             patch.object(api.db, "session") as session:
            result = api.global_council(request, ACTOR)
        self.assertEqual(result["status"], "INCOMPLETE")
        self.assertEqual(result["decision"], "WAIT")
        self.assertFalse(result["authorizes_trade"])
        client.return_value.__enter__.return_value.post.assert_not_called()
        session.assert_not_called()

    def test_headline_model_use_requires_explicit_approval_before_provider(self):
        request = api.CouncilRequest(locale="en", observations=[unavailable(id) for id in IDS[:3]],
            geopolitics={"status":"OBSERVED","headlines":[{"id":"GEO_1","title":"Tariffs discussed",
            "source":"example.com","url":"https://example.com/a","observedAt":"2026-11-24T12:00:00Z","clock":"PUBLISHER_PUBLISHED"}]})
        with patch.dict(os.environ, {"VETO_GLOBAL_COUNCIL_ENABLED":"true",
                                      "VETO_GLOBAL_COUNCIL_HEADLINE_MODEL_USE_APPROVED":"false"}), \
             patch.object(copilot, "active_provider", return_value="fixture-only"), \
             patch.object(api.httpx, "Client") as client, \
             patch.object(api.db, "session") as session:
            with self.assertRaises(api.HTTPException) as error:
                api.global_council(request, ACTOR)
        self.assertEqual(error.exception.status_code, 403)
        client.assert_not_called()
        session.assert_not_called()

    def test_more_than_full_scope_rejected_and_budget_bounded(self):
        with self.assertRaises(ValidationError):
            api.CouncilRequest(locale="en", observations=[unavailable(id) for id in (*IDS,"MACRO")])
        rows = [{**unavailable(id), "status":"OBSERVED"} for id in IDS]
        roles = council_roles(rows, {"status":"OBSERVED","headlines":[{"id":"GEO_1"}]})
        self.assertEqual(len(roles)+1,9)
        self.assertEqual(len(set(roles)),8)

if __name__ == "__main__":
    unittest.main()
