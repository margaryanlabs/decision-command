import unittest

from veto_intelligence.locked_comparison import evaluate_pairs


class LockedComparisonTests(unittest.TestCase):
    def test_running_when_sample_is_below_locked_minimum(self):
        row=evaluate_pairs([1.0]*20,[3.0]*20,minimum_pairs=300,session_finished=False)
        self.assertEqual(row.status,"RUNNING")
        self.assertEqual(row.matched_pairs,20)

    def test_finished_small_sample_is_insufficient(self):
        row=evaluate_pairs([1.0]*20,[3.0]*20,minimum_pairs=300,session_finished=True)
        self.assertEqual(row.status,"INSUFFICIENT")

    def test_advantage_below_threshold_holds(self):
        champion=[1.0]*300
        challenger=[2.0]*300
        row=evaluate_pairs(champion,challenger,minimum_pairs=300,session_finished=True)
        self.assertEqual(row.status,"HOLD")
        self.assertLess(row.paired_advantage_bps,1.5)

    def test_low_pair_win_rate_holds(self):
        champion=[0.0]*300
        challenger=[3.0 if i<150 else -0.1 for i in range(300)]
        row=evaluate_pairs(champion,challenger,minimum_pairs=300,session_finished=True)
        self.assertEqual(row.status,"HOLD")
        self.assertLess(row.challenger_pair_win_rate,.55)

    def test_mature_paired_advantage_becomes_contender_only(self):
        champion=[0.0]*300
        challenger=[2.5 if i<210 else -0.2 for i in range(300)]
        row=evaluate_pairs(champion,challenger,minimum_pairs=300,session_finished=True)
        self.assertEqual(row.status,"CONTENDER")
        self.assertGreaterEqual(row.paired_advantage_bps,1.5)
        self.assertGreaterEqual(row.challenger_pair_win_rate,.55)

if __name__ == "__main__":
    unittest.main()
