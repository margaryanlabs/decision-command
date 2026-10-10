"""Synthetic invariant tests only; no evidence of real L2 alpha."""
import unittest
from research.financial_frontier_e1b.replay import BookRebuilder, ResearchProtocol, ProtocolError, anchored_depth

def m(u,t,qty=10,kind="delta",bids=None,asks=None):
    return {"type":kind,"cts":t*1000,"data":{"u":u,"seq":u,
        "b":bids if bids is not None else [["99.99",str(qty)],["99.70","3"]],
        "a":asks if asks is not None else [["100.01",str(qty)],["100.30","3"]]}}

class E1BResearchTests(unittest.TestCase):
    def test_book_snapshot_then_delta_delete(self):
        c=BookRebuilder()
        c.feed(m(10,0,kind="snapshot"),snapshot=True)
        r=c.feed(m(11,1,bids=[["99.99","0"],["99.95","10"]],asks=[]))
        self.assertEqual(r.bids[0][0],99.95)

    def test_missing_updates_fail_closed(self):
        c=BookRebuilder();c.feed(m(10,0,kind="snapshot"),snapshot=True)
        with self.assertRaisesRegex(ProtocolError,"update-id gap"):c.feed(m(12,1))
        with self.assertRaisesRegex(ProtocolError,"snapshot before delta"):c.feed(m(13,2))
        self.assertEqual(c.feed(m(20,3,kind="snapshot"),snapshot=True).segment,2)

    def test_reset_requires_new_snapshot(self):
        c=BookRebuilder();c.feed(m(10,0,kind="snapshot"),snapshot=True)
        with self.assertRaisesRegex(ProtocolError,"reset u=1"):c.feed(m(1,1))

    def test_invalid_book_and_nonfinite(self):
        c=BookRebuilder()
        with self.assertRaisesRegex(ProtocolError,"crossed"):
            c.feed(m(10,0,kind="snapshot",bids=[["101","1"]],asks=[["100","1"]]),snapshot=True)
        with self.assertRaisesRegex(ProtocolError,"Nonpositive or nonfinite"):
            c.feed(m(10,0,kind="snapshot",bids=[["nan","1"]],asks=[["101","1"]]),snapshot=True)

    def test_partial_band_rejected(self):
        c=BookRebuilder();c.feed(m(10,0,kind="snapshot"),snapshot=True)
        f=c.feed(m(11,1,bids=[["99.70","0"]],asks=[]))
        with self.assertRaisesRegex(ProtocolError,"Truncated"):
            anchored_depth(f,"bid",f.mid,10)

    def test_historical_completion_only_after_observation(self):
        c=BookRebuilder();p=ResearchProtocol(lookback=4,min_completed=1)
        for i in range(4):p.observe(c.feed(m(100+i,i,kind="snapshot" if i==0 else "delta"),snapshot=i==0))
        beginning=p.observe(c.feed(m(104,4,qty=1)))
        self.assertEqual(beginning.bid_completed_count,0)
        self.assertIsNone(beginning.bid_prior_recovery_median_ms)
        last=p.observe(c.feed(m(105,5)))
        self.assertEqual(last.bid_prior_recovery_median_ms,1000)
        self.assertEqual(last.ask_prior_recovery_median_ms,1000)

    def test_incomplete_episode_is_censored_not_recovered(self):
        c=BookRebuilder();p=ResearchProtocol(lookback=4,horizon_ms=2000,min_completed=1)
        for i in range(8):p.observe(c.feed(m(100+i,i,qty=1 if i>=4 else 10,
                   kind="snapshot" if i==0 else "delta"),snapshot=i==0))
        self.assertTrue(any(e.endpoint=="RIGHT_CENSORED" for e in p.events))
        self.assertEqual(p.past_only_features(7000).bid_completed_count,0)

    def test_future_completion_does_not_rewrite_past(self):
        c=BookRebuilder();p=ResearchProtocol(lookback=4,min_completed=1)
        for i in range(7):p.observe(c.feed(m(100+i,i,qty=1 if i==4 else 10,
                   kind="snapshot" if i==0 else "delta"),snapshot=i==0))
        with self.assertRaisesRegex(ProtocolError,"exact observed cutoff"):
            p.past_only_features(4000)

    def test_new_snapshot_resets_segment_history(self):
        c=BookRebuilder();p=ResearchProtocol(lookback=4)
        for i in range(5):p.observe(c.feed(m(100+i,i,kind="snapshot" if i==0 else "delta"),snapshot=i==0))
        p.observe(c.feed(m(200,6,kind="snapshot"),snapshot=True))
        self.assertEqual(p.quarantines,1)
        self.assertEqual(len(p.past),1)

    def test_ambiguity_is_not_falsely_ordered(self):
        c=BookRebuilder();p=ResearchProtocol(lookback=4,min_completed=1,adverse_bps=.3)
        for i in range(4):p.observe(c.feed(m(40+i,i,kind="snapshot" if i==0 else "delta"),snapshot=i==0))
        p.observe(c.feed(m(44,4,qty=1)))
        p.observe(c.feed(m(45,5,bids=[["99.99","10"],["99.70","3"]],
                           asks=[["100.001","10"],["100.30","3"]])))
        self.assertIn("AMBIGUOUS",[e.endpoint for e in p.events if e.side=="bid"])

    def test_no_synthetic_scientific_alpha(self):
        self.assertEqual(ResearchProtocol().summary()["scientific_claim"],"NONE")

if __name__=="__main__":unittest.main()
