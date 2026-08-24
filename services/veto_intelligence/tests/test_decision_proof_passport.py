import unittest
from decimal import Decimal

from veto_intelligence.decision_proof_passport import build_decision_proof_passport
from veto_intelligence.proof_evidence_gate import evaluate_proof_evidence
from veto_intelligence.proof_of_edge import DecisionOutcome, build_proof_report


class DecisionProofPassportTests(unittest.TestCase):
    def test_passport_serializes_decimals_as_strings(self):
        rows = tuple(
            DecisionOutcome(
                decision_id=f"d-{i}",
                decision="ENTER",
                asset="BTC",
                regime="TREND",
                strategy="breakout",
                confidence=Decimal("0.50"),
                realized_return_bps=Decimal("3"),
                counterfactual_return_bps=Decimal("0"),
                fees_bps=Decimal("0.5"),
                slippage_bps=Decimal("0.5"),
            )
            for i in range(100)
        )
        proof = build_proof_report(rows, minimum_n=50, maximum_ece=Decimal("1"))
        evidence = evaluate_proof_evidence(proof)
        passport = build_decision_proof_passport(
            decision_id="decision-123",
            asset="BTC",
            decision="ENTER",
            regime="TREND",
            strategy="breakout",
            confidence=Decimal("0.81"),
            proof=proof,
            evidence=evidence,
            model_version="model-v1",
            feature_version="features-v1",
        )
        payload = passport.to_dict()
        self.assertEqual(payload["confidence"], "0.81")
        self.assertEqual(payload["proof_n"], 100)
        self.assertIn(payload["proof_authority"], {"CHALLENGER_ELIGIBLE", "CHAMPION_ELIGIBLE"})

    def test_passport_requires_version_lineage(self):
        rows = (
            DecisionOutcome(
                decision_id="d-1",
                decision="VETO",
                asset="BTC",
                regime="RANGE",
                strategy="breakout",
                confidence=Decimal("0.5"),
                realized_return_bps=Decimal("0"),
                counterfactual_return_bps=Decimal("-4"),
            ),
        )
        proof = build_proof_report(rows, minimum_n=1, maximum_ece=Decimal("1"))
        evidence = evaluate_proof_evidence(proof)
        with self.assertRaises(ValueError):
            build_decision_proof_passport(
                decision_id="decision-1",
                asset="BTC",
                decision="VETO",
                regime="RANGE",
                strategy="breakout",
                confidence=Decimal("0.5"),
                proof=proof,
                evidence=evidence,
                model_version="",
                feature_version="features-v1",
            )


if __name__ == "__main__":
    unittest.main()
