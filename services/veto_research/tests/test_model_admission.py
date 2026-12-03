import unittest
from veto_research.model_admission import Admission,select_models
from veto_research.unified_intelligence_policy import Mode
from veto_research.openrouter_catalog import parse_catalog

class AdmissionTests(unittest.TestCase):
    def setUp(self):
        self.mid="vendor/model"
        self.catalog=parse_catalog({"data":[{"id":self.mid,"architecture":{"input_modalities":["text"],"output_modalities":["text"]},"context_length":1000,"top_provider":{"max_completion_tokens":500},"pricing":{"prompt":"0.000001","completion":"0.000002"},"supported_parameters":["tools","structured_outputs"]}]})
        self.approved=Admission(self.mid,Mode.CORE,2000,True,True,True,True)
    def select(self,rows,mode=Mode.CORE):
        return select_models(self.catalog,rows,mode=mode,now_ms=1000,input_tokens=100,output_cap=100,max_microusd=300,require_tools=True,require_structured=True)
    def test_eligible(self):
        self.assertEqual(self.select([self.approved]),[(300,self.mid)])
    def test_no_cross_mode_downgrade(self):
        self.assertEqual(self.select([self.approved],Mode.APEX),[])
    def test_stale_and_duplicates(self):
        from dataclasses import replace
        self.assertEqual(self.select([replace(self.approved,verified_until_ms=1000)]),[])
        self.assertEqual(self.select([self.approved,self.approved]),[])
    def test_quality_and_endpoint_gates(self):
        from dataclasses import replace
        for k in ("streaming","tools","structured","quality_passed"):
            self.assertEqual(self.select([replace(self.approved,**{k:False})]),[])
    def test_no_approval(self):
        self.assertEqual(self.select([]),[])
