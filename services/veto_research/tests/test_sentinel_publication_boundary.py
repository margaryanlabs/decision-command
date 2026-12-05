"""Sentinel's trusted worker boundary; synthetic receipts, no real DB."""
import os
import unittest
from unittest.mock import Mock, patch
from veto_research import scenario_sentinel as s, market_brief as mb

END = 1800000000000 // mb.STEP * mb.STEP
EID = 'a' * 64


def brief():
    scope = mb.scope('BTCUSDT')
    return {'kind':'VETO_MARKET_BRIEF','version':mb.VERSION,'mode':'RULE_BASED',
            'decision':'WAIT','context':scope,
            'evidence':{**scope,'id':EID,'quality':'VALIDATED_CLOSED_CONTIGUOUS',
                        'observation_time_ms':END,'request_time_ms':END+10,'ingestion_time_ms':END+20},
            'facts':{'close':100.0}}


def watch():
    return {'symbol':'BTCUSDT','state':'WATCHING','direction':'UP',
            'confirmation':105.,'invalidation':95.,'created_ms':END-mb.STEP+100,
            'last_observed_ms':END-mb.STEP,'expires_ms':END+mb.STEP}


def connection():
    conn = Mock()
    conn.execute.return_value.fetchone.return_value = {'evidence_id':EID,'close_price':100.0}
    conn.execute.return_value.fetchall.return_value = []
    return conn


class PublicationBoundaryTests(unittest.TestCase):
    def setUp(self):
        flags = patch.dict(os.environ, {'VETO_AI_SENTINEL_ENABLED':'true'}, clear=True)
        flags.start()
        self.addCleanup(flags.stop)

    def test_valid_anchor_without_watches(self):
        conn = connection()
        self.assertEqual(s.publish(conn,brief()),0)
        self.assertEqual(conn.execute.call_count,4)
        self.assertEqual(conn.execute.call_args_list[1].args[1],('BTCUSDT',END,EID,100.0))

    def test_invalid_envelope_rejected_before_any_sql(self):
        for field,value in [('kind','OTHER'),('version','legacy'),('mode','LLM'),('decision','BUY')]:
            with self.subTest(field=field):
                b=brief(); b[field]=value; conn=connection()
                with self.assertRaises(ValueError): s.publish(conn,b)
                conn.execute.assert_not_called()

    def test_invalid_evidence_rejected_before_any_sql(self):
        for field,value in [('quality','STALE'),('instrument','ETHUSDT'),('venue','other'),
                            ('id','fake'),('observation_time_ms',END+1),
                            ('request_time_ms',END-mb.STEP),('ingestion_time_ms',END-1),
                            ('ingestion_time_ms',END+2*mb.STEP),('request_time_ms',True)]:
            with self.subTest(field=field,value=value):
                b=brief(); b['evidence'][field]=value; conn=connection()
                with self.assertRaises(ValueError): s.publish(conn,b)
                conn.execute.assert_not_called()

    def test_invalid_price_rejected_before_any_sql(self):
        for value in [True,0,-1,float('nan'),float('inf'),'100']:
            with self.subTest(value=value):
                b=brief(); b['facts']['close']=value; conn=connection()
                with self.assertRaises(ValueError): s.publish(conn,b)
                conn.execute.assert_not_called()

    def test_evaluation_uses_same_boundary(self):
        b=brief(); b['facts']['close']=106.
        self.assertEqual(s.evaluate(watch(),b)['state'],'CONFIRMED')
        for bad in [True,float('nan'),'106']:
            b=brief(); b['facts']['close']=bad
            with self.assertRaises(ValueError): s.evaluate(watch(),b)
        b=brief(); b['evidence']['id']='fake'
        with self.assertRaises(ValueError): s.evaluate(watch(),b)

    def test_terminal_and_disabled_paths_do_not_mutate(self):
        w=watch();w['state']='CANCELLED'
        self.assertIsNone(s.evaluate(w,{}))
        with patch.dict(os.environ,{'VETO_AI_SENTINEL_ENABLED':'false'}):
            conn=connection()
            self.assertEqual(s.publish(conn,{}),0)
            conn.execute.assert_not_called()

    def test_valid_gap_and_exact_boundary(self):
        b=brief(); b['facts']['close']=105.
        self.assertEqual(s.evaluate(watch(),b)['state'],'WATCHING')
        # A valid gap starts from a watch created at its original earlier anchor.
        w=watch();w['last_observed_ms']-=mb.STEP;w['created_ms']-=mb.STEP
        self.assertEqual(s.evaluate(w,b)['state'],'DATA_GAP')
        # A corrupted anchor predating the creation window must remain rejected.
        malformed=watch();malformed['last_observed_ms']-=mb.STEP
        with self.assertRaisesRegex(ValueError,"invalid active watch chronology"):
            s.evaluate(malformed,b)
        w=watch();w['expires_ms']=END
        self.assertEqual(s.evaluate(w,b)['state'],'EXPIRED')


if __name__=='__main__': unittest.main()
