"""Exercise actual composition, activation reader and entitlement projection.

Identity, database and model execution are test doubles. No paid transport.
"""
import importlib.util
from dataclasses import dataclass, replace
from pathlib import Path
import sys
from types import ModuleType
import unittest
from unittest.mock import Mock, patch
from uuid import UUID


def load():
    root = Path(__file__).resolve().parent.parent / "veto_research"
    pkg = ModuleType("uhi_commercial_fixture")
    pkg.__path__ = [str(root)]
    mods = {pkg.__name__: pkg}
    def stub(name, **attrs):
        m = ModuleType(pkg.__name__ + "." + name)
        m.__dict__.update(attrs)
        mods[m.__name__] = m
        return m
    def real(name):
        key = pkg.__name__ + "." + name
        spec = importlib.util.spec_from_file_location(key, root / (name + ".py"))
        m = importlib.util.module_from_spec(spec)
        mods[key] = m
        sys.modules[key] = m
        spec.loader.exec_module(m)
        return m
    with patch.dict(sys.modules, mods):
        policy = real("unified_intelligence_policy")
        real("commercial_economy")
        @dataclass(frozen=True)
        class Dispatch:
            actor: UUID
            request_id: UUID
            export_sha256: str
            model_id: str
            provider_slug: str
            mode: policy.Mode
            output_cap: int = 128
            prompt_price_per_million: int = 1
            completion_price_per_million: int = 2
            cap_microusd: int = 1000
        @dataclass(frozen=True)
        class Result:
            state: str
        @dataclass(frozen=True)
        class Entitlement:
            actor: UUID
            plan: str
            source: str
            verified_identity: bool
            active: bool
            valid_until_ms: int
            limited_modes_approved: frozenset
            paid_order_id: str | None = None
            paid_policy_revision: str | None = None
        @dataclass(frozen=True)
        class Consent:
            actor: UUID
            request_id: UUID
            body_sha256: str
            scope: policy.DataScope
            explicit: bool
            valid_until_ms: int = 3000
        @dataclass(frozen=True)
        class Endpoint:
            model_id: str
            provider_slug: str
            provider_name: str
            mode: policy.Mode
            quality_passed: bool
            privacy_passed: bool
            streaming: bool = False
            prompt_price_per_million: int = 1
            completion_price_per_million: int = 2
            max_output: int = 128
            quoted_cap_microusd: int = 1000
            valid_until_ms: int = 4000
        @dataclass(frozen=True)
        class StoragePermission:
            actor: UUID
            request: UUID
        auth = stub("trusted_authorization", Entitlement=Entitlement, Consent=Consent, Endpoint=Endpoint,
                    issue=Mock(return_value="approval"), still_valid=Mock(return_value=True))
        execution = stub("execution_orchestrator", StoragePermission=StoragePermission,
                         run=Mock(return_value=Result("GENERAL_RESPONSE")))
        stub("openrouter_execution", Dispatch=Dispatch, Result=Result)
        sys.modules.update(mods)
        real("ai_entitlement_projection")
        real("runtime_entitlement_reader")
        real("authenticated_hybrid_runtime")
        admission = real("runtime_admission_reader")
        module = real("commercial_authenticated_runtime")
    return module, auth, execution, policy, Dispatch, Consent, Endpoint, admission


class CommercialRuntimeTests(unittest.TestCase):
    def setUp(self):
        self.m, self.auth, self.exec, policy, D, C, E, self.admission = load()
        self.actor = UUID(int=1)
        self.d = D(self.actor, UUID(int=2), "a"*64, "test/model", "test-provider", policy.Mode.PULSE)
        self.owner = Mock(return_value=self.actor)
        self.consent = Mock(return_value=C(self.actor,self.d.request_id,self.d.export_sha256,policy.DataScope.PUBLIC,True))
        self.endpoint = Mock(return_value=E(self.d.model_id,self.d.provider_slug,"Test Provider",self.d.mode,True,True))
        self.conn = Mock(autocommit=False)
        self.cm = Mock()
        self.cm.__enter__ = Mock(return_value=self.conn)
        self.cm.__exit__ = Mock(return_value=False)
        self.connect = Mock(return_value=self.cm)
        self.row = dict(actor=str(self.actor),plan="FREE",source="approved_ai_free",order_id=None,
                        starts_ms=1000,ends_ms=3000,policy_revision=None)
        self.conn.execute.return_value.fetchone.return_value = (self.row,)
        flags = ("VETO_UHI_COMMERCIAL_RUNTIME_ENABLED", "VETO_UHI_AUTHENTICATED_RUNTIME_ENABLED",
                 "VETO_UHI_ENTITLEMENT_READER_ENABLED", "VETO_UHI_ORCHESTRATOR_ENABLED",
                 "VETO_OPENROUTER_EXECUTION_ENABLED")
        self.args = dict(env=dict.fromkeys(flags,"true"),client=Mock(),connect=self.connect,dispatch=self.d,
            text="test",depth=policy.Depth.AUTO,coverage=policy.Coverage.GAP,streaming=False,
            clock_ms=lambda:2000,verify_actor=self.owner,read_consent=self.consent,
            read_endpoint=self.endpoint,cancelled=lambda:False,emit=Mock())
    def call(self, **kw):
        return self.m.commercial_authenticated_run(**dict(self.args,**kw))
    def test_each_gate_off(self):
        for flag in self.args["env"]:
            env=dict(self.args["env"]);env[flag]="false"
            self.assertEqual(self.call(env=env).state,"DISABLED")
        self.owner.assert_not_called();self.connect.assert_not_called()
    def test_exact_database_entitlement_and_independent_consent(self):
        self.assertEqual(self.call().state,"GENERAL_RESPONSE")
        self.conn.execute.assert_called_once_with("select uhi_private.read_current_ai_activation(%s)",(self.actor,))
        self.consent.assert_called_once_with(self.actor,self.d.request_id,self.d.export_sha256)
        self.endpoint.assert_called_once_with(self.d)
        e=self.auth.issue.call_args.kwargs["entitlement"]
        self.assertEqual((e.actor,e.plan,e.valid_until_ms),(self.actor,"FREE",3000))
        self.assertEqual(e.limited_modes_approved,frozenset())
        self.exec.run.assert_called_once()
    def test_foreign_or_unavailable_entitlement(self):
        self.conn.execute.return_value.fetchone.return_value=(dict(self.row,actor=str(UUID(int=7))),)
        self.assertEqual(self.call().state,"EXPORT_NOT_APPROVED")
        self.consent.assert_not_called();self.exec.run.assert_not_called()
    def test_consent_wrong_request_or_digest_or_scope(self):
        original=self.consent.return_value
        for c in (None,replace(original,request_id=UUID(int=7)),replace(original,body_sha256="b"*64),
                  replace(original,explicit=False),replace(original,scope="public")):
            self.consent.return_value=c
            self.assertEqual(self.call().state,"EXPORT_NOT_APPROVED")
        self.endpoint.assert_not_called();self.exec.run.assert_not_called()
    def test_endpoint_wrong_model_or_provider_or_quality(self):
        original=self.endpoint.return_value
        for e in (None,replace(original,model_id="other/model"),replace(original,provider_slug="other"),
                  replace(original,quality_passed=False),replace(original,privacy_passed=False)):
            self.endpoint.return_value=e
            self.assertEqual(self.call().state,"EXPORT_NOT_APPROVED")
        self.exec.run.assert_not_called()
    def test_fresh_reader_and_consent_at_revalidation(self):
        self.call()
        check=self.exec.run.call_args.kwargs["revalidate"]
        self.assertTrue(check("approval"))
        self.assertEqual(self.conn.execute.call_count,2)
        self.assertEqual(self.consent.call_count,2)
        self.consent.return_value=None
        self.assertFalse(check("approval"))
    def test_revoked_entitlement_stops_revalidation(self):
        self.call()
        check=self.exec.run.call_args.kwargs["revalidate"]
        self.conn.execute.return_value.fetchone.return_value=(None,)
        self.assertFalse(check("approval"))
    def test_identity_lost_during_endpoint_read(self):
        def endpoint(_):
            self.owner.return_value=None
            return self.endpoint.return_value
        self.assertEqual(self.call(read_endpoint=endpoint).state,"EXPORT_NOT_APPROVED")
        self.exec.run.assert_not_called()
    def test_paid_term_exact_projection(self):
        order="vc_pro_monthly_12345678-1234-4123-8123-123456789abc"
        self.conn.execute.return_value.fetchone.return_value=(dict(self.row,plan="PRO",
            source="approved_ai_monthly",order_id=order,policy_revision="c"*64),)
        self.assertEqual(self.call().state,"GENERAL_RESPONSE")
        e=self.auth.issue.call_args.kwargs["entitlement"]
        self.assertEqual((e.plan,e.paid_order_id,e.paid_policy_revision),("PRO",order,"c"*64))
    def test_exception_in_independent_loader(self):
        self.consent.side_effect=OSError("unavailable")
        self.assertEqual(self.call().state,"EXPORT_NOT_APPROVED")
        self.exec.run.assert_not_called()
    def test_kill_switch_rechecked_after_initial_approval(self):
        self.assertEqual(self.call().state,"GENERAL_RESPONSE")
        check=self.exec.run.call_args.kwargs["revalidate"]
        self.args["env"]["VETO_UHI_COMMERCIAL_RUNTIME_ENABLED"]="false"
        self.assertFalse(check("approval"))
        self.assertEqual(self.conn.execute.call_count,1)
    def test_streaming_requires_separate_switch(self):
        self.assertEqual(self.call(streaming=True).state,"DISABLED")
        self.connect.assert_not_called()
        self.args["env"]["VETO_OPENROUTER_STREAM_ENABLED"]="true"
        self.assertEqual(self.call(streaming=True).state,"GENERAL_RESPONSE")
        check=self.exec.run.call_args.kwargs["revalidate"]
        self.args["env"]["VETO_OPENROUTER_STREAM_ENABLED"]="false"
        self.assertFalse(check("approval"))

    def persisted_setup(self):
        self.args["env"]["VETO_UHI_PERSISTED_ADMISSION_ENABLED"]="true"
        self.admission_row=dict(actor=str(self.actor),request_id=str(self.d.request_id),
            body_sha256=self.d.export_sha256,consent_until_ms=3000,endpoint_revision="b"*64,
            model_id=self.d.model_id,provider_slug=self.d.provider_slug,provider_name="Test Provider",
            mode="pulse",streaming=False,prompt_price_per_million=1,completion_price_per_million=2,
            max_output=128,cap_microusd=1000,endpoint_until_ms=4000)
        def execute(sql,args):
            value=self.row if "read_current_ai_activation" in sql else self.admission_row
            return Mock(fetchone=Mock(return_value=(value,)))
        self.conn.execute.side_effect=execute

    def persisted_call(self):
        args={k:v for k,v in self.args.items() if k not in ("read_consent","read_endpoint")}
        with patch.dict(sys.modules,{self.admission.__name__:self.admission}):
            return self.m.persisted_commercial_run(**args)

    def test_persisted_joined_snapshot_once_per_check(self):
        self.persisted_setup()
        self.assertEqual(self.persisted_call().state,"GENERAL_RESPONSE")
        self.assertEqual(self.conn.execute.call_count,2)
        self.consent.assert_not_called();self.endpoint.assert_not_called()
        c=self.auth.issue.call_args.kwargs["consent"]
        e=self.auth.issue.call_args.kwargs["endpoint"]
        self.assertEqual(c.body_sha256,self.d.export_sha256)
        self.assertEqual(e.quoted_cap_microusd,self.d.cap_microusd)
        check=self.exec.run.call_args.kwargs["revalidate"]
        self.assertTrue(check("approval"))
        self.assertEqual(self.conn.execute.call_count,4)

    def test_persisted_revocation_denies_fresh_check(self):
        self.persisted_setup()
        self.assertEqual(self.persisted_call().state,"GENERAL_RESPONSE")
        check=self.exec.run.call_args.kwargs["revalidate"]
        self.admission_row=None
        self.assertFalse(check("approval"))

    def test_persisted_wrong_price_denies_initial_approval(self):
        self.persisted_setup()
        self.admission_row["cap_microusd"]=999
        self.assertEqual(self.persisted_call().state,"EXPORT_NOT_APPROVED")
        self.exec.run.assert_not_called()

    def test_persisted_switch_revoked_during_read(self):
        self.persisted_setup()
        original=self.conn.execute.side_effect
        def execute(sql,args):
            result=original(sql,args)
            if "read_request_admission" in sql:
                self.args["env"]["VETO_UHI_PERSISTED_ADMISSION_ENABLED"]="false"
            return result
        self.conn.execute.side_effect=execute
        self.assertEqual(self.persisted_call().state,"EXPORT_NOT_APPROVED")
        self.exec.run.assert_not_called()
