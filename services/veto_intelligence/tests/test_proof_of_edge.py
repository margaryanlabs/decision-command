import unittest
from decimal import Decimal

from veto_intelligence.proof_of_edge import (
    DecisionOutcome,
    ProofVerdict,
    build_calibration,
    build_proof_report,
)


def outcome(
    i: int,
    *,
    decision="ENTER",
    confidence="0.80",
    realized="3",
    counterfactual="0",
    regime="TREND",
    strategy="breakout",
):
    return DecisionOutcome(
        decision_id=f"d-{i}",
        decision=decision,
        asset="BTC",
        regime=regime,
        strategy=strategy,
        confidence=Decimal(confidence),
        realized_return_bps=Decimal(realized),
        counterfactual_return_bps=Decimal(counterfactual),
        fees_bps=Decimal("0.5") if decision not in {"WAIT", "VETO"} else Decimal("0"),
        slippage_bps=Decimal("0.5") if decision not in {"WAIT", "VETO"} else Decimal("0"),
    )


class ProofOfEdgeTests(unittest.TestCase):
    def test_calibration_includes_confidence_one_in_last_bucket(self):
        buckets = build_calibration((outcome(1, confidence="1.0"),))
        self.assertEqual(len(buckets), 1)
        self.assertEqual(buckets[0].upper, Decimal("1"))
        self.assertEqual(buckets[0].n, 1)

    def test_invalid_confidence_is_rejected(self):
        with self.assertRaises(ValueError):
            build_calibration((outcome(1, confidence="1.2"),))

    def test_insufficient_sample_is_not_promotable_proof(self):
        report = build_proof_report(tuple(outcome(i) for i in range(20)), minimum_n=100)
        self.assertEqual(report.verdict, ProofVerdict.INSUFFICIENT)
        self.assertIn("INSUFFICIENT_SAMPLE", report.reasons)

    def test_false_veto_rate_is_measured(self):
        rows = [outcome(i, confidence="0.50") for i in range(80)]
        rows.extend(outcome(100 + i, decision="VETO", confidence="0.50", counterfactual="-5") for i in range(10))
        rows.extend(outcome(200 + i, decision="VETO", confidence="0.50", counterfactual="4") for i in range(10))
        report = build_proof_report(rows, minimum_n=50, maximum_ece=Decimal("1"))
        self.assertEqual(report.false_veto_rate, Decimal("0.5"))
        self.assertIn("FALSE_VETO_RATE_TOO_HIGH", report.reasons)

    def test_prevented_loss_accumulates_only_vetoed_negative_counterfactual(self):
        rows = [outcome(i, confidence="0.50") for i in range(90)]
        rows += [outcome(100 + i, decision="VETO", confidence="0.50", counterfactual="-7") for i in range(10)]
        report = build_proof_report(rows, minimum_n=50, maximum_ece=Decimal("1"))
        self.assertEqual(report.prevented_loss_bps, Decimal("70"))

    def test_regime_and_strategy_attribution_are_separate(self):
        rows = [outcome(i, regime="TREND", strategy="breakout", confidence="0.50") for i in range(50)]
        rows += [outcome(100 + i, regime="RANGE", strategy="mean_reversion", confidence="0.50") for i in range(50)]
        report = build_proof_report(rows, minimum_n=50, maximum_ece=Decimal("1"))
        self.assertEqual({r.key for r in report.regime_performance}, {"TREND", "RANGE"})
        self.assertEqual({r.key for r in report.strategy_performance}, {"breakout", "mean_reversion"})

    def test_costs_are_included_in_capital_edge(self):
        rows = [
            DecisionOutcome(
                decision_id=f"d-{i}",
                decision="ENTER",
                asset="BTC",
                regime="TREND",
                strategy="breakout",
                confidence=Decimal("0.50"),
                realized_return_bps=Decimal("2"),
                counterfactual_return_bps=Decimal("0"),
                fees_bps=Decimal("1"),
                slippage_bps=Decimal("1"),
            )
            for i in range(100)
        ]
        report = build_proof_report(rows, minimum_n=50, minimum_mean_net_bps=Decimal("0.1"), maximum_ece=Decimal("1"))
        self.assertEqual(report.mean_net_bps, Decimal("0"))
        self.assertIn("NET_EDGE_BELOW_THRESHOLD", report.reasons)


if __name__ == "__main__":
    unittest.main()
