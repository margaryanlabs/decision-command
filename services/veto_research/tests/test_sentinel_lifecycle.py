import unittest
from dataclasses import replace
from unittest.mock import patch
import test_sentinel_intelligence as fixtures
from test_sentinel_intelligence import fixture, END, NOW, STEP
from veto_research.sentinel_lifecycle import Checkpoint, plan, configured


class LifecycleTests(unittest.TestCase):
    def setUp(self):
        self.f=fixtures.SentinelTests();self.f.setUp();self.addCleanup(self.f.doCleanups)
        self.cp=Checkpoint('BTCUSDT',END,'a'*64)
        _,self.f.records['b'*64]=fixture(END+STEP,'b'*64,89)

    def run_plan(self, checkpoint=None, opt=False, at=NOW):
        return plan(self.f.old,self.f.new,'BTCUSDT',at,object(),checkpoint=checkpoint,delivery_opt_in=opt)

    def test_bootstrap_no_backfill(self):
        r=self.run_plan(opt=True);self.assertEqual(r['state'],'BASELINE_ONLY');self.assertEqual(r['events'],[])
        self.assertEqual(r['next_checkpoint'],Checkpoint('BTCUSDT',END+STEP,'b'*64))

    def test_transition_and_candidate(self):
        r=self.run_plan(self.cp,True);self.assertEqual(r['state'],'TRANSITION_PLANNED')
        self.assertEqual(len(r['delivery_candidates']),1);self.assertEqual(r['events'][0]['priority'],'REVIEW_FIRST')
        self.assertFalse(r['notification_sent']);self.assertFalse(r['grants_execution_authority'])
        self.assertEqual(r,self.run_plan(self.cp,True))

    def test_default_no_delivery(self):
        r=self.run_plan(self.cp);self.assertEqual(r['delivery_candidates'],[]);self.assertEqual(r['events'][0]['delivery_policy'],'JOURNAL_ONLY')

    def test_expired_candidate(self):
        r=self.run_plan(self.cp,True,END+STEP+900001);self.assertEqual(r['delivery_candidates'],[])
        self.assertEqual(r['state'],'TRANSITION_PLANNED')

    def test_already_processed_and_conflict(self):
        cp=Checkpoint('BTCUSDT',END+STEP,'b'*64)
        self.assertEqual(self.run_plan(cp)['state'],'ALREADY_PROCESSED')
        self.assertEqual(self.run_plan(replace(cp,evidence_id='c'*64))['state'],'CHECKPOINT_CONFLICT')
        self.assertEqual(self.f.calls,[])

    def test_no_silent_checkpoint_jump(self):
        for cp in (replace(self.cp,observed_ms=END-STEP),replace(self.cp,evidence_id='c'*64)):
            r=self.run_plan(cp);self.assertEqual(r['state'],'CHECKPOINT_GAP_OR_CONFLICT');self.assertIsNone(r['next_checkpoint'])

    def test_verification_failure(self):
        self.f.records['b'*64]['fresh']=False
        r=self.run_plan(self.cp);self.assertEqual(r['state'],'UNAVAILABLE');self.assertIsNone(r['next_checkpoint'])

    def test_no_change_advances(self):
        _,self.f.records['b'*64]=fixture(END+STEP,'b'*64)
        r=self.run_plan(self.cp,True);self.assertEqual(r['state'],'TRANSITION_PLANNED');self.assertEqual(r['events'],[]);self.assertIsNotNone(r['next_checkpoint'])

    def test_wrong_scope_and_opt_in_type(self):
        self.assertEqual(self.run_plan(replace(self.cp,symbol='ETHUSDT'))['state'],'UNAVAILABLE')
        self.assertEqual(self.run_plan(self.cp,'true')['state'],'UNAVAILABLE')

    def test_disabled_config_no_read(self):
        with patch.dict('os.environ',{'VETO_CONTINUOUS_MARKET_ENABLED':'false'}):
            def deny(*a): raise AssertionError('must not read')
            r=configured(deny,'actor','BTCUSDT',NOW,store_factory=deny)
            self.assertEqual(r['state'],'NOT_CONFIGURED')

    def test_configured_bounded_read(self):
        from contextlib import contextmanager
        seen=[]
        class Conn:
            def execute(_,sql,params):
                seen.append((sql,params));return _
            def fetchall(_): return [self.f.new,self.f.old]
        @contextmanager
        def session(actor):
            self.assertEqual(actor,'actor');yield Conn()
        with patch.dict('os.environ',{'VETO_CONTINUOUS_MARKET_ENABLED':'true','VETO_MARKET_BRIEF_SOURCE_APPROVED':'true'}):
            r=configured(session,'actor','BTCUSDT',NOW,checkpoint=self.cp,store_factory=object)
        self.assertEqual(r['state'],'TRANSITION_PLANNED');self.assertIn('limit 2',seen[0][0]);self.assertEqual(seen[0][1],('BTCUSDT',NOW))

if __name__=='__main__':unittest.main()
