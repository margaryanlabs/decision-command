import unittest
from decimal import Decimal

from veto_intelligence.proof_of_edge import ProofReport, ProofVerdict
from veto_intelligence.regime_model_governance import (
    MarketRegime,
    RegimeAuthority,
    RegimeWeightProfile,
    assess_regime_authority,
    require_same_regime_evidence,
)


def make_report(*, n=200, verdict=ProofVerdict.VALID, ece=Decimal("0.05"), false_veto=Decimal("0.10")):
    return ProofReport(
        n=n,
        mean_net_bps=Decimal("1.2"),
        win_rate=Decimal("0.60"),
        expected_calibration_error=ece,
        false_veto_rate=false_veto,
        prevented_loss_bps=Decimal("50"),
        regime_performance=(),
        strategy_performance=(),
        calibration=(),
        verdict=verdict,
        reasons=(),
    )


class RegimeModelGovernanceTests(unittest.TestCase):
    def setUp(self):
        self.profile = RegimeWeightProfile(
            regime=MarketRegime.TREND,
            version="trend-v1",
            factor_weights={"liquidity": Decimal("0.4"), "derivatives": Decimal("0.6")},
            minimum_sample=100,
        )

    def test_weights_are_normalized(self):
        weights = self.profile.normalized_weights()
        self.assertEqual(sum(weights.values(), Decimal("0")), Decimal("1"))

    def test_insufficient_regime_sample_is_shadow_only(self):
        result = assess_regime_authority(
            regime=MarketRegime.TREND,
            report=make_report(n=50, verdict=ProofVerdict.INSUFFICIENT),
            profile=self.profile,
        )
        self.assertEqual(result.authority, RegimeAuthority.SHADOW_ONLY)
        self.assertIn("REGIME_SAMPLE_INSUFFICIENT", result.reason_codes)

    def test_strong_regime_with_canary_evidence_may_reach_live_canary(self):
        result = assess_regime_authority(
            regime=MarketRegime.TREND,
            report=make_report(n=800, verdict=ProofVerdict.STRONG),
            profile=self.profile,
            canary_evidence=True,
        )
        self.assertEqual(result.authority, RegimeAuthority.LIVE_CANARY)

    def test_strong_regime_without_canary_evidence_stays_assisted(self):
        result = assess_regime_authority(
            regime=MarketRegime.TREND,
            report=make_report(n=800, verdict=ProofVerdict.STRONG),
            profile=self.profile,
            canary_evidence=False,
        )
        self.assertEqual(result.authority, RegimeAuthority.ASSISTED)

    def test_proof_cannot_transfer_between_regimes(self):
        with self.assertRaises(ValueError):
            require_same_regime_evidence(
                source_regime=MarketRegime.TREND,
                target_regime=MarketRegime.CRISIS,
            )


if __name__ == "__main__":
    unittest.main()
