import unittest
from datetime import datetime, timezone

from veto_intelligence.execution_audit_trail import append_audit_event
from veto_intelligence.kill_switch import KillSwitchState
from veto_intelligence.readiness_manifest import (
    CapabilityRecord,
    CapabilityStatus,
    build_readiness_manifest,
    default_offline_manifest,
)
from veto_intelligence.recovery_drills import run_recovery_drills
from veto_intelligence.runtime_preflight import evaluate_runtime_preflight


class RuntimePreflightTests(unittest.TestCase):
    def production_manifest(self):
        return build_readiness_manifest((
            CapabilityRecord("core", "core", CapabilityStatus.PRODUCTION_READY, True),
        ))

    def test_offline_runtime_can_start_when_nonproduction_manifest_is_allowed(self):
        result = evaluate_runtime_preflight(
            manifest=default_offline_manifest(),
            recovery=run_recovery_drills(),
            kill_switch=KillSwitchState(False, None, None),
            audit_events=(),
            require_production_manifest=False,
        )
        self.assertTrue(result.ready)

    def test_live_preflight_fails_on_infra_blockers(self):
        result = evaluate_runtime_preflight(
            manifest=default_offline_manifest(),
            recovery=run_recovery_drills(),
            kill_switch=KillSwitchState(False, None, None),
            audit_events=(),
            require_production_manifest=True,
        )
        self.assertFalse(result.ready)
        self.assertTrue(any(code.startswith("MANIFEST:") for code in result.blockers))

    def test_active_kill_switch_blocks_runtime(self):
        result = evaluate_runtime_preflight(
            manifest=self.production_manifest(),
            recovery=run_recovery_drills(),
            kill_switch=KillSwitchState(True, "test incident", datetime.now(timezone.utc)),
            audit_events=(),
            require_production_manifest=True,
        )
        self.assertFalse(result.ready)
        self.assertIn("GLOBAL_KILL_SWITCH_ACTIVE", result.blockers)

    def test_valid_audit_chain_does_not_block(self):
        event = append_audit_event(
            category="SYSTEM",
            action="PREFLIGHT",
            payload={"ok": True},
            occurred_at=datetime(2026, 8, 24, tzinfo=timezone.utc),
        )
        result = evaluate_runtime_preflight(
            manifest=self.production_manifest(),
            recovery=run_recovery_drills(),
            kill_switch=KillSwitchState(False, None, None),
            audit_events=(event,),
            require_production_manifest=True,
        )
        self.assertTrue(result.ready)


if __name__ == "__main__":
    unittest.main()
