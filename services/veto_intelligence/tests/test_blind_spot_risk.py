import unittest
from dataclasses import replace
from veto_intelligence.portfolio_risk import PortfolioState, PortfolioPosition
from veto_intelligence.blind_spot_risk import review_hypothetical


def portfolio():
    return PortfolioState(10000, (PortfolioPosition('lot1','BTC',4000,{}),), 1.0, .5)


def run(p=None, **overrides):
    args = dict(asset='BTC', signed_notional_usd=2000, scenario_id='case1', hypothetical=True,
                gross_return_bps=12, total_cost_bps=15)
    args.update(overrides)
    return review_hypothetical(portfolio() if p is None else p, **args)


class RiskTests(unittest.TestCase):
    def test_concentration(self):
        r=run()['concentration']
        self.assertEqual(r['state'],'CONDITIONAL_LIMIT_BREACH')
        self.assertEqual(r['asset_gross_concentration_after'],.6)
        self.assertEqual(r['gross_leverage_after'],.6)

    def test_gross_not_net(self):
        r=run(signed_notional_usd=-2000)['concentration']
        self.assertEqual(r['asset_gross_concentration_after'],.6)
        self.assertEqual(r['asset_net_concentration_after'],.2)
        self.assertEqual(r['state'],'CONDITIONAL_LIMIT_BREACH')

    def test_no_breach_and_exact_boundary(self):
        for n in (500,1000):
            self.assertEqual(run(signed_notional_usd=n)['concentration']['state'],'NO_CHECKED_LIMIT_BREACH')

    def test_gross_limit(self):
        r=run(replace(portfolio(),maximum_gross_leverage=.5),asset='ETH')['concentration']
        self.assertEqual(r['state'],'CONDITIONAL_LIMIT_BREACH')
        self.assertEqual(r['asset_gross_concentration_after'],.2)

    def test_cost_consumes_scenario_return(self):
        r=run()['transaction_costs']
        self.assertEqual(r['rounded_net_bps'],-3)
        self.assertEqual(r['state'],'CONDITIONAL_NONPOSITIVE_NET')
        self.assertIsNone(r['realized_net_bps'])

    def test_positive_and_zero_net(self):
        self.assertEqual(run(total_cost_bps=2)['transaction_costs']['state'],'CONDITIONAL_POSITIVE_NET')
        self.assertEqual(run(total_cost_bps=12)['transaction_costs']['state'],'CONDITIONAL_NONPOSITIVE_NET')

    def test_missing_not_zero(self):
        for kw in ({'total_cost_bps':None},{'gross_return_bps':None}):
            r=run(**kw)['transaction_costs']
            self.assertIsNone(r['rounded_net_bps'])
            self.assertEqual(r['state'],'MISSING_ASSUMPTIONS')

    def test_invalid_inputs(self):
        for kw in ({'hypothetical':False},{'hypothetical':1},{'signed_notional_usd':0},
                   {'total_cost_bps':-1},{'gross_return_bps':float('nan')},{'total_cost_bps':True},
                   {'signed_notional_usd':float('inf')},{'scenario_id':'../bad'}):
            with self.assertRaises(ValueError):run(**kw)

    def test_bad_portfolio(self):
        p=portfolio()
        for bad in (replace(p,account_equity_usd=0),replace(p,positions=p.positions*2),
                    replace(p,drawdown_budget_usd=100),replace(p,positions=(PortfolioPosition('lot2','BTC',5,{'x':1}),))):
            with self.assertRaises(ValueError):run(bad)

    def test_deterministic_identity(self):
        self.assertEqual(run(),run())
        self.assertNotEqual(run()['scenario_hash'],run(total_cost_bps=0)['scenario_hash'])

    def test_no_authority(self):
        r=run(total_cost_bps=0)
        self.assertEqual(r['decision'],'WAIT')
        self.assertFalse(r['grants_execution_authority'])
        self.assertFalse(r['transaction_costs']['validated_edge'])
        self.assertEqual(r['risk_firewall_status'],'NOT_EVALUATED')
        self.assertEqual(r['risk_mandate'],'NOT_ASSESSED')
        self.assertEqual(r['slippage'],'NOT_ASSESSED')
        self.assertEqual(r['historical_failure'],'NOT_ASSESSED')


if __name__=='__main__':unittest.main()
