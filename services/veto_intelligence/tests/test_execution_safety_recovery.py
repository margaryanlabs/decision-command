import unittest

from veto_intelligence.execution_safety import (
    ExecutionSafetyInput,
    SafetyResponse,
    SafetySeverity,
    classify_execution_safety,
)
from veto_intelligence.recovery_drills import (
    DrillVerdict,
    RecoveryDrillCase,
    run_recovery_drills,
)


class ExecutionSafetyTests(unittest.TestCase):
    def test_missing_protection_requires_emergency_exit_and_kill_trip(self):
        decision = classify_execution_safety(
            ExecutionSafetyInput(protective_coverage_missing=True)
        )
        self.assertEqual(decision.severity, SafetySeverity.CRITICAL)
        self.assertEqual(decision.response, SafetyResponse.EMERGENCY_EXIT_REQUIRED)
        self.assertTrue(decision.trip_kill_switch)
        self.assertFalse(decision.grants_execution_authority)

    def test_reconciliation_mismatch_requires_rollback_not_execution(self):
        decision = classify_execution_safety(
            ExecutionSafetyInput(reconciliation_mismatch=True)
        )
        self.assertEqual(decision.response, SafetyResponse.ROLLBACK_TO_PAPER_REQUIRED)
        self.assertTrue(decision.trip_kill_switch)
        self.assertFalse(decision.grants_execution_authority)

    def test_unknown_order_halts_new_risk(self):
        decision = classify_execution_safety(
            ExecutionSafetyInput(unknown_order_count=1)
        )
        self.assertEqual(decision.response, SafetyResponse.HALT_NEW_RISK)
        self.assertTrue(decision.trip_kill_switch)

    def test_moderately_degraded_data_reduces_without_kill_trip(self):
        decision = classify_execution_safety(
            ExecutionSafetyInput(data_quality_score=75.0)
        )
        self.assertEqual(decision.response, SafetyResponse.REDUCE_NEW_RISK)
        self.assertFalse(decision.trip_kill_switch)

    def test_critical_data_quality_halts_and_trips(self):
        decision = classify_execution_safety(
            ExecutionSafetyInput(data_quality_score=65.0)
        )
        self.assertEqual(decision.response, SafetyResponse.HALT_NEW_RISK)
        self.assertTrue(decision.trip_kill_switch)

    def test_invalid_order_counts_are_rejected(self):
        with self.assertRaises(ValueError):
            ExecutionSafetyInput(unknown_order_count=-1)


class RecoveryDrillTests(unittest.TestCase):
    def test_default_drills_are_all_ready_and_non_executing(self):
        readiness = run_recovery_drills()
        self.assertTrue(readiness.ready)
        self.assertEqual(readiness.failed, 0)
        self.assertEqual(readiness.score, 1.0)
        self.assertFalse(readiness.grants_execution_authority)
        self.assertTrue(all(row.verdict is DrillVerdict.PASS for row in readiness.results))

    def test_wrong_expected_response_fails_readiness(self):
        readiness = run_recovery_drills(
            (
                RecoveryDrillCase(
                    "bad-expectation",
                    ExecutionSafetyInput(private_stream_stale=True),
                    SafetyResponse.CONTINUE,
                    True,
                ),
            )
        )
        self.assertFalse(readiness.ready)
        self.assertEqual(readiness.failed, 1)

    def test_partial_minimum_score_does_not_hide_failed_drill(self):
        cases = (
            RecoveryDrillCase(
                "good",
                ExecutionSafetyInput(private_stream_stale=True),
                SafetyResponse.HALT_NEW_RISK,
                True,
            ),
            RecoveryDrillCase(
                "bad",
                ExecutionSafetyInput(venue_critical=True),
                SafetyResponse.CONTINUE,
                True,
            ),
        )
        readiness = run_recovery_drills(cases, minimum_score=0.5)
        self.assertEqual(readiness.score, 0.5)
        self.assertFalse(readiness.ready)


if __name__ == "__main__":
    unittest.main()
