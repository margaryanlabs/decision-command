"""Regression: governed paper cycle does not starve late-market symbols.

These checks never access a DB, create paper fills, or grant execution authority.
"""
import unittest

from veto_intelligence.paper_closed_loop_runner import (
    PAPER_SYMBOLS_PER_TICK, rotating_paper_symbol_batch,
)


class GovernedPaperBatchTests(unittest.TestCase):
    def test_batches_cover_entire_universe_without_skipping_last_symbol(self):
        symbols=("BTC","ETH","SOL","BNB","XRP","LINK","SUI")
        cursor=0
        rounds=[]
        for _ in range(7):
            batch,cursor=rotating_paper_symbol_batch(symbols,cursor)
            self.assertLessEqual(len(batch),PAPER_SYMBOLS_PER_TICK)
            rounds.extend(batch)
        self.assertEqual(set(rounds),set(symbols))
        self.assertTrue(all(rounds.count(s)==2 for s in symbols))
        self.assertEqual(cursor,0)

    def test_small_universe_never_duplicates_in_a_single_tick(self):
        self.assertEqual(rotating_paper_symbol_batch(("BTC",),0),(("BTC",),0))
        self.assertEqual(rotating_paper_symbol_batch(("BTC","ETH"),1),(("ETH","BTC"),1))

    def test_deduplicated_universe_and_empty_does_not_crash(self):
        self.assertEqual(rotating_paper_symbol_batch((),0),((),0))
        self.assertEqual(rotating_paper_symbol_batch(("BTC","BTC","ETH"),0),(("BTC","ETH"),0))

    def test_rejects_unbounded_per_tick_batch(self):
        with self.assertRaises(ValueError):
            rotating_paper_symbol_batch(("BTC",),0,5)
        with self.assertRaises(ValueError):
            rotating_paper_symbol_batch(("BTC",),0,0)


if __name__ == "__main__":
    unittest.main()
