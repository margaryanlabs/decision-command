import unittest

from veto_intelligence.intelligence_outcome_engine import (
    IntelligenceOutcomeClass,
    classify_intelligence_outcome,
    measure_market_outcome,
)


class IntelligenceOutcomeEngineTests(unittest.TestCase):
    def test_measure_market_outcome(self):
        row=measure_market_outcome([100.0,98.0,105.0,103.0])
        self.assertIsNotNone(row)
        assert row is not None
        self.assertAlmostEqual(row.forward_return_bps,300.0)
        self.assertAlmostEqual(row.max_adverse_excursion_bps,-200.0)
        self.assertAlmostEqual(row.max_favorable_excursion_bps,500.0)

    def test_fail_closed_missing_coverage_gets_no_predictive_credit(self):
        market=measure_market_outcome([100.0,92.0])
        result=classify_intelligence_outcome(
            decision_impact="WAIT",warning_state="PRE_CRISIS",confidence=.8,coverage=.4,
            fail_closed=True,market_outcome=market,
        )
        self.assertEqual(result.classification,IntelligenceOutcomeClass.UNRESOLVED)

    def test_pre_crisis_warning_before_material_move_is_useful(self):
        market=measure_market_outcome([100.0,99.0,94.0,96.0])
        result=classify_intelligence_outcome(
            decision_impact="VETO",warning_state="PRE_CRISIS",confidence=.8,coverage=.9,
            fail_closed=False,market_outcome=market,
        )
        self.assertEqual(result.classification,IntelligenceOutcomeClass.USEFUL_EARLY_SIGNAL)

    def test_quiet_market_after_restrictive_warning_is_false_alarm(self):
        market=measure_market_outcome([100.0,100.2,99.8,100.1])
        result=classify_intelligence_outcome(
            decision_impact="WAIT",warning_state="WATCH",confidence=.7,coverage=.9,
            fail_closed=False,market_outcome=market,
        )
        self.assertEqual(result.classification,IntelligenceOutcomeClass.FALSE_ALARM)

    def test_changed_decision_with_avoided_adverse_move_is_prevented_loss(self):
        market=measure_market_outcome([100.0,96.0,91.0,93.0])
        result=classify_intelligence_outcome(
            decision_impact="VETO",warning_state="PRE_CRISIS",confidence=.9,coverage=.95,
            fail_closed=False,market_outcome=market,decision_changed=True,avoided_adverse_move=True,
        )
        self.assertEqual(result.classification,IntelligenceOutcomeClass.PREVENTED_LOSS)

    def test_none_gets_no_hindsight_credit(self):
        market=measure_market_outcome([100.0,108.0])
        result=classify_intelligence_outcome(
            decision_impact="NONE",warning_state="NORMAL",confidence=.8,coverage=.9,
            fail_closed=False,market_outcome=market,
        )
        self.assertEqual(result.classification,IntelligenceOutcomeClass.MISSED_OPPORTUNITY)


if __name__=="__main__":
    unittest.main()
