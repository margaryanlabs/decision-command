import unittest
from dataclasses import replace
from decimal import Decimal

from veto_intelligence.model_weight_versions import (
    create_weight_version,
    rollback_target,
    verify_weight_version,
)


class ModelWeightVersionTests(unittest.TestCase):
    def test_version_normalizes_and_hashes_weights(self):
        version = create_weight_version(
            version_id="weights-v1",
            weights={"liquidity": Decimal("2"), "macro": Decimal("1")},
        )
        self.assertTrue(verify_weight_version(version))
        self.assertEqual(sum((value for _, value in version.weights), Decimal("0")), Decimal("1"))

    def test_tampered_weight_snapshot_fails_integrity(self):
        version = create_weight_version(
            version_id="weights-v1",
            weights={"liquidity": Decimal("0.5"), "macro": Decimal("0.5")},
        )
        tampered = replace(version, weights=(("liquidity", Decimal("1")),))
        self.assertFalse(verify_weight_version(tampered))

    def test_rollback_requires_verified_parent(self):
        v1 = create_weight_version(
            version_id="weights-v1",
            weights={"liquidity": Decimal("0.5"), "macro": Decimal("0.5")},
        )
        v2 = create_weight_version(
            version_id="weights-v2",
            parent_version_id="weights-v1",
            promoted_from_challenger="challenger-7",
            weights={"liquidity": Decimal("0.6"), "macro": Decimal("0.4")},
        )
        target = rollback_target(current=v2, versions={"weights-v1": v1, "weights-v2": v2})
        self.assertEqual(target.version_id, "weights-v1")

    def test_root_version_cannot_rollback(self):
        v1 = create_weight_version(
            version_id="weights-v1",
            weights={"liquidity": Decimal("1")},
        )
        with self.assertRaises(ValueError):
            rollback_target(current=v1, versions={"weights-v1": v1})


if __name__ == "__main__":
    unittest.main()
