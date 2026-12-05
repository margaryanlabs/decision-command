import unittest
from veto_research.commercial_economy import load_economy, pack_economics


class PackEconomicsTests(unittest.TestCase):
    def quote(self, **overrides):
        args = dict(credits=1000, price_cents=399, payment_microusd=0,
                    infrastructure_microusd=0, other_cost_microusd=0,
                    minimum_margin_bps=6000)
        args.update(overrides)
        return pack_economics(load_economy({}), **args)

    def test_full_redemption_all_fixed_skus(self):
        for credits, cents in ((1000,399),(5000,1500),(10000,2900),(25000,6900)):
            r = self.quote(credits=credits, price_cents=cents)
            self.assertEqual(r['external_cap_microusd'], credits*1000)
            self.assertEqual(r['contribution_microusd'], cents*10000-credits*1000)
            self.assertTrue(r['meets_margin'])

    def test_separate_costs_reduce_margin(self):
        r = self.quote(payment_microusd=200000, infrastructure_microusd=300000,
                       other_cost_microusd=100000)
        self.assertEqual(r['contribution_microusd'],2390000)
        self.assertEqual(r['required_contribution_microusd'],2394000)
        self.assertEqual(r['remaining_cost_headroom_microusd'],-4000)
        self.assertFalse(r['meets_margin'])

    def test_exact_boundary(self):
        self.assertTrue(self.quote(other_cost_microusd=596000)['meets_margin'])
        self.assertFalse(self.quote(other_cost_microusd=596001)['meets_margin'])

    def test_loss_fails_even_zero_target(self):
        self.assertFalse(self.quote(other_cost_microusd=3000000, minimum_margin_bps=0)['meets_margin'])

    def test_fixed_revision_price(self):
        for args in (dict(credits=2000),dict(price_cents=398),dict(credits=5000)):
            with self.assertRaisesRegex(ValueError,'PACK_POLICY_MISMATCH'):
                self.quote(**args)
        economy = load_economy({'VETO_UHI_ECONOMY_JSON':'{"packages":{"1000":400}}'})
        with self.assertRaisesRegex(ValueError,'PACK_POLICY_MISMATCH'):
            pack_economics(economy,credits=1000,price_cents=399,payment_microusd=0,
                           infrastructure_microusd=0,other_cost_microusd=0,minimum_margin_bps=0)

    def test_invalid_or_unknown_inputs(self):
        for key in ('credits','price_cents','payment_microusd','infrastructure_microusd',
                    'other_cost_microusd','minimum_margin_bps'):
            for value in (None, True, -1, 0.1, '1'):
                with self.subTest(key=key,value=value), self.assertRaises(ValueError):
                    self.quote(**{key:value})
        with self.assertRaises(ValueError):
            self.quote(minimum_margin_bps=10001)
