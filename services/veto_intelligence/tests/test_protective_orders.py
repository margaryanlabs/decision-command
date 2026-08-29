import unittest

from veto_intelligence.protective_orders import (
    ProtectionCoverage,
    ProtectiveKind,
    build_protective_bundle,
)


class ProtectiveOrdersTests(unittest.TestCase):
    def test_long_fill_requires_full_reduce_only_sell_protection(self):
        bundle = build_protective_bundle(
            entry_side="BUY",
            planned_entry_price_usd=100.0,
            observed_fill_price_usd=100.1,
            filled_quantity=2.5,
            stop_price_usd=98.0,
            target_price_usd=104.0,
            reduce_only_required=True,
        )
        self.assertEqual(bundle.coverage, ProtectionCoverage.FULL)
        self.assertEqual(bundle.stop.kind, ProtectiveKind.STOP_LOSS)
        self.assertEqual(bundle.target.kind, ProtectiveKind.TAKE_PROFIT)
        self.assertEqual(bundle.stop.exit_side, "SELL")
        self.assertEqual(bundle.target.exit_side, "SELL")
        self.assertEqual(bundle.stop.quantity, 2.5)
        self.assertEqual(bundle.target.quantity, 2.5)
        self.assertTrue(bundle.stop.reduce_only)
        self.assertTrue(bundle.target.reduce_only)
        self.assertFalse(bundle.grants_execution_authority)
        self.assertFalse(bundle.stop.grants_execution_authority)
        self.assertFalse(bundle.target.grants_execution_authority)

    def test_short_fill_requires_full_reduce_only_buy_protection(self):
        bundle = build_protective_bundle(
            entry_side="SELL",
            planned_entry_price_usd=100.0,
            observed_fill_price_usd=99.9,
            filled_quantity=3.0,
            stop_price_usd=102.0,
            target_price_usd=96.0,
            reduce_only_required=True,
        )
        self.assertEqual(bundle.stop.exit_side, "BUY")
        self.assertEqual(bundle.target.exit_side, "BUY")
        self.assertEqual(bundle.stop.quantity, 3.0)
        self.assertEqual(bundle.target.quantity, 3.0)

    def test_long_stop_on_wrong_side_fails_closed(self):
        with self.assertRaises(ValueError):
            build_protective_bundle(
                entry_side="BUY",
                planned_entry_price_usd=100.0,
                observed_fill_price_usd=100.1,
                filled_quantity=1.0,
                stop_price_usd=100.05,
                target_price_usd=104.0,
                reduce_only_required=True,
            )

    def test_short_target_on_wrong_side_fails_closed(self):
        with self.assertRaises(ValueError):
            build_protective_bundle(
                entry_side="SELL",
                planned_entry_price_usd=100.0,
                observed_fill_price_usd=99.9,
                filled_quantity=1.0,
                stop_price_usd=102.0,
                target_price_usd=99.95,
                reduce_only_required=True,
            )

    def test_zero_fill_quantity_is_rejected(self):
        with self.assertRaises(ValueError):
            build_protective_bundle(
                entry_side="BUY",
                planned_entry_price_usd=100.0,
                observed_fill_price_usd=100.1,
                filled_quantity=0.0,
                stop_price_usd=98.0,
                target_price_usd=104.0,
                reduce_only_required=True,
            )

    def test_missing_reduce_only_policy_is_rejected(self):
        with self.assertRaises(ValueError):
            build_protective_bundle(
                entry_side="BUY",
                planned_entry_price_usd=100.0,
                observed_fill_price_usd=100.1,
                filled_quantity=1.0,
                stop_price_usd=98.0,
                target_price_usd=104.0,
                reduce_only_required=False,
            )


if __name__ == "__main__":
    unittest.main()
