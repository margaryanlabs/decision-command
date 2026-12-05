import unittest
from datetime import datetime, timezone, timedelta
from veto_research.commercial_analytics import Event, Attempt, funnel, calibration

T = datetime(2026, 11, 1, tzinfo=timezone.utc)

def event(i, actor, kind, days):
    return Event(f'{i:064x}', f'{actor:064x}', kind, T+timedelta(days=days))

def cohort(rows, complete=True, cutoff=10):
    return funnel(rows, start=T, end=T+timedelta(days=3), cutoff=T+timedelta(days=cutoff), complete=complete)

def attempt(i, mode='pulse', cost=1000, quality=True):
    return Attempt(f'{i:064x}', mode, cost, 100+i, quality, cost is not None)

class AnalyticsTests(unittest.TestCase):
    def test_ordered_cohort_and_dedup(self):
        rows=[event(1,1,'registered',0),event(2,1,'welcome_granted',1),event(3,1,'first_research',2),event(4,1,'paid_activated',3),event(5,2,'registered',1),event(6,2,'paid_activated',2)]
        r=cohort(rows+[rows[0]])
        self.assertEqual(list(r['counts'].values()),[2,1,1,1])
        self.assertEqual(r['ordered_paid_conversion'],.5)
    def test_retention_excludes_immature(self):
        r=cohort([event(1,1,'registered',0),event(2,1,'research_completed',7),event(3,2,'registered',2)],cutoff=8)
        self.assertEqual((r['d7_eligible'],r['d7_retained'],r['d7_research_retention']),(1,1,1))
    def test_unknown_and_empty_distinct(self):
        self.assertIsNone(cohort([],False))
        self.assertIsNone(cohort([])['ordered_paid_conversion'])
    def test_conflicting_event_key(self):
        with self.assertRaises(ValueError):cohort([event(1,1,'registered',0),event(1,2,'registered',0)])
    def test_future_event_and_multiple_registrations(self):
        for rows in [[event(1,1,'registered',11)],[event(1,1,'registered',0),event(2,1,'registered',1)]]:
            with self.assertRaises(ValueError):cohort(rows)
    def test_calibration_percentiles(self):
        r=calibration([attempt(i,cost=i*1000) for i in range(1,21)],complete=True,approved_budget_microusd=300000,min_samples=20)
        p=r['modes']['pulse']
        self.assertEqual((p['p50_cost_microusd'],p['p95_cost_microusd']),(10000,19000))
        self.assertTrue(p['sufficient_sample']);self.assertFalse(r['launch_approved'])
    def test_unsettled_cost_unknown(self):
        r=calibration([attempt(1),attempt(2,cost=None,quality=None)],complete=True,approved_budget_microusd=2000,min_samples=1)
        self.assertEqual(r['unresolved'],1);self.assertIsNone(r['remaining_microusd']);self.assertFalse(r['modes']['pulse']['sufficient_sample'])
    def test_overrun_and_duplicate(self):
        r=calibration([attempt(1)],complete=True,approved_budget_microusd=500)
        self.assertTrue(r['budget_exceeded']);self.assertEqual(r['remaining_microusd'],0)
        with self.assertRaises(ValueError):calibration([attempt(1),attempt(1)],complete=True,approved_budget_microusd=2000)
    def test_incomplete_export(self):
        self.assertIsNone(calibration([],complete=False,approved_budget_microusd=1000))
    def test_missing_quality_and_empty_mode(self):
        r=calibration([attempt(1,quality=None)],complete=True,approved_budget_microusd=1000,min_samples=1)
        self.assertFalse(r['modes']['pulse']['sufficient_sample']);self.assertIsNone(r['modes']['core']['p95_cost_microusd'])

if __name__ == '__main__':unittest.main()
