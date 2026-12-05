"""Isolated persisted admission reader tests; DB/session and projection types mocked."""
import importlib.util
from pathlib import Path
import sys
from types import ModuleType
import unittest
from unittest.mock import Mock, patch
from uuid import UUID
from dataclasses import dataclass
from veto_research.unified_intelligence_policy import Mode, DataScope

@dataclass
class Dispatch:
    actor: UUID = UUID(int=1)
    request_id: UUID = UUID(int=2)
    export_sha256: str = "a"*64
    model_id: str = "test/model"
    provider_slug: str = "test"
    mode: Mode = Mode.PULSE
    output_cap: int = 128
    prompt_price_per_million: int = 1
    completion_price_per_million: int = 2
    cap_microusd: int = 1000

def load():
    pkg=ModuleType("uhi_admission_fixture");pkg.__path__=[]
    auth=ModuleType(pkg.__name__+".trusted_authorization")
    auth.Consent=Mock(side_effect=lambda *args:args)
    auth.Endpoint=Mock(side_effect=lambda *args:args)
    execution=ModuleType(pkg.__name__+".openrouter_execution");execution.Dispatch=Dispatch
    policy=ModuleType(pkg.__name__+".unified_intelligence_policy");policy.Mode=Mode;policy.DataScope=DataScope
    name=pkg.__name__+".runtime_admission_reader"
    spec=importlib.util.spec_from_file_location(name,Path(__file__).resolve().parent.parent/"veto_research"/"runtime_admission_reader.py")
    m=importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules,{x.__name__:x for x in (pkg,auth,execution,policy,m)}):
        spec.loader.exec_module(m)
    return m

class AdmissionTests(unittest.TestCase):
    def setUp(self):
        self.m=load();self.d=Dispatch()
        self.conn=Mock(autocommit=False);self.cm=Mock()
        self.cm.__enter__=Mock(return_value=self.conn);self.cm.__exit__=Mock(return_value=False)
        self.connect=Mock(return_value=self.cm);self.owner=Mock(return_value=self.d.actor)
        self.p=dict(actor=str(self.d.actor),request_id=str(self.d.request_id),body_sha256=self.d.export_sha256,
            consent_until_ms=3000,endpoint_revision="b"*64,model_id=self.d.model_id,provider_slug=self.d.provider_slug,
            provider_name="Test Provider",mode="pulse",streaming=False,prompt_price_per_million=1,
            completion_price_per_million=2,max_output=128,cap_microusd=1000,endpoint_until_ms=4000)
        self.args=dict(env={"VETO_UHI_PERSISTED_ADMISSION_ENABLED":"true"},connect=self.connect,
                       verify_actor=self.owner,clock_ms=lambda:2000,dispatch=self.d)
    def call(self, **kw):
        return self.m.read_admission(**dict(self.args,**kw))
    def result(self, **kw):
        self.conn.execute.return_value.fetchone.return_value=(dict(self.p,**kw),)
    def test_disabled_or_wrong_owner(self):
        self.assertIsNone(self.call(env={}))
        self.owner.return_value=UUID(int=7)
        self.assertIsNone(self.call());self.connect.assert_not_called()
    def test_exact_projection(self):
        self.result()
        c,e=self.call()
        self.assertEqual(c,(self.d.actor,self.d.request_id,self.d.export_sha256,DataScope.PUBLIC,True,3000))
        self.assertEqual(e,("test/model","test","Test Provider",Mode.PULSE,True,True,False,1,2,128,1000,4000))
        self.conn.execute.assert_called_once_with("select uhi_private.read_request_admission(%s,%s,%s)",
                                                 (self.d.actor,self.d.request_id,self.d.export_sha256))
    def test_mismatched_binding(self):
        for kw in (dict(actor=str(UUID(int=7))),dict(request_id=str(UUID(int=7))),dict(body_sha256="c"*64),
                   dict(endpoint_revision="bad"),dict(model_id="other/model"),dict(provider_slug="other"),dict(mode="core")):
            self.result(**kw);self.assertIsNone(self.call())
    def test_wrong_prices_and_capacity(self):
        for kw in (dict(prompt_price_per_million=True),dict(completion_price_per_million=3),
                   dict(max_output=127),dict(cap_microusd=999),dict(streaming=1),dict(provider_name=" ")):
            self.result(**kw);self.assertIsNone(self.call())
    def test_expired_and_invalid_time(self):
        for kw in (dict(consent_until_ms=2000),dict(endpoint_until_ms=2999),dict(consent_until_ms=3000.0),
                   dict(consent_until_ms=303000,endpoint_until_ms=400000)):
            self.result(**kw);self.assertIsNone(self.call())
    def test_revocation_and_shape(self):
        for row in ((None,),None,(dict(self.p,extra=1),),(self.p,True)):
            self.conn.execute.return_value.fetchone.return_value=row;self.assertIsNone(self.call())
    def test_identity_revoked_after_read(self):
        self.result();self.owner.side_effect=[self.d.actor,None]
        self.assertIsNone(self.call())
    def test_ambiguous_commit_and_autocommit(self):
        self.result();self.cm.__exit__.side_effect=OSError("lost")
        self.assertIsNone(self.call());self.connect.assert_called_once()
        self.conn.reset_mock();self.conn.autocommit=True
        self.assertIsNone(self.call());self.conn.execute.assert_not_called()
