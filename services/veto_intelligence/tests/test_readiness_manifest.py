import unittest

from veto_intelligence.readiness_manifest import (
    CapabilityRecord,
    CapabilityStatus,
    build_readiness_manifest,
    default_offline_manifest,
)


class ReadinessManifestTests(unittest.TestCase):
    def test_default_offline_manifest_is_not_production_ready(self):
        manifest = default_offline_manifest()
        self.assertFalse(manifest.production_ready)
        self.assertIn("storage.execution_ledger:INFRA_BLOCKED", manifest.live_blockers)
        self.assertIn("venue.bybit_private:SANDBOX_REQUIRED", manifest.live_blockers)
        keys = {row.key for row in manifest.capabilities}
        self.assertIn("runtime.preflight", keys)
        self.assertIn("providers.activation", keys)
        self.assertIn("environment.contract", keys)
        self.assertIn("promotion.authority", keys)

    def test_all_required_capabilities_must_be_production_ready(self):
        manifest = build_readiness_manifest((
            CapabilityRecord("a", "core", CapabilityStatus.PRODUCTION_READY, True),
            CapabilityRecord("b", "optional", CapabilityStatus.TESTED, False),
        ))
        self.assertTrue(manifest.production_ready)
        self.assertEqual(manifest.live_blockers, ())

    def test_explicit_blocker_prevents_ready_state(self):
        manifest = build_readiness_manifest((
            CapabilityRecord(
                "a",
                "core",
                CapabilityStatus.PRODUCTION_READY,
                True,
                blockers=("MANUAL_APPROVAL_REQUIRED",),
            ),
        ))
        self.assertFalse(manifest.production_ready)
        self.assertEqual(manifest.live_blockers, ("a:MANUAL_APPROVAL_REQUIRED",))

    def test_duplicate_capability_key_is_rejected(self):
        with self.assertRaises(ValueError):
            build_readiness_manifest((
                CapabilityRecord("a", "core", CapabilityStatus.TESTED, True),
                CapabilityRecord("a", "core", CapabilityStatus.TESTED, True),
            ))

    def test_empty_manifest_is_rejected(self):
        with self.assertRaises(ValueError):
            build_readiness_manifest(())


if __name__ == "__main__":
    unittest.main()
