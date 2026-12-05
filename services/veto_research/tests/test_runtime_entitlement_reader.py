"""Isolated reader regressions; database and identity seams are mocked."""
import importlib.util
from dataclasses import dataclass
from pathlib import Path
import sys
from types import ModuleType
import unittest
from unittest.mock import Mock, patch
from uuid import UUID


@dataclass(frozen=True)
class Activation:
    actor: UUID
    plan: str
    source: str
    source_order: str | None
    starts_ms: int
    ends_ms: int
    active: bool
    limited_modes: frozenset
    policy_revision: str | None = None


@dataclass(frozen=True)
class PaymentProof:
    actor: UUID
    plan: str
    order_id: str
    starts_ms: int
    ends_ms: int


def load():
    pkg = ModuleType("uhi_reader_fixture")
    pkg.__path__ = []
    projection = ModuleType(pkg.__name__ + ".ai_entitlement_projection")
    projection.Activation = Activation
    projection.PaymentProof = PaymentProof
    projection.current_entitlement = Mock(return_value="entitlement")
    name = pkg.__name__ + ".runtime_entitlement_reader"
    spec = importlib.util.spec_from_file_location(name, Path(__file__).resolve().parent.parent /
                                                  "veto_research" / "runtime_entitlement_reader.py")
    module = importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules, {pkg.__name__: pkg, projection.__name__: projection, name: module}):
        spec.loader.exec_module(module)
    return module


class ReaderTests(unittest.TestCase):
    def setUp(self):
        self.m = load()
        self.actor = UUID(int=1)
        self.owner = Mock(return_value=self.actor)
        self.conn = Mock(autocommit=False)
        self.cm = Mock()
        self.cm.__enter__ = Mock(return_value=self.conn)
        self.cm.__exit__ = Mock(return_value=False)
        self.connect = Mock(return_value=self.cm)
        self.row = dict(actor=str(self.actor), plan="FREE", source="approved_ai_free",
                        order_id=None, starts_ms=1000, ends_ms=3000, policy_revision=None)
        self.args = dict(env={"VETO_UHI_ENTITLEMENT_READER_ENABLED":"true"}, connect=self.connect,
                         actor=self.actor, verify_actor=self.owner, clock_ms=lambda:2000)
    def call(self, **kw):
        return self.m.read_current_entitlement(**dict(self.args, **kw))
    def result(self, **kw):
        self.conn.execute.return_value.fetchone.return_value = (dict(self.row, **kw),)
    def test_disabled_and_foreign_owner(self):
        self.assertIsNone(self.call(env={}))
        self.owner.assert_not_called()
        self.owner.return_value = UUID(int=2)
        self.assertIsNone(self.call())
        self.connect.assert_not_called()
    def test_free_projection_exact(self):
        self.result()
        self.assertEqual(self.call(), "entitlement")
        self.conn.execute.assert_called_once_with("select uhi_private.read_current_ai_activation(%s)", (self.actor,))
        self.cm.__exit__.assert_called_once_with(None,None,None)
        self.m.current_entitlement.assert_called_once_with(actor=self.actor, verified_identity=True,
            activation=Activation(self.actor,"FREE","approved_ai_free",None,1000,3000,True,frozenset(),None),
            payment=None,now_ms=2000)
    def test_paid_projection_exact(self):
        order = "vc_pro_monthly_12345678-1234-4123-8123-123456789abc"
        self.result(plan="PRO",source="approved_ai_monthly",order_id=order,policy_revision="a"*64)
        self.assertEqual(self.call(), "entitlement")
        self.m.current_entitlement.assert_called_once_with(actor=self.actor,verified_identity=True,
            activation=Activation(self.actor,"PRO","approved_ai_monthly",order,1000,3000,True,frozenset(),"a"*64),
            payment=PaymentProof(self.actor,"PRO",order,1000,3000),now_ms=2000)
    def test_revoked_identity_after_commit(self):
        self.result()
        self.owner.side_effect = [self.actor, None]
        self.assertIsNone(self.call())
        self.m.current_entitlement.assert_not_called()
    def test_invalid_db_shapes(self):
        for row in (None, (None,), (True,), (self.row, 1), (dict(self.row, extra=True),), ({"actor":str(self.actor)},)):
            self.conn.execute.return_value.fetchone.return_value = row
            self.assertIsNone(self.call())
        self.m.current_entitlement.assert_not_called()
    def test_invalid_windows_and_owner(self):
        for kw in (dict(actor=str(UUID(int=2))),dict(starts_ms=2001),dict(ends_ms=2000),dict(starts_ms=True),
                   dict(ends_ms=3000.0),dict(ends_ms=253402300799001)):
            self.result(**kw)
            self.assertIsNone(self.call())
        self.m.current_entitlement.assert_not_called()
    def test_malformed_entitlement_denies(self):
        for kw in (dict(source="browser"),dict(order_id="unexpected"),dict(policy_revision="a"*64),
                   dict(plan="RESEARCH"),dict(plan=["FREE"]),dict(plan="PRO",source="approved_ai_monthly"),
                   dict(plan="PLUS",source="approved_ai_monthly",
                        order_id="vc_pro_monthly_12345678-1234-4123-8123-123456789abc",policy_revision="a"*64)):
            self.result(**kw)
            self.assertIsNone(self.call())
        self.m.current_entitlement.assert_not_called()
    def test_ambiguous_commit_no_projection(self):
        self.result()
        self.cm.__exit__.side_effect = OSError("commit acknowledgement lost")
        self.assertIsNone(self.call())
        self.connect.assert_called_once()
        self.m.current_entitlement.assert_not_called()
    def test_autocommit_denied(self):
        self.conn.autocommit = True
        self.assertIsNone(self.call())
        self.conn.execute.assert_not_called()
    def test_fresh_projection_every_call(self):
        self.result()
        self.assertEqual(self.call(), "entitlement")
        self.conn.execute.return_value.fetchone.return_value = (None,)
        self.assertIsNone(self.call())
        self.assertEqual(self.conn.execute.call_count, 2)
