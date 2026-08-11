import unittest

from veto_intelligence.champion import ModelEvidence, compare_models, rollback_guard


class ChampionTests(unittest.TestCase):
    def test_small_challenger_stays_shadow(self):
        champion=ModelEvidence("c",500,4.0,.58,.9,3)
        challenger=ModelEvidence("x",120,8.0,.65,.9,3)
        decision=compare_models(champion,challenger)
        self.assertEqual(decision.status,"HOLD_CHALLENGER")
        self.assertFalse(decision.review_required)

    def test_strong_challenger_requires_manual_review(self):
        champion=ModelEvidence("c",600,3.0,.57,.85,3)
        challenger=ModelEvidence("x",650,6.0,.61,.92,4)
        decision=compare_models(champion,challenger)
        self.assertEqual(decision.status,"REVIEW_REQUIRED")
        self.assertTrue(decision.review_required)
        self.assertAlmostEqual(decision.edge_delta_bps,3.0)

    def test_decayed_challenger_does_not_win(self):
        champion=ModelEvidence("c",600,3.0,.57,.85,3)
        challenger=ModelEvidence("x",650,7.0,.63,.3,4)
        self.assertEqual(compare_models(champion,challenger).status,"HOLD_CHALLENGER")

    def test_champion_health_can_raise_rollback_review(self):
        champion=ModelEvidence("c",600,-1.0,.47,.3,3)
        decision=rollback_guard(champion)
        self.assertEqual(decision.status,"ROLLBACK_REVIEW")
        self.assertTrue(decision.review_required)


if __name__ == "__main__": unittest.main()
