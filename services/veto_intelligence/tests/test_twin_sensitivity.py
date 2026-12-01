import copy
import unittest
from dataclasses import replace
from veto_intelligence.financial_digital_twin import Position
from veto_intelligence.fund_stress import StressScenario
from veto_intelligence.twin_sensitivity import analyze

A=Position('BTC',5000,{'CRYPTO':1,'RATE':.5},0,1)
B=Position('ETH',-2500,{'CRYPTO':1,'RATE':0},0,1)
S=StressScenario('COMBINED',{'CRYPTO':-.2,'RATE':.1},.01,.05)


class SensitivityTests(unittest.TestCase):
    def run_case(self,a=(A,B),b=(A,),s=(S,),hypothetical=True):
        return analyze(10000,a,b,s,hypothetical=hypothetical)

    def test_signed_vs_absolute(self):
        r=self.run_case();self.assertEqual(r['state'],'HYPOTHETICAL_SENSITIVITY')
        p=r['scenarios'][0]['baseline'];f=p['factors'][0]
        self.assertEqual(f['isolated_incremental_pnl_usd'],-500)
        self.assertEqual(f['absolute_position_impacts_usd'],1500)
        self.assertTrue(f['shared_factor']);self.assertEqual(f['affected_position_count'],2)

    def test_combined_and_reference(self):
        p=self.run_case()['scenarios'][0]['baseline']
        self.assertEqual(p['zero_factor_reference_pnl_usd'],-75)
        self.assertEqual(p['factors'][1]['isolated_incremental_pnl_usd'],250)
        self.assertEqual(p['combined_pnl_usd'],-325)
        self.assertEqual(p['rounding_residual_usd'],0)

    def test_alternative(self):
        p=self.run_case()['scenarios'][0]['alternative']
        self.assertEqual(p['combined_pnl_usd'],-800)
        self.assertFalse(p['factors'][0]['shared_factor'])

    def test_zero_shock_and_empty(self):
        s=replace(S,factor_shocks={'CRYPTO':0,'RATE':0})
        r=self.run_case(b=(),s=(s,))['scenarios'][0]
        self.assertEqual(r['baseline']['combined_pnl_usd'],-75)
        for p in r['baseline']['factors']:
            self.assertEqual(p['affected_position_count'],0);self.assertEqual(p['isolated_incremental_pnl_usd'],0)
        self.assertEqual(r['alternative']['combined_pnl_usd'],0)

    def test_margin_not_pnl(self):
        r=self.run_case(s=(replace(S,margin_shock=0),))['scenarios']
        self.assertEqual(r,self.run_case()['scenarios'])

    def test_rounding(self):
        a=replace(A,signed_notional_usd=123.45,loadings={'CRYPTO':.333,'RATE':.777})
        r=self.run_case(a=(a,))['scenarios'][0]['baseline']
        self.assertLessEqual(abs(r['rounding_residual_usd']),.03)

    def test_invalid_contract(self):
        for a in ((A,A),(replace(A,loadings={'CRYPTO':1}),),(replace(A,signed_notional_usd=float('nan')),)):
            self.assertEqual(self.run_case(a=a)['state'],'UNAVAILABLE')
        self.assertEqual(self.run_case(hypothetical=False)['state'],'UNAVAILABLE')

    def test_determinism_no_mutation(self):
        a,s=copy.deepcopy((A,B)),copy.deepcopy(S)
        r=self.run_case(a=a,s=(s,));self.assertEqual(r,self.run_case(a=tuple(reversed(a)),s=(s,)))
        self.assertEqual(a,(A,B));self.assertEqual(s,S)

    def test_no_authority(self):
        r=self.run_case();self.assertFalse(r['grants_execution_authority']);self.assertEqual(r['decision'],'WAIT')
        self.assertIsNone(r['probability']);self.assertEqual(r['causal_claim'],'NOT_ESTABLISHED')

if __name__=='__main__':unittest.main()
