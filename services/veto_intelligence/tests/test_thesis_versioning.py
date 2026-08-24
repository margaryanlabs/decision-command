import unittest
from decimal import Decimal

from veto_intelligence.decision_thesis_lifecycle import ThesisCondition, ThesisDefinition
from veto_intelligence.thesis_versioning import (
    amend_thesis,
    authorize_amended_thesis,
    create_initial_thesis_version,
    verify_thesis_version,
)


class ThesisVersioningTests(unittest.TestCase):
    def _thesis(self, importance="0.40"):
        return ThesisDefinition(
            thesis_id="th-1",
            decision_id="dec-1",
            conditions=(
                ThesisCondition("trend", Decimal(importance)),
                ThesisCondition("liquidity", Decimal("0.60"), hard_invalidation=True),
            ),
        )

    def test_initial_version_verifies(self):
        version = create_initial_thesis_version(version_id="v1", thesis=self._thesis())
        self.assertTrue(verify_thesis_version(version))
        self.assertFalse(version.requires_revalidation)

    def test_amendment_requires_reason_and_revalidation(self):
        current = create_initial_thesis_version(version_id="v1", thesis=self._thesis())
        amended = amend_thesis(
            current=current,
            version_id="v2",
            amended=self._thesis("0.35"),
            reason="regime transition changed expected trend persistence",
        )
        self.assertTrue(amended.requires_revalidation)
        self.assertFalse(authorize_amended_thesis(amended, revalidated=False))
        self.assertTrue(authorize_amended_thesis(amended, revalidated=True))

    def test_identity_change_is_rejected(self):
        current = create_initial_thesis_version(version_id="v1", thesis=self._thesis())
        other = ThesisDefinition(
            thesis_id="th-2",
            decision_id="dec-1",
            conditions=(ThesisCondition("trend", Decimal("1")),),
        )
        with self.assertRaises(ValueError):
            amend_thesis(current=current, version_id="v2", amended=other, reason="bad")

    def test_noop_amendment_is_rejected(self):
        current = create_initial_thesis_version(version_id="v1", thesis=self._thesis())
        with self.assertRaises(ValueError):
            amend_thesis(current=current, version_id="v2", amended=self._thesis(), reason="noop")


if __name__ == "__main__":
    unittest.main()
