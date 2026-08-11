import unittest
from veto_intelligence.validation import path_excursion, rolling_walk_forward, detect_edge_decay, interaction_spread

class ValidationTests(unittest.TestCase):
    def test_long_path_excursion(self):
        s=path_excursion(100,[101,98,104,103],"long")
        self.assertAlmostEqual(s.mfe_bps,400)
        self.assertAlmostEqual(s.mae_bps,-200)
        self.assertAlmostEqual(s.terminal_edge_bps,300)

    def test_short_path_excursion(self):
        s=path_excursion(100,[99,102,96],"short")
        self.assertAlmostEqual(s.mfe_bps,400)
        self.assertAlmostEqual(s.mae_bps,-200)

    def test_walk_forward_is_out_of_sample(self):
        edges=[5.0]*240; hits=[True]*240
        folds=rolling_walk_forward(edges,hits,train_size=120,test_size=40)
        self.assertEqual(len(folds),3)
        self.assertEqual(folds[0].test_start,120)
        self.assertEqual(folds[0].test_mean_edge_bps,5.0)

    def test_decay_detected(self):
        state=detect_edge_decay([6.0]*80+[1.0]*80,window=80)
        self.assertEqual(state.status,"DECAY")
        self.assertLess(state.retention_ratio,0.45)

    def test_decay_needs_sample(self):
        self.assertEqual(detect_edge_decay([5.0]*50,window=40).status,"INSUFFICIENT")

    def test_interaction_spread(self):
        rows=[]
        for i in range(100):
            a=i/100; b=i/100; edge=8.0 if i>=75 else (-3.0 if i<=25 else 0.0)
            rows.append((a,b,edge))
        result=interaction_spread(rows)
        self.assertIsNotNone(result["spread_bps"])
        self.assertGreater(result["spread_bps"],0)

if __name__ == "__main__": unittest.main()
