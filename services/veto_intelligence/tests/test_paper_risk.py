import unittest

from veto_intelligence.paper_risk import (
    PaperFill,
    PaperPosition,
    PaperRiskSnapshot,
    apply_perpetual_fill,
    evaluate_paper_risk,
)


class PaperAccountingTests(unittest.TestCase):
    def test_open_and_add_long_uses_weighted_entry(self) -> None:
        first = apply_perpetual_fill(
            None,
            PaperFill("BTC-USDT:perpetual", "BUY", 0.01, 100000, 100010, 2),
        )
        self.assertEqual(first.position.side, "LONG")
        second = apply_perpetual_fill(
            first.position,
            PaperFill("BTC-USDT:perpetual", "BUY", 0.01, 101000, 101010, 2),
        )
        self.assertAlmostEqual(second.position.entry_price, 100510, places=6)
        self.assertAlmostEqual(second.position.size_base, 0.02)

    def test_reduce_long_realizes_pnl(self) -> None:
        existing = PaperPosition("BTC-USDT:perpetual", "LONG", 0.02, 100000, 100000, 2)
        result = apply_perpetual_fill(
            existing,
            PaperFill("BTC-USDT:perpetual", "SELL", 0.01, 101000, 100990, 2),
        )
        self.assertAlmostEqual(result.realized_pnl_delta_usd, 9.9, places=6)
        self.assertAlmostEqual(result.position.size_base, 0.01)
        self.assertFalse(result.flipped)

    def test_flip_long_to_short_is_explicit(self) -> None:
        existing = PaperPosition("BTC-USDT:perpetual", "LONG", 0.01, 100000, 100000, 2)
        result = apply_perpetual_fill(
            existing,
            PaperFill("BTC-USDT:perpetual", "SELL", 0.02, 99000, 98990, 2),
        )
        self.assertTrue(result.flipped)
        self.assertEqual(result.position.side, "SHORT")
        self.assertAlmostEqual(result.position.size_base, 0.01)
        self.assertAlmostEqual(result.realized_pnl_delta_usd, -10.1, places=6)

    def test_spot_fails_closed(self) -> None:
        with self.assertRaises(ValueError):
            PaperFill("BTC-USD", "BUY", 0.01, 100000, 100010, 1, instrument_mode="SPOT")


class PaperRiskTests(unittest.TestCase):
    def test_kill_switch_vetoes(self) -> None:
        snapshot = PaperRiskSnapshot(100000, 100000, 100000, 0, 0, 0, True)
        result = evaluate_paper_risk(snapshot, proposed_notional_usd=1000)
        self.assertEqual(result.state, "VETO")
        self.assertIn("PAPER_KILL_SWITCH", result.reasons)

    def test_daily_loss_halts(self) -> None:
        snapshot = PaperRiskSnapshot(97000, 100000, 100000, 0, 0, 0, False)
        result = evaluate_paper_risk(snapshot, proposed_notional_usd=1000)
        self.assertEqual(result.state, "VETO")
        self.assertIn("PAPER_DAILY_LOSS_HALT", result.reasons)

    def test_position_limit_reduces_notional(self) -> None:
        snapshot = PaperRiskSnapshot(100000, 100000, 100000, 0, 0, 0, False)
        result = evaluate_paper_risk(snapshot, proposed_notional_usd=50000)
        self.assertEqual(result.state, "REDUCE")
        self.assertEqual(result.maximum_new_notional_usd, 25000.0)

    def test_stale_context_vetoes(self) -> None:
        snapshot = PaperRiskSnapshot(100000, 100000, 100000, 0, 0, 0, False, source_fresh=False)
        result = evaluate_paper_risk(snapshot, proposed_notional_usd=1000)
        self.assertEqual(result.state, "VETO")
        self.assertIn("PAPER_CONTEXT_STALE", result.reasons)


if __name__ == "__main__":
    unittest.main()
