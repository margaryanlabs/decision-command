import unittest

from veto_intelligence.venue_context import VenueContext, consensus_metrics, integrity_filter


def row(venue: str, mid: float, spread_bps: float = 2.0):
    half = mid * spread_bps / 20_000
    return VenueContext(venue, "BTC", mid-half, mid+half, mid, 0.0, 1_000_000.0)


class FeedIntegrityTests(unittest.TestCase):
    def test_outlier_venue_is_excluded_from_consensus(self):
        rows=[row("bybit",100.00),row("binance",100.01),row("okx",99.99),row("hyperliquid",101.00)]
        healthy,rejected=integrity_filter(rows)
        self.assertEqual({x.venue for x in rejected},{"hyperliquid"})
        self.assertEqual(len(healthy),3)
        m=consensus_metrics(rows)
        self.assertAlmostEqual(m["consensus_mid"],100.00,places=2)
        self.assertEqual(m["excluded_venue_count"],1.0)
        self.assertEqual(m["venue_count"],3.0)
        self.assertEqual(m["feed_integrity_score"],75.0)

    def test_crossed_or_wide_feed_is_excluded(self):
        bad=VenueContext("okx","BTC",100.2,100.0,100.1,0.0,1_000_000.0)
        wide=row("hyperliquid",100.0,80.0)
        healthy,rejected=integrity_filter([row("bybit",100),row("binance",100),bad,wide])
        self.assertEqual({x.venue for x in rejected},{"okx","hyperliquid"})
        self.assertEqual({x.venue for x in healthy},{"bybit","binance"})

    def test_no_healthy_feeds_returns_zero_confidence_consensus(self):
        rows=[VenueContext("bybit","BTC",100.2,100.0,100.1,0.0,1),VenueContext("binance","BTC",0,0,0,0.0,1)]
        m=consensus_metrics(rows)
        self.assertEqual(m["venue_count"],0.0)
        self.assertEqual(m["feed_integrity_score"],0.0)


if __name__=="__main__": unittest.main()
