import unittest

from veto_intelligence.fund_intelligence import FundPosition,FundState,assess_fund_risk
from veto_intelligence.fund_factor_map import factor_profile
from veto_intelligence.fund_preflight import evaluate_fund_preflight,apply_fund_preflight_to_decision


class FundIntelligenceTests(unittest.TestCase):
    def test_detects_hidden_cross_strategy_btc_crowding(self):
        state=FundState(1_000_000,(
            FundPosition("a1","trend","t1","BTC",300_000,{"BTC_BETA":1.0}),
            FundPosition("a2","equity","t2","MSTR",250_000,{"BTC_BETA":1.25}),
        ),maximum_factor_exposure=1.0)
        assessment=assess_fund_risk(state)
        btc=next(row for row in assessment.factor_concentrations if row.factor=="BTC_BETA")
        self.assertTrue(btc.hidden_crowding)
        self.assertEqual(btc.contributing_strategies,2)
        self.assertEqual(btc.contributing_accounts,2)
        self.assertIn("HIDDEN_FACTOR_CROWDING:BTC_BETA",assessment.warnings)

    def test_factor_limit_creates_veto(self):
        state=FundState(1_000_000,(
            FundPosition("a1","s1","t1","BTC",800_000,{"BTC_BETA":1.0}),
            FundPosition("a2","s2","t2","MSTR",300_000,{"BTC_BETA":1.0}),
        ),maximum_factor_exposure=1.0)
        assessment=assess_fund_risk(state)
        self.assertEqual(assessment.state,"VETO")
        self.assertIn("FACTOR_LIMIT:BTC_BETA",assessment.hard_limits)

    def test_fund_bridge_is_downgrade_only(self):
        state=FundState(1_000_000,(
            FundPosition("a1","s1","t1","BTC",850_000,{"BTC_BETA":1.0}),
        ),maximum_factor_exposure=1.0)
        preflight=evaluate_fund_preflight(
            state,account_id="a2",strategy_id="s2",trader_id="t2",instrument_id="MSTR",
            signed_notional_usd=250_000,factor_exposures={"BTC_BETA":1.0},
        )
        self.assertEqual(apply_fund_preflight_to_decision("ENTER",preflight),"VETO")
        self.assertEqual(apply_fund_preflight_to_decision("WAIT",preflight),"WAIT")

    def test_known_factor_map_links_mstr_to_btc(self):
        profile=factor_profile("MSTR")
        self.assertGreater(profile.exposures["BTC_BETA"],1.0)

    def test_unknown_instrument_fails_visible_not_silent(self):
        profile=factor_profile("XYZ123")
        self.assertEqual(profile.exposures,{"UNMAPPED_BETA":1.0})

if __name__=="__main__": unittest.main()
