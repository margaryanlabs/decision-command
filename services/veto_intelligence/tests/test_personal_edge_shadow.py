import unittest

from veto_intelligence.personal_edge import PersonalRiskAssessment
from veto_intelligence.personal_edge_shadow import evaluate_shadow_run, summarize_shadow_performance


class PersonalEdgeShadowTests(unittest.TestCase):
    def test_blocked_loser_counts_as_avoided_loss(self):
        assessment=PersonalRiskAssessment("VETO",80.0,0.8,("NEGATIVE_PERSONAL_EXPECTANCY_IN_MATCHED_SEGMENT",),("LEVERAGE:GE3X",))
        run=evaluate_shadow_run(assessment,realized_r=-1.2,net_return_bps=-140.0)
        self.assertEqual(run.shadow_action,"VETO")
        self.assertEqual(run.counterfactual_realized_r,0.0)
        self.assertEqual(run.avoided_loss_r,1.2)
        self.assertEqual(run.missed_opportunity_r,0.0)

    def test_blocked_winner_counts_as_missed_opportunity(self):
        assessment=PersonalRiskAssessment("WAIT",55.0,0.7,("RECENT_LOSS_STREAK",),("AFTER_LOSS_STREAK_GE2",))
        run=evaluate_shadow_run(assessment,realized_r=0.8,net_return_bps=90.0)
        self.assertEqual(run.counterfactual_realized_r,0.0)
        self.assertEqual(run.avoided_loss_r,0.0)
        self.assertEqual(run.missed_opportunity_r,0.8)

    def test_clear_trade_is_unchanged(self):
        assessment=PersonalRiskAssessment("CLEAR",0.0,0.8,(),("REGIME:TREND",))
        run=evaluate_shadow_run(assessment,realized_r=0.6,net_return_bps=70.0)
        self.assertEqual(run.shadow_action,"TAKE")
        self.assertEqual(run.counterfactual_realized_r,0.6)

    def test_promotion_requires_improvement_drawdown_and_precision(self):
        veto=PersonalRiskAssessment("VETO",80.0,0.8,("NEGATIVE_PERSONAL_EXPECTANCY_IN_MATCHED_SEGMENT",),("LEVERAGE:GE3X",))
        clear=PersonalRiskAssessment("CLEAR",0.0,0.8,(),("REGIME:TREND",))
        runs=[]
        # 60 blocked losers, 10 blocked winners, 40 clear winners = 110 observations.
        for _ in range(60): runs.append(evaluate_shadow_run(veto,realized_r=-1.0,net_return_bps=-100.0))
        for _ in range(10): runs.append(evaluate_shadow_run(veto,realized_r=0.5,net_return_bps=50.0))
        for _ in range(40): runs.append(evaluate_shadow_run(clear,realized_r=0.4,net_return_bps=40.0))
        perf=summarize_shadow_performance(runs)
        self.assertEqual(perf.sample_status,"PROMOTION_REVIEW")
        self.assertGreater(perf.improvement_r,0)
        self.assertGreater(perf.drawdown_reduction_r,0)
        self.assertGreaterEqual(perf.block_precision,0.55)

if __name__ == "__main__": unittest.main()
