import unittest
from dataclasses import replace
from decimal import Decimal
from unittest.mock import Mock
from uuid import UUID
from veto_research.openrouter_execution import Dispatch, body_for, digest, execute, receipt_for
from veto_research.unified_intelligence_policy import Mode,DataScope

class Response:
    status_code=200
    def __init__(self,raw):self.raw=raw
    def __enter__(self):return self
    def __exit__(self,*args):pass
    def iter_bytes(self):yield self.raw

RAW=b'{"id":"gen-test","model":"vendor/model","provider":"Vendor","usage":{"prompt_tokens":20,"completion_tokens":10,"cost":0.001},"choices":[{"finish_reason":"stop","message":{"role":"assistant","content":"Hello"}}]}'

class ExecutionTests(unittest.TestCase):
    def setUp(self):
        d=Dispatch(UUID(int=1),UUID(int=2),Mode.PULSE,"vendor/model","vendor",100,
            1,2,2000,2,50000000,2750000,2000,DataScope.PUBLIC,"")
        self.d=replace(d,export_sha256=digest(body_for(d,"hello")))
        self.env={"VETO_OPENROUTER_EXECUTION_ENABLED":"true","OPENROUTER_API_KEY":"fixture"}
        self.client=Mock()
        self.client.stream.return_value=Response(RAW)
        self.claim=Mock(return_value=True)
        self.record=Mock(return_value="settled_new")
        self.uncertain=Mock()
    def run_gateway(self,**kw):
        args=dict(env=self.env,client=self.client,dispatch=self.d,text="hello",now_ms=1000,
            claim=self.claim,record=self.record,uncertain=self.uncertain,expected_provider_name="Vendor")
        args.update(kw)
        return execute(**args)
    def test_disabled_and_missing_key(self):
        self.assertEqual(self.run_gateway(env={}).state,"DISABLED")
        self.assertEqual(self.run_gateway(env={"VETO_OPENROUTER_EXECUTION_ENABLED":"true"}).state,"NOT_CONFIGURED")
        self.claim.assert_not_called()
        self.client.stream.assert_not_called()
    def test_changed_payload_and_expiry(self):
        self.assertEqual(self.run_gateway(text="different").state,"EXPORT_NOT_APPROVED")
        self.assertEqual(self.run_gateway(now_ms=2000).state,"EXPORT_NOT_APPROVED")
        self.client.stream.assert_not_called()
    def test_private_denied(self):
        with self.assertRaises(ValueError):
            self.run_gateway(dispatch=replace(self.d,scope=DataScope.PRIVATE))
        self.client.stream.assert_not_called()
    def test_claim_replay_denied(self):
        self.claim.return_value=False
        self.assertEqual(self.run_gateway().state,"DISPATCH_DENIED")
        self.client.stream.assert_not_called()
    def test_success_actual_cost(self):
        r=self.run_gateway()
        self.assertEqual((r.state,r.answer),("GENERAL_RESPONSE","Hello"))
        self.assertEqual((r.receipt.inference_microusd,r.receipt.allocated_microusd,r.receipt.charged_credits),(1000,1055,2))
        self.record.assert_called_once_with(self.d,r.receipt)
        self.client.stream.assert_called_once()
        self.uncertain.assert_not_called()
    def test_transport_failure_no_retry(self):
        self.client.stream.side_effect=TimeoutError()
        self.assertEqual(self.run_gateway().state,"RECONCILIATION_REQUIRED")
        self.client.stream.assert_called_once()
        self.uncertain.assert_called_once_with(self.d,None)
        self.record.assert_not_called()
    def test_missing_cost_not_free(self):
        self.client.stream.return_value=Response(RAW.replace(b',"cost":0.001',b''))
        self.assertEqual(self.run_gateway().state,"RECONCILIATION_REQUIRED")
        self.uncertain.assert_called_once_with(self.d,"gen-test")
    def test_overcap_not_answered(self):
        self.client.stream.return_value=Response(RAW.replace(b'0.001',b'0.01'))
        r=self.run_gateway()
        self.assertEqual(r.state,"RECONCILIATION_REQUIRED")
        self.assertIsNone(r.answer)
        self.record.assert_called_once()
    def test_truncated_but_billed(self):
        self.client.stream.return_value=Response(RAW.replace(b'"stop"',b'"length"'))
        r=self.run_gateway()
        self.assertEqual(r.state,"INCOMPLETE_RESPONSE")
        self.record.assert_called_once()
    def test_receipt_settlement_failure(self):
        self.record.side_effect=RuntimeError()
        self.assertEqual(self.run_gateway().state,"RECONCILIATION_REQUIRED")
        self.uncertain.assert_called_once_with(self.d,"gen-test")
    def test_no_automatic_fallback_or_identity_export(self):
        body=body_for(self.d,"hello")
        self.assertEqual(body["provider"]["only"],["vendor"])
        self.assertFalse(body["provider"]["allow_fallbacks"])
        self.assertTrue(body["provider"]["zdr"])
        self.assertNotIn("user",body)
        self.assertNotIn("tools",body)
