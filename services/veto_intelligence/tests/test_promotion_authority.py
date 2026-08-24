import unittest

from veto_intelligence.environment_contract import EnvironmentTier, validate_environment
from veto_intelligence.provider_activation import (
    RuntimeFeedState,
    RuntimeProviderState,
    build_activation_report,
)
from veto_intelligence.promotion_authority import (
    PromotionStage,
    evaluate_promotion,
)
from veto_intelligence.readiness_manifest import (
    CapabilityRecord,
    CapabilityStatus,
    build_readiness_manifest,
)
from veto_intelligence.recovery_drills import run_recovery_drills
from veto_intelligence.runtime_preflight import evaluate_runtime_preflight
from veto_intelligence.kill_switch import KillSwitchState


class PromotionAuthorityTests(unittest.TestCase):
    def env(self, tier: EnvironmentTier):
        values = {
            "VETO_RUNTIME_ENV": "production",
            "VETO_EXECUTION_MODE": tier.value,
            "VETO_SUPABASE_URL": "x",
            "VETO_SUPABASE_SERVICE_ROLE_KEY": "x",
            "VETO_CLICKHOUSE_URL": "x",
            "VETO_CLICKHOUSE_USER": "x",
            "VETO_CLICKHOUSE_PASSWORD": "x",
            "VETO_WORKER_LEASE_KEY": "x",
            "VETO_BYBIT_CREDENTIAL_REF": "vault://bybit",
        }
        return validate_environment(values, tier=tier)

    def preflight(self):
        manifest = build_readiness_manifest((
            CapabilityRecord("core", "core", CapabilityStatus.PRODUCTION_READY, True),
        ))
        return evaluate_runtime_preflight(
            manifest=manifest,
            recovery=run_recovery_drills(),
            kill_switch=KillSwitchState(False, None, None),
            audit_events=(),
            require_production_manifest=True,
        )

    def providers(self):
        return build_activation_report((
            RuntimeProviderState(
                "bybit",
                RuntimeFeedState.DECISION_ACTIVE,
                credentials_or_env_ready=True,
                connected=True,
                freshness_ok=True,
                historical_coverage_ok=True,
                storage_rights_ok=True,
                decision_active=True,
            ),
        ))

    def test_stage_skip_is_forbidden(self):
        decision = evaluate_promotion(
            from_stage=PromotionStage.PAPER,
            to_stage=PromotionStage.ASSISTED,
            environment=self.env(EnvironmentTier.ASSISTED),
            preflight=self.preflight(),
            providers=self.providers(),
            operator_approved=True,
        )
        self.assertFalse(decision.allowed)
        self.assertIn("PROMOTION_MUST_ADVANCE_EXACTLY_ONE_STAGE", decision.blockers)

    def test_live_canary_requires_decision_active_provider(self):
        decision = evaluate_promotion(
            from_stage=PromotionStage.ASSISTED,
            to_stage=PromotionStage.LIVE_CANARY,
            environment=self.env(EnvironmentTier.LIVE_CANARY),
            preflight=self.preflight(),
            providers=build_activation_report((
                RuntimeProviderState("bybit", RuntimeFeedState.CODE_ONLY),
            )),
            operator_approved=True,
        )
        self.assertFalse(decision.allowed)
        self.assertIn("NO_DECISION_ACTIVE_PROVIDER", decision.blockers)

    def test_assisted_requires_operator_approval(self):
        decision = evaluate_promotion(
            from_stage=PromotionStage.SHADOW,
            to_stage=PromotionStage.ASSISTED,
            environment=self.env(EnvironmentTier.ASSISTED),
            preflight=self.preflight(),
            providers=self.providers(),
            operator_approved=False,
        )
        self.assertFalse(decision.allowed)
        self.assertIn("OPERATOR_APPROVAL_REQUIRED", decision.blockers)

    def test_clean_single_stage_live_canary_promotion_can_pass(self):
        decision = evaluate_promotion(
            from_stage=PromotionStage.ASSISTED,
            to_stage=PromotionStage.LIVE_CANARY,
            environment=self.env(EnvironmentTier.LIVE_CANARY),
            preflight=self.preflight(),
            providers=self.providers(),
            operator_approved=True,
        )
        self.assertTrue(decision.allowed)
        self.assertEqual(decision.blockers, ())

    def test_autonomous_is_policy_disabled_by_default(self):
        decision = evaluate_promotion(
            from_stage=PromotionStage.LIVE_CANARY,
            to_stage=PromotionStage.AUTONOMOUS,
            environment=self.env(EnvironmentTier.AUTONOMOUS),
            preflight=self.preflight(),
            providers=self.providers(),
            operator_approved=True,
        )
        self.assertFalse(decision.allowed)
        self.assertIn("AUTONOMOUS_NOT_ENABLED_BY_POLICY", decision.blockers)


if __name__ == "__main__":
    unittest.main()
