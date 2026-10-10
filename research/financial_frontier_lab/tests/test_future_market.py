"""Fake-data-only future market adapter tests, no actual HTTP calls or trades."""
from pathlib import Path
import tempfile
import unittest
from urllib.parse import urlparse, parse_qs

from research.financial_frontier_lab.staged_preregistration import (
    audit_staged_preregistrations, import_staged_preregistrations,
)
from research.financial_frontier_lab.future_market import collect_future_bars
from research.financial_frontier_lab.prospective import BAR_MS, evaluate_holdout


class FutureCollectorTests(unittest.TestCase):
    def setUp(self):
        self.t = tempfile.TemporaryDirectory()
        self.addCleanup(self.t.cleanup)
        self.home = Path(self.t.name) / "research"
        plans = audit_staged_preregistrations()["plans"]
        self.btc = next(x for x in plans if x["symbol"] == "BTCUSDT")
        import_staged_preregistrations(self.home)
        self.start = int(__import__("datetime").datetime.fromisoformat(
            self.btc["holdoutStartUtc"]).timestamp() * 1000)
        self.plan = self.btc["planSha256"]
        self.required_last_close = self.start + 97 * BAR_MS
        self.now = self.required_last_close + 65_000
        self.calls = []

    def fake(self, url):
        self.calls.append(url)
        parsed = urlparse(url)
        self.assertEqual(parsed.scheme, "https")
        self.assertEqual(parsed.netloc, "fapi.binance.com")
        self.assertEqual(parsed.path, "/fapi/v1/klines")
        q = parse_qs(parsed.query)
        self.assertEqual(q["symbol"], ["BTCUSDT"])
        self.assertEqual(q["interval"], ["15m"])
        count = int(q["limit"][0])
        first = int(q["startTime"][0])
        self.assertEqual(int(q["endTime"][0]), first + count * BAR_MS - 1)
        raw = []
        for i in range(count):
            t = first + i * BAR_MS
            v = 83500 + (i % 7) * 2.5 + i * 0.18
            raw.append([t, f"{v:.2f}", f"{v + 4:.2f}", f"{v - 4:.2f}",
                        f"{v + (i % 5 - 2) * 0.15:.2f}", "999.5",
                        t + BAR_MS - 1, "0", 20000, "477.1", "0", "0"])
        return raw

    def test_no_http_unless_approved_and_future_candle_closed(self):
        with self.assertRaisesRegex(ValueError, "Explicit"):
            collect_future_bars(self.home, plan_id=self.plan, now_ms=self.now,
                                fetcher=self.fake, allow_public_network=False)
        with self.assertRaisesRegex(ValueError, "fully closed"):
            collect_future_bars(self.home, plan_id=self.plan,
                                now_ms=self.required_last_close - 1,
                                fetcher=self.fake, allow_public_network=True)
        self.assertEqual(self.calls, [])

    def test_only_locked_future_source_can_be_collected_and_scored_after_close(self):
        got = collect_future_bars(self.home, plan_id=self.plan,
            now_ms=self.now, fetcher=self.fake, allow_public_network=True)
        self.assertEqual(len(self.calls), 1)
        self.assertTrue(got["observedBars"] >= 194)
        self.assertTrue(got["path"].endswith(self.plan + ".csv"))
        self.assertFalse(got["evaluated"])
        self.assertFalse(got["published"])
        self.assertFalse(got["sourceAuthenticatedIndependently"])
        self.assertEqual(got["productionAdmission"], "BLOCKED")
        # Exactly once: a pre-frozen train + synthetic future-only labels.
        outcome = evaluate_holdout(self.home, plan_id=self.plan,
                                  future_csv=Path(got["path"]), now_ms=self.now)
        self.assertEqual(outcome["observations"], 96)
        self.assertFalse(outcome["independentReplication"])
        self.assertEqual(outcome["scientificDiscoveries"], [])

    def test_bad_raw_source_does_not_get_saved_or_pass_replay(self):
        def missing(url):
            return self.fake(url)[:-1]
        with self.assertRaisesRegex(ValueError, "gaps"):
            collect_future_bars(self.home, plan_id=self.plan, now_ms=self.now,
                                fetcher=missing, allow_public_network=True)
        self.assertEqual(list(self.home.glob("prospective_future_*.csv")), [])


if __name__ == "__main__":
    unittest.main()
