import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.bot_autonomy_runner import RuntimeBundle, required_data_gaps, strategy_regime
from veto_intelligence.bot_control import BotMode
from veto_intelligence.portfolio_brain import PortfolioExposure


class BotAutonomyRuntimeTests(unittest.TestCase):
    def bundle(self, **overrides):
        now = datetime.now(timezone.utc)
        values = dict(
            symbol="BTC",
            mode=BotMode.EXECUTION_AGENT,
            kill_switch=False,
            admission={
                "event_ts": now,
                "direction": "long",
                "action": "ENTER_LONG",
                "external_context": {"scheduled_event_risk": 0.2, "geopolitical_event_risk": 0.1},
            },
            feature={"event_ts": now, "mid_price": 100_000.0, "market_integrity_score": 92.0},
            safety={"event_ts": now, "verdict": "CLEAN", "volatility_risk": 0.2},
            regime={"observed_at": now, "primary_regime": "TREND", "confidence": 82.0},
            fio={"source_independence": 0.82, "red_team_disagreement": 0.2, "warning_state": "NORMAL"},
            allocation={"assessed_at": now, "state": "ALLOW"},
            execution={"created_at": now, "state": "ROUTE"},
            fund_id="00000000-0000-0000-0000-000000000001",
            equity_usd=100_000.0,
            positions=(),
            correlations={},
        )
        values.update(overrides)
        return RuntimeBundle(**values)

    def test_regime_vocabulary_is_explicitly_mapped(self):
        self.assertEqual(strategy_regime("RANGE_CHOP"), "RANGE")
        self.assertEqual(strategy_regime("HIGH_VOLATILITY"), "VOLATILITY_EXPANSION")
        self.assertEqual(strategy_regime("VOLATILITY_SHOCK"), "VOLATILITY_EXPANSION")
        self.assertEqual(strategy_regime("STRESS"), "CRISIS")
        self.assertEqual(strategy_regime("LIQUIDITY_CONTRACTION"), "LIQUIDITY_STRESS")
        self.assertEqual(strategy_regime("something-new"), "TRANSITION")

    def test_missing_equity_fails_closed(self):
        gaps = required_data_gaps(self.bundle(equity_usd=None))
        self.assertIn("PORTFOLIO_EQUITY", gaps)

    def test_positions_require_empirical_correlation_matrix(self):
        gaps = required_data_gaps(self.bundle(positions=(PortfolioExposure("ETH", 10_000.0),)))
        self.assertIn("CORRELATION_MATRIX", gaps)

    def test_empty_portfolio_does_not_invent_correlation_requirement(self):
        gaps = required_data_gaps(self.bundle(positions=(), correlations={}))
        self.assertNotIn("CORRELATION_MATRIX", gaps)

    def test_stale_admission_is_rejected(self):
        now = datetime.now(timezone.utc)
        admission = dict(self.bundle().admission or {})
        admission["event_ts"] = now - timedelta(seconds=31)
        gaps = required_data_gaps(self.bundle(admission=admission), now=now, maximum_age_seconds=30)
        self.assertIn("TRADE_ADMISSION_STALE", gaps)

    def test_guarded_live_is_physically_locked(self):
        gaps = required_data_gaps(self.bundle(mode=BotMode.GUARDED_LIVE))
        self.assertIn("LIVE_TRANSPORT_DISABLED", gaps)

    def test_signal_only_does_not_require_private_execution_inputs(self):
        bundle = self.bundle(
            mode=BotMode.SIGNAL_ONLY,
            regime=None,
            fio=None,
            allocation=None,
            execution=None,
            fund_id=None,
            equity_usd=None,
            positions=(),
            correlations={},
        )
        gaps = required_data_gaps(bundle)
        self.assertNotIn("CAPITAL_ALLOCATION", gaps)
        self.assertNotIn("EXECUTION_PLAN", gaps)
        self.assertNotIn("PORTFOLIO_EQUITY", gaps)
        self.assertNotIn("FIO_ASSESSMENT", gaps)


if __name__ == "__main__":
    unittest.main()
