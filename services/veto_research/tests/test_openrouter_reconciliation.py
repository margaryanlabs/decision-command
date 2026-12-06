import unittest
from dataclasses import replace
from decimal import Decimal
from unittest.mock import Mock, MagicMock
from uuid import UUID
from veto_research.openrouter_execution import Dispatch
from veto_research.unified_intelligence_policy import Mode,DataScope
from veto_research.openrouter_reconciliation import authorization_digest,generation_receipt,lookup_generation

class ReconciliationTests(unittest.TestCase):
    def setUp(self):
        self.d=Dispatch(UUID(int=1),UUID(int=2),Mode.PULSE,"vendor/model","vendor",100,
            1,2,2000,2,50000000,2750000,2000,DataScope.PUBLIC,"a"*64)
        self.row={"id":"gen-abc","model":"vendor/model","provider_name":"Vendor","is_byok":False,
            "total_cost":Decimal("0.001"),"tokens_prompt":20,"tokens_completion":10}
    def test_fingerprint_binds_cost_actor_scope(self):
        for change in (dict(actor=UUID(int=3)),dict(cap_microusd=3000),dict(scope=DataScope.PRIVATE),
            dict(expires_ms=2001),dict(model_id="vendor/other"),dict(export_sha256="b"*64)):
            self.assertNotEqual(authorization_digest(self.d),authorization_digest(replace(self.d,**change)))
    def test_generation_receipt(self):
        r=generation_receipt({"data":self.row},self.d,"gen-abc","Vendor")
        self.assertEqual((r.inference_microusd,r.allocated_microusd,r.charged_credits),(1000,1055,2))
    def test_wrong_identity(self):
        for change in (dict(id="gen-other"),dict(model="vendor/other"),dict(provider_name="Other"),dict(is_byok=True)):
            with self.assertRaises(ValueError):
                generation_receipt({"data":dict(self.row,**change)},self.d,"gen-abc","Vendor")
    def test_missing_cost(self):
        del self.row["total_cost"]
        with self.assertRaises(KeyError):
            generation_receipt({"data":self.row},self.d,"gen-abc","Vendor")
    def test_unbound_never_network(self):
        client=Mock()
        self.assertIsNone(lookup_generation(env={"VETO_OPENROUTER_RECONCILIATION_ENABLED":"true",
            "OPENROUTER_API_KEY":"fixture"},client=client,dispatch=self.d,gid="gen-abc",
            expected_provider_name="Vendor",verify_binding=lambda *args:False))
        client.stream.assert_not_called()
    def test_not_found_retains_uncertainty(self):
        client=MagicMock()
        client.stream.return_value.__enter__.return_value.status_code=404
        self.assertIsNone(lookup_generation(env={"VETO_OPENROUTER_RECONCILIATION_ENABLED":"true",
            "OPENROUTER_API_KEY":"fixture"},client=client,dispatch=self.d,gid="gen-abc",
            expected_provider_name="Vendor",verify_binding=lambda *args:True))
        client.stream.assert_called_once()
