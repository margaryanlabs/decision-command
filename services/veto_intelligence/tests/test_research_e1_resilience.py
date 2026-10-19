"""Synthetic-only invariant tests; these are not evidence of market alpha."""
from dataclasses import replace
import unittest

from veto_intelligence.research_e1_resilience import DepthFrame, measure_resilience


def frame(t, qty=10):
    return DepthFrame(t*1000,
        ((99.98, qty), (99.94, 2.0)),
        ((100.02, qty), (100.06, 2.0)))


class E1ResearchTests(unittest.TestCase):
    def setUp(self):
        self.series = [frame(i, 2 if i in {8,12,16} else 10) for i in range(20)]

    def test_completed_events_and_recovery(self):
        report = measure_resilience(self.series, as_of_ms=19000)
        self.assertEqual(report.status, 'RESEARCH_FEATURE_READY')
        self.assertEqual(report.completed_bid_events, 3)
        self.assertEqual(report.completed_ask_events, 3)
        self.assertEqual(report.bid_recovery_median_ms, 1000)
        self.assertEqual(report.ask_recovery_median_ms, 1000)

    def test_no_future_observation_leakage(self):
        report = measure_resilience(self.series, as_of_ms=19000)
        extended = self.series + [frame(i,2) for i in range(20,25)]
        self.assertEqual(measure_resilience(extended, as_of_ms=19000),report)

    def test_censored_events_never_count_as_recoveries(self):
        current = [frame(i,2 if i in {8,12,16,19} else 10) for i in range(20)]
        report = measure_resilience(current, as_of_ms=19000)
        self.assertEqual(report.censored_bid_events, 1)
        self.assertEqual(report.completed_bid_events, 3)

    def test_truncated_books_fail_closed(self):
        broken = replace(self.series[0], bids=((99.98,10.0),))
        with self.assertRaisesRegex(ValueError,'truncated'):
            measure_resilience([broken]+self.series[1:], as_of_ms=19000)

    def test_gaps_and_unsorted_frames_fail_closed(self):
        bad=[self.series[0],replace(self.series[1],ts_ms=50000)]+self.series[2:]
        with self.assertRaisesRegex(ValueError,'strictly increasing'):
            measure_resilience(bad,as_of_ms=19000)
        gap=[replace(f,ts_ms=f.ts_ms + (30000 if i>=10 else 0)) for i,f in enumerate(self.series)]
        with self.assertRaisesRegex(ValueError,'Missing L2 interval'):
            measure_resilience(gap,as_of_ms=49000)

    def test_insufficient_completed_events_marked_not_ready(self):
        quiet=[frame(i) for i in range(20)]
        r=measure_resilience(quiet,as_of_ms=19000)
        self.assertEqual(r.status,'INSUFFICIENT_REPLENISHMENT_HISTORY')
        self.assertIsNone(r.bid_recovery_median_ms)


if __name__=='__main__': unittest.main()
