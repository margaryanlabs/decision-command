import unittest

from veto_intelligence.paper_intent_risk_reconciler import intent_loss_streak


class PaperIntentRiskReconcilerTests(unittest.TestCase):
    def test_multiple_fill_losses_count_as_one_intent_upstream(self) -> None:
        self.assertEqual(intent_loss_streak((-25.0, -10.0, 5.0)), 2)

    def test_flat_intents_do_not_reset_realized_loss_streak(self) -> None:
        self.assertEqual(intent_loss_streak((0.0, -25.0, 0.0, -10.0, 5.0)), 2)

    def test_win_resets_older_losses(self) -> None:
        self.assertEqual(intent_loss_streak((-25.0, 10.0, -100.0)), 1)

    def test_no_realized_losses_is_zero(self) -> None:
        self.assertEqual(intent_loss_streak((0.0, 0.0, 10.0)), 0)


if __name__ == "__main__":
    unittest.main()
