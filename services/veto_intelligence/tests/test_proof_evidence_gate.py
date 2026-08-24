import unittest
from decimal import Decimal

from veto_intelligence.proof_evidence_gate import EvidenceAuthority, evaluate_proof_evidence
from veto_intelligence.proof_of_edge import DecisionOutcome, build_proof_report


def rows(n: int, *, confidence="0.50", realized="3", veto_positive=0):
    result = [
        DecisionOutcome(
            decision_id=f"e-{i}",
            decision="ENTER",
            asset="BTC",
            regime="TREND",
            strategy="breakout",
            confidence=Decimal(confidence),
            realized_return_bps=Decimal(realized),
            counterfactual_return_bps=Decimal("0"),
            fees_bps=Decimal("0.5"),
            slippage_bps=Decimal("0.5"),
        )
        for i in range(n - veto_positive)
    ]
    result.extend(
        DecisionOutcome(
            decision_id=f"v-{i}",
            decision="VETO",
            asset="BTC",
            regime="TREND",
            strategy="breakout",
            confidence=Decimal(confidence),
            realized_return_bps=Decimal("0"),
            counterfactual_return_bps=Decimal("5"),
        )
        for i in range(veto_positive)
    )
    return result


class ProofEvidenceGateTests(unittest.TestCase):
    def test_insufficient_proof_is_shadow_only(self):
        report = build_proof_report(rows(20), minimum_n=100, maximum_ece=Decimal("1"))
        directive = evaluate_proof_evidence(report)
        self.assertEqual(directive.authority, EvidenceAuthority.SHADOW_ONLY)
        self.assertFalse(directive.evidence_valid)

    def test_weak_proof_is_rejected(self):
        report = build_proof_report(rows(100, veto_positive=40), minimum_n=50, maximum_ece=Decimal("1"))
        directive = evaluate_proof_evidence(report)
        self.assertEqual(directive.authority, EvidenceAuthority.REJECT)
        self.assertFalse(directive.evidence_valid)

    def test_valid_proof_is_challenger_eligible(self):
        report = build_proof_report(
            rows(100),
            minimum_n=50,
            strong_n=500,
            maximum_ece=Decimal("1"),
            minimum_mean_net_bps=Decimal("0.5"),
        )
        directive = evaluate_proof_evidence(report)
        self.assertEqual(directive.authority, EvidenceAuthority.CHALLENGER_ELIGIBLE)
        self.assertTrue(directive.evidence_valid)

    def test_strong_proof_can_be_champion_eligible(self):
        report = build_proof_report(
            rows(500),
            minimum_n=100,
            strong_n=500,
            maximum_ece=Decimal("1"),
            minimum_mean_net_bps=Decimal("0.5"),
        )
        directive = evaluate_proof_evidence(report)
        self.assertEqual(directive.authority, EvidenceAuthority.CHAMPION_ELIGIBLE)
        self.assertTrue(directive.evidence_valid)


if __name__ == "__main__":
    unittest.main()
