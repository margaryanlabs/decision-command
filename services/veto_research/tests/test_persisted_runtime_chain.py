"""Actual UHI runtime chain; only session, SQL execution and HTTP are fakes.

Never use real credentials, network connections or a real database here.
"""
from dataclasses import replace
import json
import unittest
from unittest.mock import Mock
from uuid import UUID

from veto_research.commercial_authenticated_runtime import persisted_commercial_run
from veto_research.openrouter_execution import Dispatch, body_for, digest
from veto_research.unified_intelligence_policy import Mode, Depth, Coverage, DataScope


class RuntimeChainTests(unittest.TestCase):
    def setUp(self):
        self.actor = UUID(int=1)
        d = Dispatch(self.actor, UUID(int=2), Mode.PULSE, 'qa/model', 'qa', 128, 1, 2,
                     1000, 1, 1000000, 100000, 5000, DataScope.PUBLIC, 'a'*64)
        self.d = replace(d, export_sha256=digest(body_for(d, 'hello')))
        self.activation = dict(actor=str(self.actor), plan='FREE', source='approved_ai_free',
                               order_id=None, starts_ms=1000, ends_ms=6000, policy_revision=None)
        self.admission = dict(actor=str(self.actor), request_id=str(self.d.request_id),
            body_sha256=self.d.export_sha256, consent_until_ms=4000, endpoint_revision='b'*64,
            model_id='qa/model', provider_slug='qa', provider_name='QA', mode='pulse',
            streaming=False, prompt_price_per_million=1, completion_price_per_million=2,
            max_output=128, cap_microusd=1000, endpoint_until_ms=6000)
        self.calls = []
        self.reservation = 'ready_new'
        self.claim = True
        self.settlement = 'settled_new'
        self.conn = Mock(autocommit=False)
        self.cm = Mock()
        self.cm.__enter__ = Mock(return_value=self.conn)
        self.cm.__exit__ = Mock(return_value=False)
        self.conn.execute.side_effect = self.sql
        self.payload = dict(id='gen-qa', model='qa/model', provider='QA',
            usage=dict(cost=0.0005, prompt_tokens=10, completion_tokens=5),
            choices=[dict(finish_reason='stop',message=dict(role='assistant',content='Hi'))])
        self.client = Mock()
        self.response = Mock(status_code=200)
        self.response.iter_bytes.side_effect = lambda: iter([json.dumps(self.payload).encode()])
        self.http = Mock()
        self.http.__enter__ = Mock(return_value=self.response)
        self.http.__exit__ = Mock(return_value=False)
        self.client.stream.return_value = self.http
        flags = ('VETO_UHI_COMMERCIAL_RUNTIME_ENABLED','VETO_UHI_AUTHENTICATED_RUNTIME_ENABLED',
                 'VETO_UHI_ENTITLEMENT_READER_ENABLED','VETO_UHI_ORCHESTRATOR_ENABLED',
                 'VETO_OPENROUTER_EXECUTION_ENABLED','VETO_UHI_PERSISTED_ADMISSION_ENABLED')
        self.env = dict.fromkeys(flags,'true')
        self.env['OPENROUTER_API_KEY'] = 'synthetic-test-key'

    def sql(self, sql, args):
        name = sql.split('uhi_private.')[1].split('(')[0]
        self.calls.append((name,args))
        values = dict(read_current_ai_activation=self.activation, read_request_admission=self.admission,
                      authorize_dispatch_bound=self.reservation, grant_export_permission=True,
                      claim_dispatch=self.claim, record_dispatch=self.settlement,
                      cancel_ready_dispatch='cancelled_new', mark_uncertain='uncertain')
        if name not in values:
            raise AssertionError('unexpected SQL: '+name)
        return Mock(fetchone=Mock(return_value=(values[name],)))

    def invoke(self, **overrides):
        args = dict(env=self.env, client=self.client, connect=lambda:self.cm, dispatch=self.d,
                    text='hello', depth=Depth.AUTO, coverage=Coverage.GAP, streaming=False,
                    clock_ms=lambda:2000, verify_actor=lambda:self.actor,
                    cancelled=lambda:False, emit=Mock())
        return persisted_commercial_run(**dict(args,**overrides))

    def mutations(self):
        return [(name,args) for name,args in self.calls if not name.startswith('read_')]

    def test_exact_chain_and_cost_settlement(self):
        result = self.invoke()
        self.assertEqual((result.state,result.answer),('GENERAL_RESPONSE','Hi'))
        self.assertEqual((result.receipt.inference_microusd,result.receipt.allocated_microusd,
                          result.receipt.charged_credits),(500,550,1))
        self.assertEqual([name for name,_ in self.mutations()],
                         ['authorize_dispatch_bound','grant_export_permission','claim_dispatch','record_dispatch'])
        self.client.stream.assert_called_once()
        body = json.loads(self.client.stream.call_args.kwargs['content'])
        self.assertEqual(digest(body),self.d.export_sha256)
        self.assertNotIn(str(self.actor),json.dumps(body))
        self.assertEqual(self.mutations()[-1][1][3:6],('gen-qa',1,550))

    def test_native_coverage_never_exports(self):
        self.assertEqual(self.invoke(coverage=Coverage.COMPLETE).state,'EXPORT_NOT_APPROVED')
        self.assertEqual(self.mutations(),[])
        self.client.stream.assert_not_called()

    def test_payload_tampering_never_reserves(self):
        self.assertEqual(self.invoke(text='changed').state,'EXPORT_NOT_APPROVED')
        self.assertEqual(self.mutations(),[])
        self.client.stream.assert_not_called()

    def test_free_limited_mode_denied(self):
        d = replace(self.d,mode=Mode.CORE)
        self.admission['mode']='core'
        self.assertEqual(self.invoke(dispatch=d).state,'EXPORT_NOT_APPROVED')
        self.assertEqual(self.mutations(),[])
        self.client.stream.assert_not_called()

    def test_definite_claim_denial_releases_ready(self):
        self.claim=False
        self.assertEqual(self.invoke().state,'DISPATCH_DENIED')
        self.assertEqual(self.mutations()[-1][0],'cancel_ready_dispatch')
        self.client.stream.assert_not_called()

    def test_replay_no_dispatch(self):
        self.reservation='replay_settled'
        self.assertEqual(self.invoke().state,'DISPATCH_REPLAY_BLOCKED')
        self.assertEqual([name for name,_ in self.mutations()],['authorize_dispatch_bound'])
        self.client.stream.assert_not_called()

    def test_wrong_provider_is_uncertain_not_retry(self):
        self.payload['provider']='Wrong'
        self.assertEqual(self.invoke().state,'RECONCILIATION_REQUIRED')
        self.assertEqual(self.mutations()[-1][0],'mark_uncertain')
        self.client.stream.assert_called_once()

    def test_over_cap_retains_reconciliation(self):
        self.payload['usage']['cost']=0.01
        self.settlement='reconciliation_required'
        self.assertEqual(self.invoke().state,'RECONCILIATION_REQUIRED')
        self.assertEqual(self.mutations()[-1][0],'record_dispatch')
        self.client.stream.assert_called_once()
