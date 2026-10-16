import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.governed_paper_health import (
    _GOVERNOR_CYCLE_QUERY, fetch_governed_paper_last_cycle,
)
from veto_intelligence.health_server import HealthState


class GovernorHealthTests(unittest.TestCase):
    def setUp(self):
        self.at = datetime(2026, 10, 16, 11, 0, tzinfo=timezone.utc)

    def test_no_cycle_never_passes_even_with_live_market_worker(self):
        state = HealthState()
        state.mark_initialized()
        state.mark_ready("fresh market data")
        valid, report = state.governor_report(now=self.at)
        self.assertFalse(valid)
        self.assertEqual(report["status"], "monitor_disabled")
        self.assertFalse(report["proves_ready_trade"])
        self.assertFalse(report["grants_execution_authority"])
        self.assertFalse(report["live_order_permission"])
        state.observe_governor(None,checked_at=self.at)
        valid, _ = state.governor_report(now=self.at)
        self.assertFalse(valid)

    def test_recent_wait_cycle_proves_pipeline_persistence_not_trade(self):
        state = HealthState()
        state.observe_governor(self.at - timedelta(seconds=30),checked_at=self.at)
        ok, report=state.governor_report(now=self.at)
        self.assertTrue(ok)
        self.assertEqual(report["status"],"recorded_wait_or_ready")
        self.assertFalse(report["proves_ready_trade"])
        self.assertFalse(report["grants_execution_authority"])

    def test_both_probes_and_recorded_cycles_must_be_fresh(self):
        state = HealthState()
        state.observe_governor(self.at - timedelta(seconds=500),checked_at=self.at)
        self.assertFalse(state.governor_report(now=self.at)[0])
        state.observe_governor(self.at - timedelta(seconds=120),
                               checked_at=self.at-timedelta(seconds=100))
        self.assertFalse(state.governor_report(now=self.at)[0])
        state.observe_governor(self.at+timedelta(seconds=15),checked_at=self.at)
        self.assertFalse(state.governor_report(now=self.at)[0])
        state.observe_governor(self.at,checked_at=self.at+timedelta(seconds=15))
        self.assertFalse(state.governor_report(now=self.at)[0])

    def test_stopped_worker_withdraws_old_governor_health(self):
        state = HealthState()
        state.observe_governor(self.at, checked_at=self.at)
        self.assertTrue(state.governor_report(now=self.at)[0])
        state.mark_stopping()
        ok, report = state.governor_report(now=self.at)
        self.assertFalse(ok)
        self.assertEqual(report["status"], "monitor_disabled")
        self.assertIsNone(report["last_cycle_at"])

    def test_untrusted_naive_timestamp_fails_closed(self):
        state = HealthState()
        with self.assertRaises(ValueError):
            state.observe_governor(datetime(2026,10,16,11,0))

    def test_read_only_query_requires_owner_bound_paper_only_evidence(self):
        self.assertIn("veto.paper_autonomy_binding",_GOVERNOR_CYCLE_QUERY)
        self.assertIn("x.paper_portfolio_id=b.paper_portfolio_id",_GOVERNOR_CYCLE_QUERY)
        self.assertIn("b.source_class='PAPER_SIMULATED'",_GOVERNOR_CYCLE_QUERY)
        self.assertIn("b.grants_live_execution_authority=false",_GOVERNOR_CYCLE_QUERY)
        self.assertNotIn("veto.paper_lab_runs",_GOVERNOR_CYCLE_QUERY)
        self.assertNotIn("insert into",_GOVERNOR_CYCLE_QUERY.lower())


class _FakeAcquire:
    def __init__(self, value):
        self.value=value
    async def __aenter__(self):
        return self
    async def __aexit__(self,*_):
        return False
    async def fetchval(self,query):
        assert query == _GOVERNOR_CYCLE_QUERY
        return self.value


class _FakePool:
    def __init__(self,value):
        self.value=value
    def acquire(self):
        return _FakeAcquire(self.value)


class GovernorHealthProbeTests(unittest.IsolatedAsyncioTestCase):
    async def test_owner_bound_cycle_is_read_back_only(self):
        at=datetime(2026,10,16,11,0,tzinfo=timezone.utc)
        self.assertEqual(await fetch_governed_paper_last_cycle(_FakePool(at)),at)
        self.assertIsNone(await fetch_governed_paper_last_cycle(_FakePool(None)))
        with self.assertRaises(ValueError):
            await fetch_governed_paper_last_cycle(_FakePool(datetime(2026,10,16)))


if __name__ == "__main__":
    unittest.main()
