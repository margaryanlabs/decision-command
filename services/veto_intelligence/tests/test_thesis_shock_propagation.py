import unittest

from veto_intelligence.thesis_shock_propagation import (
    PositionThesisLink,
    ShockDirective,
    ThesisShock,
    propagate_thesis_shocks,
)


class ThesisShockPropagationTests(unittest.TestCase):
    def test_shared_liquidity_shock_hits_multiple_assets(self):
        impacts = propagate_thesis_shocks(
            (
                PositionThesisLink("p1", "BTC", frozenset({"liquidity", "risk_on"}), frozenset({"liquidity"})),
                PositionThesisLink("p2", "ETH", frozenset({"liquidity", "risk_on"}), frozenset({"liquidity"})),
                PositionThesisLink("p3", "XAU", frozenset({"real_yields"}), frozenset({"real_yields"})),
            ),
            (ThesisShock("liquidity", 0.9, invalidated=True),),
        )
        self.assertEqual(impacts[0].directive, ShockDirective.EXIT)
        self.assertEqual(impacts[1].directive, ShockDirective.EXIT)
        self.assertEqual(impacts[2].directive, ShockDirective.HOLD)

    def test_moderate_shock_reduces(self):
        impacts = propagate_thesis_shocks(
            (PositionThesisLink("p1", "BTC", frozenset({"risk_on"})),),
            (ThesisShock("risk_on", 0.6),),
        )
        self.assertEqual(impacts[0].directive, ShockDirective.REDUCE)

    def test_duplicate_shock_tag_fails_closed(self):
        with self.assertRaises(ValueError):
            propagate_thesis_shocks(
                (PositionThesisLink("p1", "BTC", frozenset({"risk_on"})),),
                (ThesisShock("risk_on", 0.5), ThesisShock("risk_on", 0.6)),
            )


if __name__ == "__main__":
    unittest.main()
