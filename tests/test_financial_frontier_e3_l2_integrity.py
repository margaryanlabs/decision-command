"""Synthetic engineering fixtures only: NOT real market evidence."""
import unittest

from research.financial_frontier_lab.e3_l2_integrity import Delta, L2IntegrityError, replay


class TestL2Integrity(unittest.TestCase):
    def setUp(self):
        self.bids = {"99": "2"}
        self.asks = {"101": "3"}

    def run_book(self, updates):
        return replay(10, self.bids, self.asks, updates)

    def test_valid_sequence_and_delete(self):
        out = self.run_book([Delta(11, 11, {"100": "1"}, {}),
                             Delta(12, 12, {"100": "0"}, {})])
        self.assertEqual(out["last_sequence"], 12)
        self.assertEqual(out["best_bid"], "99")

    def test_gap_rejected(self):
        with self.assertRaises(L2IntegrityError):
            self.run_book([Delta(12, 12, {}, {})])

    def test_overlap_rejected(self):
        with self.assertRaises(L2IntegrityError):
            self.run_book([Delta(10, 10, {}, {})])

    def test_range_rejected(self):
        with self.assertRaises(L2IntegrityError):
            self.run_book([Delta(11, 12, {}, {})])

    def test_crossed_rejected(self):
        with self.assertRaises(L2IntegrityError):
            self.run_book([Delta(11, 11, {"102": "1"}, {})])

    def test_invalid_negative_quantity(self):
        with self.assertRaises(L2IntegrityError):
            self.run_book([Delta(11, 11, {"100": "-1"}, {})])

    def test_empty_side_rejected(self):
        with self.assertRaises(L2IntegrityError):
            self.run_book([Delta(11, 11, {}, {"101": "0"})])


if __name__ == "__main__":
    unittest.main()
