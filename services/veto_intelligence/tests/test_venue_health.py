import unittest

from veto_intelligence.venue_context import VenueContext, VenueHealthRegistry, integrity_filter


class VenueHealthTests(unittest.TestCase):
    def test_quarantine_requires_repeated_bad_observations(self):
        registry=VenueHealthRegistry(quarantine_after=2,recover_after=3)
        one=registry.observe("okx","BTC",healthy=False,reason="outlier")
        self.assertEqual(one.status,"HEALTHY")
        two=registry.observe("okx","BTC",healthy=False,reason="outlier")
        self.assertEqual(two.status,"QUARANTINED")
        self.assertEqual(two.quarantines,1)

    def test_recovery_requires_repeated_good_observations(self):
        registry=VenueHealthRegistry(quarantine_after=2,recover_after=3)
        registry.observe("okx","BTC",healthy=False,reason="outlier")
        registry.observe("okx","BTC",healthy=False,reason="outlier")
        self.assertEqual(registry.observe("okx","BTC",healthy=True).status,"QUARANTINED")
        self.assertEqual(registry.observe("okx","BTC",healthy=True).status,"QUARANTINED")
        recovered=registry.observe("okx","BTC",healthy=True)
        self.assertEqual(recovered.status,"HEALTHY")
        self.assertEqual(recovered.good_streak,3)

    def test_quarantined_quote_is_excluded_even_when_current_tick_is_sane(self):
        healthy=VenueContext("bybit","BTC",9999,10001,10000,0,1_000_000)
        quarantined=VenueContext("okx","BTC",9999,10001,10000,0,1_000_000,health_status="QUARANTINED",health_score=30,health_reason="recovery pending")
        accepted,rejected=integrity_filter([healthy,quarantined])
        self.assertEqual([r.venue for r in accepted],["bybit"])
        self.assertEqual([r.venue for r in rejected],["okx"])


if __name__=="__main__": unittest.main()
