import unittest
from decimal import Decimal
from veto_research.commercial_economy import (
    load_economy,funding_fee,allocated_external_cost,credits_for_cost,contribution)
from veto_research.openrouter_catalog import parse_catalog,estimate_text_microusd,candidates,fetch_catalog

def row(mid="vendor/model"):
    return {"id":mid,"architecture":{"input_modalities":["text"],"output_modalities":["text"]},
        "context_length":10000,"top_provider":{"max_completion_tokens":1000},
        "pricing":{"prompt":"0.000001","completion":"0.000005","request":"0"},
        "supported_parameters":["tools","structured_outputs"]}

class EconomyTests(unittest.TestCase):
    def test_ceo_defaults(self):
        e=load_economy({})
        self.assertEqual([p.monthly_credits for p in e.plans.values()],[50,3000,9000,35000])
        self.assertEqual(e.welcome_credits,100)
        self.assertEqual(sum(e.initial_allocations_microusd),50_000_000)
    def test_override(self):
        e=load_economy({"VETO_UHI_ECONOMY_JSON":'{"welcome_days":8}'})
        self.assertEqual(e.welcome_days,8)
    def test_fail_closed(self):
        for raw in ('{"welcome_days":true}','{"unknown":1}','{"alerts_microusd":[1,2,3]}'):
            with self.assertRaises(ValueError):load_economy({"VETO_UHI_ECONOMY_JSON":raw})
    def test_funding_fee_and_allocation(self):
        self.assertEqual(funding_fee(50_000_000,load_economy({})),2_750_000)
        self.assertEqual(allocated_external_cost(1000,funded_microusd=50_000_000,fee_microusd=2_750_000),1055)
        self.assertEqual(credits_for_cost(1055),2)
    def test_pro_contribution(self):
        r=contribution(49_000_000,9_000_000,2_015_000,2_000_000)
        self.assertEqual(r["contribution_microusd"],35_985_000)
        self.assertEqual(round(r["contribution_margin"]*100,1),Decimal("73.4"))

class CatalogTests(unittest.TestCase):
    def test_exact_pricing(self):
        m=parse_catalog({"data":[row()]})["vendor/model"]
        self.assertEqual(estimate_text_microusd(m,1000,500),3500)
    def test_reject_invalid_price(self):
        for invalid in ("NaN","-1","Infinity",1):
            r=row();r["pricing"]["prompt"]=invalid
            self.assertEqual(parse_catalog({"data":[r]}),{})
    def test_duplicate_rejected(self):
        self.assertEqual(parse_catalog({"data":[row(),row()]}),{})
    def test_approved_candidates_only(self):
        c=parse_catalog({"data":[row(),row("vendor/other")]})
        self.assertEqual(candidates(c,["vendor/model"],input_tokens=1000,output_cap=500,
            require_tools=True,require_structured=True,max_microusd=3500),[(3500,"vendor/model")])
        self.assertEqual(candidates(c,["vendor/model"],input_tokens=1000,output_cap=500,
            max_microusd=3499),[])
    def test_unknown_output_cap(self):
        r=row();r["top_provider"]={}
        m=parse_catalog({"data":[r]})["vendor/model"]
        with self.assertRaises(ValueError):estimate_text_microusd(m,1,1)
    def test_catalog_disabled(self):
        with self.assertRaisesRegex(ValueError,"CATALOG_DISABLED"):fetch_catalog({},None)

if __name__=="__main__":unittest.main()
