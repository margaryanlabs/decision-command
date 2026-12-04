import copy
import unittest
from veto_research.export_boundary import digest, verify_handoff

NOW = 1800000000000


def fixture():
    payload = {"schema": "public-financial-explanation-v1", "decision": "WAIT", "as_of_ms": NOW,
               "locale": "en", "symbol": "BTCUSDT", "observed_ms": NOW, "evidence_id": "a"*64,
               "facts": {"direction_1h": "UP", "direction_4h": "UP", "direction_24h": "UP"},
               "contradictions": [], "conclusion": "DIRECTIONAL_OBSERVATION_ONLY",
               "limitations": ["VALIDATED_EDGE", "CALIBRATED_PROBABILITY", "EXECUTION_COSTS", "RISK_MANDATE", "CAUSAL_EVIDENCE"]}
    plan = {"provider": "OPENAI", "model_id": "test-model", "payload_hash": digest(payload),
            "expires_ms": NOW + 60000, "max_cost_microusd": 1000, "max_output_tokens": 256,
            "max_calls": 1, "automatic_fallback": False, "purpose": "EXPLANATION_ONLY"}
    return {"version": "model-gateway-plan-v1", "state": "EXTERNAL_PLAN_ONLY", "decision": "WAIT",
            "native": {"payload": payload, "payload_hash": digest(payload)}, "external_plan": plan,
            "plan_hash": digest(plan), "provider_execution_authorized": False,
            "grants_execution_authority": False, "budget_reserved": False, "llm_calls_attempted": 0}


class HandoffTests(unittest.TestCase):
    def test_valid_plan_detached_and_no_mutation(self):
        r = fixture(); before = copy.deepcopy(r)
        plan = verify_handoff(r, NOW, 1000)
        self.assertEqual(plan, r["external_plan"])
        plan["max_calls"] = 99
        self.assertEqual(r, before)

    def test_expiry_budget_and_future_cutoff(self):
        r = fixture()
        for now, budget in ((NOW+60000, 1000), (NOW-1, 1000), (NOW, 999), (NOW, True)):
            with self.subTest(now=now, budget=budget):
                self.assertIsNone(verify_handoff(r, now, budget))

    def test_hash_mismatch(self):
        for field in ("plan_hash", "payload_hash", "payload"):
            r = fixture()
            if field == "plan_hash": r[field] = "0"*64
            elif field == "payload_hash": r["native"][field] = "0"*64
            else: r["native"][field]["decision"] = "BUY"
            self.assertIsNone(verify_handoff(r, NOW, 1000))

    def test_rehashed_unsafe_plan_is_not_admitted(self):
        for change in ({"max_calls": True}, {"max_calls": 2}, {"automatic_fallback": True},
                       {"purpose": "EXECUTION"}, {"max_cost_microusd": True}, {"expires_ms": NOW+300001},
                       {"max_output_tokens": 513}, {"provider": "OTHER"}, {"secret": "x"}):
            r = fixture(); r["external_plan"].update(change); r["plan_hash"] = digest(r["external_plan"])
            with self.subTest(change=change): self.assertIsNone(verify_handoff(r, NOW, 1000))

    def test_authority_flags_and_missing_fields(self):
        for change in ({"provider_execution_authorized": True}, {"budget_reserved": True},
                       {"grants_execution_authority": True}, {"llm_calls_attempted": False},
                       {"external_plan": None}, {"native": None}):
            self.assertIsNone(verify_handoff({**fixture(), **change}, NOW, 1000))

    def test_rehashed_private_or_malformed_payload_rejected(self):
        for change in ({"question": "private"}, {"locale": "other"}, {"symbol": "OTHER"},
                       {"evidence_id": "bad"}, {"observed_ms": NOW-7200000},
                       {"facts": {"direction_1h": "UP", "direction_4h": "UP", "direction_24h": "UP", "private": "x"}},
                       {"limitations": []}, {"conclusion": "BUY"}, {"contradictions": ["HOURLY_VS_DAILY"]}):
            r = fixture()
            r["native"]["payload"].update(change)
            r["native"]["payload_hash"] = r["external_plan"]["payload_hash"] = digest(r["native"]["payload"])
            r["plan_hash"] = digest(r["external_plan"])
            with self.subTest(change=change):
                self.assertIsNone(verify_handoff(r, NOW, 1000))

    def test_consistent_regime_conflict_is_admitted(self):
        r = fixture()
        p = r["native"]["payload"]
        p["facts"]["regime"] = "TREND_DOWN"
        p["contradictions"] = ["REGIME_VS_DAILY"]
        p["conclusion"] = "DIRECTION_CONFLICT"
        r["native"]["payload_hash"] = r["external_plan"]["payload_hash"] = digest(p)
        r["plan_hash"] = digest(r["external_plan"])
        self.assertIsNotNone(verify_handoff(r, NOW, 1000))
