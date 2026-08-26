import unittest

from veto_intelligence.unknown_unknown import (
    FeatureBaseline,
    RelationshipBaseline,
    hunt_unknown_unknowns,
)


class UnknownUnknownTests(unittest.TestCase):
    def test_single_noisy_feature_is_not_promoted(self) -> None:
        lead = hunt_unknown_unknowns(
            {"funding_z": 4.0},
            {"funding_z": FeatureBaseline("funding_z", 0.0, 1.0, family="derivatives")},
        )
        self.assertFalse(lead.publishable)
        self.assertEqual(lead.affected_families, ("derivatives",))

    def test_cross_family_anomaly_can_create_lead(self) -> None:
        lead = hunt_unknown_unknowns(
            {"funding_z": 4.2, "spot_cvd": -4.0, "stablecoin_flow": 3.8},
            {
                "funding_z": FeatureBaseline("funding_z", 0.0, 1.0, family="derivatives"),
                "spot_cvd": FeatureBaseline("spot_cvd", 0.0, 1.0, family="spot"),
                "stablecoin_flow": FeatureBaseline("stablecoin_flow", 0.0, 1.0, family="onchain"),
            },
        )
        self.assertTrue(lead.publishable)
        self.assertGreaterEqual(len(lead.affected_families), 2)
        self.assertGreater(lead.score, 0.58)

    def test_relationship_break_can_promote_investigation(self) -> None:
        lead = hunt_unknown_unknowns(
            {},
            {},
            relationships=(
                RelationshipBaseline(
                    "coinbase_premium",
                    "asian_accumulation",
                    expected_correlation=0.8,
                    current_correlation=-0.7,
                    reliability=0.95,
                ),
            ),
            minimum_publish_score=0.20,
        )
        self.assertTrue(lead.publishable)
        self.assertTrue(lead.relationship_breaks)

    def test_unreliable_feature_does_not_create_anomaly(self) -> None:
        lead = hunt_unknown_unknowns(
            {"social_buzz": 8.0},
            {"social_buzz": FeatureBaseline("social_buzz", 0.0, 1.0, reliability=0.2, family="narrative")},
        )
        self.assertFalse(lead.affected_features)
        self.assertFalse(lead.publishable)


if __name__ == "__main__":
    unittest.main()
