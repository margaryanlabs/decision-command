import unittest
from dataclasses import replace
from unittest.mock import Mock
from uuid import UUID
from veto_research.unified_intelligence_policy import Mode,DataScope
from veto_research.openrouter_execution import Dispatch,digest
from veto_research.openrouter_streaming import execute_stream,stream_body_for,sse_events
from veto_research.provider_failover import PreviousAttempt,failover_allowed

def event(s):
    return ("data: "+s+"\r\n\r\n").encode()

START=event('{"id":"gen-one","model":"vendor/model","provider":"Vendor","choices":[{"index":0,"delta":{"content":"Привет","reasoning":"hidden"},"finish_reason":null}]}')
END=event('{"id":"gen-one","model":"vendor/model","provider":"Vendor","choices":[{"index":0,"delta":{},"finish_reason":"stop"}],"usage":{"cost":0.001,"prompt_tokens":20,"completion_tokens":10}}')+event("[DONE]")
class Response:
    status_code=200
    def __init__(self,raw):self.raw=raw
    def __enter__(self):return self
    def __exit__(self,*args):pass
    def iter_bytes(self):
        for i in range(0,len(self.raw),3):yield self.raw[i:i+3]

class StreamTests(unittest.TestCase):
    def setUp(self):
        d=Dispatch(UUID(int=1),UUID(int=2),Mode.PULSE,"vendor/model","vendor",100,1,2,2000,2,50000000,2750000,2000,DataScope.PUBLIC,"")
        self.d=replace(d,export_sha256=digest(stream_body_for(d,"hello")))
        self.client=Mock()
        self.client.stream.return_value=Response(START+END)
        self.claim=Mock(return_value=True)
        self.bind=Mock(return_value=True)
        self.record=Mock(return_value="settled_new")
        self.uncertain=Mock()
        self.emit=Mock()
        self.env={"VETO_OPENROUTER_EXECUTION_ENABLED":"true","VETO_OPENROUTER_STREAM_ENABLED":"true","OPENROUTER_API_KEY":"fixture"}
    def execute(self,**kw):
        args=dict(env=self.env,client=self.client,dispatch=self.d,text="hello",now_ms=1000,
            claim=self.claim,bind_generation=self.bind,record=self.record,uncertain=self.uncertain,
            emit=self.emit,cancelled=lambda:False,expected_provider_name="Vendor")
        args.update(kw)
        return execute_stream(**args)
    def test_split_utf8_and_crlf(self):
        r=self.execute()
        self.assertEqual((r.state,r.answer),("GENERAL_RESPONSE","Привет"))
        self.emit.assert_any_call({"type":"delta","text":"Привет","provisional":True})
        self.assertNotIn("hidden",str(self.emit.call_args_list))
        self.bind.assert_called_once_with(self.d,"gen-one")
        self.record.assert_called_once()
    def test_truncated_stream_keeps_hold(self):
        self.client.stream.return_value=Response(START)
        self.assertEqual(self.execute().state,"RECONCILIATION_REQUIRED")
        self.uncertain.assert_called_once_with(self.d,"gen-one")
        self.record.assert_not_called()
    def test_disabled_and_replay(self):
        self.assertEqual(self.execute(env={}).state,"DISABLED")
        self.claim.return_value=False
        self.assertEqual(self.execute().state,"DISPATCH_DENIED")
        self.client.stream.assert_not_called()
    def test_cancel_before_claim(self):
        self.assertEqual(self.execute(cancelled=lambda:True).state,"CANCELLED_BEFORE_CLAIM")
        self.claim.assert_not_called()
    def test_failed_binding(self):
        self.bind.return_value=False
        self.assertEqual(self.execute().state,"RECONCILIATION_REQUIRED")
        self.record.assert_not_called()
    def test_provider_mismatch(self):
        self.assertEqual(self.execute(expected_provider_name="Other").state,"RECONCILIATION_REQUIRED")
        self.record.assert_not_called()
    def test_missing_usage(self):
        self.client.stream.return_value=Response(START+event("[DONE]"))
        self.assertEqual(self.execute().state,"RECONCILIATION_REQUIRED")
        self.record.assert_not_called()
    def test_settlement_failure(self):
        self.record.side_effect=RuntimeError()
        self.assertEqual(self.execute().state,"RECONCILIATION_REQUIRED")
        self.uncertain.assert_called_once_with(self.d,"gen-one")
    def test_sse_comments(self):
        self.assertEqual(list(sse_events([b": keepalive\n\ndata: one\ndata: two\n\n"])),["one\ntwo"])
    def test_failover_requires_confirmed_prior_and_budget(self):
        p=PreviousAttempt(self.d,"settled_incomplete",1000,False,True)
        n=replace(self.d,request_id=UUID(int=3),provider_slug="other")
        kw=dict(original_total_cap=3000,explicit_approval=True,mode_quality_passed=True)
        self.assertTrue(failover_allowed(p,n,**kw))
        self.assertFalse(failover_allowed(replace(p,state="uncertain"),n,**kw))
        self.assertFalse(failover_allowed(p,replace(n,mode=Mode.CORE),**kw))
        self.assertFalse(failover_allowed(p,n,**dict(kw,original_total_cap=2999)))
        self.assertFalse(failover_allowed(p,n,**dict(kw,explicit_approval=False)))
