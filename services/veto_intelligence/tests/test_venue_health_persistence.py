import unittest

from veto_intelligence.venue_context import VenueHealthRegistry
from veto_intelligence.venue_health_persistence import restore_venue_health, snapshot_venue_health


class VenueHealthPersistenceTests(unittest.TestCase):
    def test_quarantine_survives_round_trip(self):
        source = VenueHealthRegistry(quarantine_after=2, recover_after=3)
        source.observe("binance", "BTC", healthy=False, reason="fetch failure")
        source.observe("binance", "BTC", healthy=False, reason="fetch failure")
        source.observe("okx", "ETH", healthy=True)

        rows = snapshot_venue_health(source)
        restored = VenueHealthRegistry(quarantine_after=2, recover_after=3)
        count = restore_venue_health(rows, restored)

        self.assertEqual(count, 2)
        btc = restored.state("binance", "BTC")
        self.assertEqual(btc.status, "QUARANTINED")
        self.assertEqual(btc.bad_streak, 2)
        self.assertEqual(btc.good_streak, 0)
        self.assertEqual(btc.failures, 2)
        self.assertEqual(btc.quarantines, 1)
        self.assertEqual(btc.reason, "fetch failure")

    def test_recovery_continues_after_restore(self):
        source = VenueHealthRegistry(quarantine_after=2, recover_after=3)
        source.observe("bybit", "SOL", healthy=False, reason="outlier")
        source.observe("bybit", "SOL", healthy=False, reason="outlier")
        source.observe("bybit", "SOL", healthy=True)

        restored = VenueHealthRegistry(quarantine_after=2, recover_after=3)
        restore_venue_health(snapshot_venue_health(source), restored)
        self.assertEqual(restored.state("bybit", "SOL").status, "QUARANTINED")
        self.assertEqual(restored.state("bybit", "SOL").good_streak, 1)

        restored.observe("bybit", "SOL", healthy=True)
        self.assertEqual(restored.state("bybit", "SOL").status, "QUARANTINED")
        restored.observe("bybit", "SOL", healthy=True)
        self.assertEqual(restored.state("bybit", "SOL").status, "HEALTHY")
        self.assertEqual(restored.state("bybit", "SOL").reason, "")


if __name__ == "__main__":
    unittest.main()
