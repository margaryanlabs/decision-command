"""Synthetic exchange-protocol fixtures; not historical market validation."""
import unittest
from research.financial_frontier_lab.e3_binance_futures_depth import (
    BinanceDepthError, apply_diff, from_snapshot, replay,
)


class TestBinanceDepth(unittest.TestCase):
    def setUp(self):
        self.snapshot = {"lastUpdateId": 100, "bids": [["99", "2"]],
                         "asks": [["101", "3"]]}

    def test_bridge_and_chain(self):
        events = [
            {"U": 99, "u": 102, "pu": 98, "b": [["100", "1"]], "a": []},
            {"U": 103, "u": 104, "pu": 102, "b": [["100", "0"]], "a": []},
        ]
        state = replay(self.snapshot, events)
        self.assertEqual((state.last_update_id, state.applied), (104, 2))
        self.assertNotIn(100, state.bids)

    def test_stale_before_bridge_ignored(self):
        event = {"U": 90, "u": 99, "pu": 89, "b": [], "a": []}
        self.assertFalse(apply_diff(from_snapshot(self.snapshot), event).bridged)

    def test_gap_before_bridge_rejected(self):
        with self.assertRaises(BinanceDepthError):
            replay(self.snapshot, [{"U": 102, "u": 103, "pu": 101, "b": [], "a": []}])

    def test_broken_previous_chain_rejected(self):
        state = replay(self.snapshot, [{"U": 101, "u": 101, "pu": 100, "b": [], "a": []}])
        with self.assertRaises(BinanceDepthError):
            apply_diff(state, {"U": 102, "u": 102, "pu": 99, "b": [], "a": []})

    def test_crossed_book_rejected(self):
        with self.assertRaises(BinanceDepthError):
            replay(self.snapshot, [{"U": 101, "u": 101, "pu": 100,
                                    "b": [["102", "1"]], "a": []}])

    def test_missing_bridge_rejected(self):
        with self.assertRaises(BinanceDepthError):
            replay(self.snapshot, [])

    def test_duplicate_price_rejected(self):
        with self.assertRaises(BinanceDepthError):
            replay(self.snapshot, [{"U": 101, "u": 101, "pu": 100,
                                    "b": [["100", "1"], ["100", "2"]], "a": []}])


if __name__ == "__main__":
    unittest.main()
