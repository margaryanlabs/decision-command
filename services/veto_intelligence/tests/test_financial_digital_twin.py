import unittest
from dataclasses import replace
from veto_intelligence.financial_digital_twin import Position, compare
from veto_intelligence.fund_stress import StressScenario

A=Position('BTC',5000,{'CRYPTO':1},0,1)
B=Position('BTC',2500,{'CRYPTO':1},0,1)
S=StressScenario('DOWN',{'CRYPTO':-.2},.01,.05)


class TwinTests(unittest.TestCase):
    def run_case(self, a=(A,), b=(B,), s=(S,), equity=10000, hypothetical=True):
        return compare(equity,a,b,s,hypothetical=hypothetical)
    def test_hand_calculation(self):
        r=self.run_case();self.assertEqual(r['state'],'HYPOTHETICAL_COMPARISON');c=r['comparisons'][0]
        self.assertEqual(c['baseline']['conditional_pnl_usd'],-1050)
        self.assertEqual(c['baseline']['separate_margin_pressure_usd'],250)
        self.assertEqual(c['baseline']['conditional_equity_usd'],8950)
        self.assertEqual(c['alternative']['conditional_pnl_usd'],-525)
        self.assertEqual(c['conditional_pnl_difference_usd'],525)
    def test_short_and_haircut(self):
        r=self.run_case(a=(replace(A,signed_notional_usd=-5000),));self.assertEqual(r['comparisons'][0]['baseline']['conditional_pnl_usd'],950)
    def test_zero_positions(self):
        r=self.run_case(b=());self.assertEqual(r['comparisons'][0]['alternative']['conditional_pnl_usd'],0)
    def test_nonpositive_equity_suppresses_floor_leverage(self):
        r=self.run_case(a=(replace(A,signed_notional_usd=100000),));x=r['comparisons'][0]['baseline'];self.assertLess(x['conditional_equity_usd'],0);self.assertIsNone(x['stressed_constant_notional_leverage'])
    def test_missing_explicit_factors(self):
        for p in (replace(A,loadings={}),replace(A,loadings={'OTHER':1})):
            self.assertEqual(self.run_case(a=(p,))['state'],'UNAVAILABLE')
        self.assertEqual(self.run_case(s=(S,StressScenario('OTHER',{'OTHER':0})))['state'],'UNAVAILABLE')
    def test_invalid_inputs(self):
        for p in (replace(A,signed_notional_usd=float('nan')),replace(A,liquidity_haircut=True),replace(A,margin_multiplier=0),replace(A,loadings={'CRYPTO':float('inf')})):
            self.assertEqual(self.run_case(a=(p,))['state'],'UNAVAILABLE')
        for equity in (0,True,float('inf')):self.assertEqual(self.run_case(equity=equity)['state'],'UNAVAILABLE')
    def test_duplicates_and_hypothetical_gate(self):
        self.assertEqual(self.run_case(a=(A,A))['state'],'UNAVAILABLE');self.assertEqual(self.run_case(s=(S,S))['state'],'UNAVAILABLE')
        self.assertEqual(self.run_case(hypothetical=False)['state'],'UNAVAILABLE')
    def test_deterministic_and_sensitive_hash(self):
        other=replace(A,instrument='ETH');up=StressScenario('UP',{'CRYPTO':.1},0,0)
        r=self.run_case(a=(A,other),s=(S,up));self.assertEqual(r,self.run_case(a=(other,A),s=(up,S)))
        self.assertNotEqual(r['assumptions_hash'],self.run_case(a=(A,other),s=(S,))['assumptions_hash'])
    def test_explicit_zero_and_no_authority(self):
        r=self.run_case(s=(StressScenario('ZERO',{'CRYPTO':0},0,0),));self.assertEqual(r['comparisons'][0]['baseline']['conditional_pnl_usd'],0)
        self.assertFalse(r['grants_execution_authority']);self.assertIsNone(r['probability']);self.assertEqual(r['decision'],'WAIT')
    def test_input_not_mutated(self):
        from copy import deepcopy
        a,s=deepcopy(A),deepcopy(S);self.run_case(a=(a,),s=(s,));self.assertEqual(a,A);self.assertEqual(s,S)

if __name__=='__main__':unittest.main()
