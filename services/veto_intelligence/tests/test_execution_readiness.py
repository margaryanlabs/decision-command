import unittest
from dataclasses import replace
from datetime import datetime, timezone

from veto_intelligence.execution_audit_trail import append_audit_event, verify_audit_chain
from veto_intelligence.execution_incidents import (
    ExecutionIncidentInput,
    IncidentAction,
    IncidentSeverity,
    classify_execution_incident,
)
from veto_intelligence.recovery_drills import (
    DrillVerdict,
    RecoveryDrillCase,
    default_recovery_drills,
    run_recovery_drills,
)


class ExecutionReadinessTests(unittest.TestCase):
    def test_critical_unprotected_position_requires_flatten(self):
        result = classify_execution_incident(
            ExecutionIncidentInput(protective_stop_missing=True)
        )
        self.assertEqual(result.severity, IncidentSeverity.CRITICAL)
        self.assertEqual(result.action, IncidentAction.FLATTEN)
        self.assertIn("PROTECTIVE_STOP_MISSING", result.codes)

    def test_moderate_data_degradation_reduces_not_halts(self):
        result = classify_execution_incident(
            ExecutionIncidentInput(data_quality_score=75.0)
        )
        self.assertEqual(result.action, IncidentAction.REDUCE)

    def test_default_recovery_drills_require_full_pass(self):
        readiness = run_recovery_drills()
        self.assertEqual(readiness.failed, 0)
        self.assertEqual(readiness.score, 1.0)
        self.assertTrue(readiness.ready)
        self.assertEqual(readiness.passed, len(default_recovery_drills()))

    def test_wrong_expected_recovery_action_fails_readiness(self):
        cases = (
            RecoveryDrillCase(
                "bad-expectation",
                ExecutionIncidentInput(protective_stop_missing=True),
                IncidentAction.CONTINUE,
            ),
        )
        readiness = run_recovery_drills(cases)
        self.assertFalse(readiness.ready)
        self.assertEqual(readiness.results[0].verdict, DrillVerdict.FAIL)

    def test_audit_chain_is_deterministic_and_verifiable(self):
        t0 = datetime(2026, 8, 24, 0, 0, tzinfo=timezone.utc)
        first = append_audit_event(
            category="DECISION",
            action="ENTER_APPROVED",
            payload={"confidence": 0.81, "asset": "BTC"},
            decision_id="d1",
            occurred_at=t0,
        )
        second = append_audit_event(
            category="EXECUTION",
            action="ORDER_ACK",
            payload={"client_order_id": "d1:entry"},
            decision_id="d1",
            venue="bybit",
            previous=first,
            occurred_at=t0,
        )
        valid, reasons = verify_audit_chain((first, second))
        self.assertTrue(valid)
        self.assertEqual(reasons, ())
        self.assertEqual(second.previous_hash, first.chain_hash)

    def test_audit_chain_detects_tampered_link(self):
        t0 = datetime(2026, 8, 24, 0, 0, tzinfo=timezone.utc)
        first = append_audit_event(
            category="RISK",
            action="HALT",
            payload={"reason": "drawdown"},
            occurred_at=t0,
        )
        second = append_audit_event(
            category="RECOVERY",
            action="RECONCILE",
            payload={"ok": True},
            previous=first,
            occurred_at=t0,
        )
        tampered = replace(second, previous_hash="0" * 64)
        valid, reasons = verify_audit_chain((first, tampered))
        self.assertFalse(valid)
        self.assertIn("BROKEN_PREVIOUS_HASH_AT_1", reasons)


if __name__ == "__main__":
    unittest.main()
