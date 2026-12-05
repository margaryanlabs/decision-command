"""Isolated transport identity regression, with mocked accounting and HTTP seams."""
from dataclasses import dataclass
import importlib.util
import json
from pathlib import Path
import re
import sys
from types import ModuleType, SimpleNamespace
import unittest
from unittest.mock import Mock, patch


@dataclass
class Result:
    state: str
    answer: str | None = None
    receipt: object = None
    generation_id: str | None = None


def load_transport():
    # The exact production source is executed, with transport/accounting imports
    # replaced only inside this isolated module load. Other suites are unaffected.
    root = Path(__file__).resolve().parent
    path = root.parent / 'veto_research' / 'openrouter_streaming.py'
    if not path.exists():
        path = root / 'veto_research' / 'openrouter_streaming.py'
    pkg = ModuleType('uhi_stream_fixture')
    pkg.__path__ = []
    catalog = ModuleType('uhi_stream_fixture.openrouter_catalog')
    catalog.BASE_URL = 'https://fixture.invalid'
    execution = ModuleType('uhi_stream_fixture.openrouter_execution')
    execution.body_for = lambda d, text: {'text': text}
    execution.canonical = lambda obj: json.dumps(obj).encode()
    execution.digest = lambda obj: 'approved'
    execution.generation_id = lambda p: p.get('id') if re.fullmatch(r'gen-[a-z]+', str(p.get('id'))) else None
    execution.receipt_for = Mock(return_value=SimpleNamespace(allocated_microusd=1, charged_credits=1))
    execution.Result = Result
    execution.MAX_BODY = 2**21
    name = 'uhi_stream_fixture.openrouter_streaming'
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules, {'uhi_stream_fixture': pkg,
            catalog.__name__: catalog, execution.__name__: execution, name: module}):
        spec.loader.exec_module(module)
    return module, execution


def event(payload):
    return ('data: '+(payload if isinstance(payload, str) else json.dumps(payload))+'\n\n').encode()


class Response:
    status_code = 200
    def __init__(self, raw): self.raw = raw
    def __enter__(self): return self
    def __exit__(self, *args): pass
    def iter_bytes(self): yield self.raw


class StreamIdentityTests(unittest.TestCase):
    def setUp(self):
        self.transport, self.accounting = load_transport()
        self.client = Mock()
        self.claim = Mock(return_value=True)
        self.bind = Mock(return_value=True)
        self.record = Mock(return_value='settled_new')
        self.uncertain = Mock()
        self.emit = Mock()
        self.d = SimpleNamespace(model_id='vendor/model', export_sha256='approved',
                                 expires_ms=2000, cap_microusd=2, reserved_credits=2)
        self.start = {'id':'gen-test','model':'vendor/model','provider':'Vendor',
                      'choices':[{'index':0,'delta':{'content':'hello'},'finish_reason':None}]}
        self.end = {'id':'gen-test','model':'vendor/model','provider':'Vendor',
                    'choices':[{'index':0,'delta':{},'finish_reason':'stop'}], 'usage':{}}

    def run_stream(self, *chunks):
        self.client.stream.return_value = Response(b''.join(event(c) for c in chunks))
        return self.transport.execute_stream(env={'VETO_OPENROUTER_EXECUTION_ENABLED':'true',
            'VETO_OPENROUTER_STREAM_ENABLED':'true','OPENROUTER_API_KEY':'fixture'},
            client=self.client,dispatch=self.d,text='hello',now_ms=1000,claim=self.claim,
            bind_generation=self.bind,record=self.record,uncertain=self.uncertain,
            emit=self.emit,cancelled=lambda:False,expected_provider_name='Vendor')

    def assert_no_text_or_charge(self):
        self.assertFalse(any(c.args[0].get('type')=='delta' for c in self.emit.call_args_list))
        self.accounting.receipt_for.assert_not_called()
        self.record.assert_not_called()

    def test_no_model_before_text(self):
        del self.start['model']
        self.assertEqual(self.run_stream(self.start,self.end,'[DONE]').state,'RECONCILIATION_REQUIRED')
        self.assert_no_text_or_charge()

    def test_no_provider_before_text(self):
        del self.start['provider']
        self.assertEqual(self.run_stream(self.start,self.end,'[DONE]').state,'RECONCILIATION_REQUIRED')
        self.assert_no_text_or_charge()

    def test_failed_binding_preserves_generation_for_reconciliation(self):
        self.bind.return_value = False
        result = self.run_stream(self.start,self.end,'[DONE]')
        self.assertEqual((result.state,result.generation_id),('RECONCILIATION_REQUIRED','gen-test'))
        self.uncertain.assert_called_once_with(self.d,'gen-test')
        self.assert_no_text_or_charge()

    def test_metadata_first_then_text_is_permitted(self):
        meta={k:v for k,v in self.start.items() if k!='choices'}
        text={'choices':self.start['choices']}
        result=self.run_stream(meta,text,self.end,'[DONE]')
        self.assertEqual((result.state,result.answer),('GENERAL_RESPONSE','hello'))
        self.record.assert_called_once()

    def test_missing_model_in_entire_stream_cannot_settle(self):
        self.start['choices']=[]
        del self.start['model']; del self.end['model']
        self.assertEqual(self.run_stream(self.start,self.end,'[DONE]').state,'RECONCILIATION_REQUIRED')
        self.assert_no_text_or_charge()
