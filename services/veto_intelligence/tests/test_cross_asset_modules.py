from __future__ import annotations

import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.defi_intelligence import (
    DexPoolObservation,
    DexSwapObservation,
    LendingMarketObservation,
    StablecoinObservation,
    cex_dex_divergence,
    dex_features,
    lending_stress_features,
    stablecoin_features,
)
from veto_intelligence.event_risk import (
    EventSeverity,
    MarketEvent,
    assess_event_risk,
)
from veto_intelligence.execution_engine import (
    ExecutionSide,
    VenueBook,
    analyze_execution,
)
from veto_intelligence.gold_engine import GoldInputs, assess_gold
from veto_intelligence.macro_engine import (
    MacroObservation,
    ObservationFrequency,
    build_asof_snapshot,
)
from veto_intelligence.onchain import (
    EntityLabel,
    EntityType,
    OnchainActivity,
    VetoEntityGraph,
    attach_entity_hypotheses,
    large_transfer_events,
)
from veto_intelligence.portfolio_risk import (
    PortfolioPosition,
    PortfolioState,
    assess_portfolio_impact,
)


class CrossAssetModuleTests(unittest.TestCase):
    def setUp(self) -> None:
        self.now = datetime(2026, 8, 14, 12, 0, tzinfo=timezone.utc)

    def _pool(self, active: float, *, pool_id: str = "pool") -> DexPoolObservation:
        return DexPoolObservation(
            "uniswap",
            "uniswap-v3",
            "ethereum",
            pool_id,
            "ETH",
            "USDC",
            self.now,
            3_000,
            50_000_000,
            active,
            100_000_000,
            2_000_000,
            4_000_000,
            8,
            10,
            90,
            "block:1",
        )

    def test_defi_features_capture_liquidity_withdrawal_and_large_flow(self) -> None:
        current = self._pool(6_000_000)
        previous = {"pool": self._pool(10_000_000)}
        swaps = [
            DexSwapObservation(
                "uniswap",
                "uniswap-v3",
                "ethereum",
                f"tx-{index}",
                "ETH",
                self.now,
                -2_000_000 if index == 0 else 20_000,
                5,
                f"tx:{index}",
                90,
            )
            for index in range(12)
        ]
        rows = dex_features([current], previous, swaps)
        self.assertAlmostEqual(rows["dex_liquidity_migration_pct"].value, -40.0)
        self.assertLess(rows["dex_flow_imbalance"].value, 0)
        self.assertLess(rows["dex_large_swap_netflow_usd"].value, 0)

    def test_credit_and_stablecoin_engines_are_separate(self) -> None:
        credit = lending_stress_features(
            [
                LendingMarketObservation(
                    "aave",
                    "aave-v3",
                    "ethereum",
                    "eth",
                    "ETH",
                    self.now,
                    100_000_000,
                    94_000_000,
                    0.12,
                    0.04,
                    20_000_000,
                    5_000_000,
                    85,
                    "aave:1",
                )
            ]
        )
        stable = stablecoin_features(
            [
                StablecoinObservation(
                    "gateway",
                    "USDC",
                    "ethereum",
                    self.now,
                    30_000_000_000,
                    300_000_000,
                    100_000_000,
                    5_000_000_000,
                    3_000_000_000,
                    20_000_000,
                    80,
                    "stable:1",
                )
            ]
        )
        self.assertGreater(credit["defi_credit_stress"].value, 1)
        self.assertGreater(stable["stablecoin_liquidity_impulse_bps"].value, 0)

    def test_cex_dex_divergence_detects_unconfirmed_perp_buying(self) -> None:
        row = cex_dex_divergence(
            cex_perp_flow=0.9,
            cex_spot_flow=-0.2,
            dex_spot_flow=-0.5,
            dex_liquidity_change_pct=-20,
            stablecoin_impulse_bps=-5,
        )
        self.assertGreater(row.value, 0.9)
        self.assertGreaterEqual(row.quality, 80)

    def test_macro_snapshot_excludes_future_release_and_revision(self) -> None:
        rows = [
            MacroObservation(
                "CPI",
                3.0,
                self.now - timedelta(days=30),
                self.now - timedelta(hours=1),
                self.now - timedelta(minutes=59),
                "official",
                ObservationFrequency.MONTHLY,
                source_reference="release:1",
            ),
            MacroObservation(
                "CPI",
                2.9,
                self.now - timedelta(days=30),
                self.now + timedelta(hours=1),
                self.now + timedelta(hours=1),
                "official",
                ObservationFrequency.MONTHLY,
                revision=1,
                source_reference="release:2",
            ),
        ]
        snapshot = build_asof_snapshot(
            rows, decision_at=self.now, required_series=("CPI", "DXY")
        )
        self.assertEqual(snapshot.values["CPI"].value, 3.0)
        self.assertEqual(snapshot.missing_series, ("DXY",))

    def test_event_engine_requires_verified_high_impact_window(self) -> None:
        event = MarketEvent(
            "cpi",
            "US CPI",
            self.now + timedelta(minutes=34),
            ("BTC", "XAU"),
            "economic_release",
            EventSeverity.HIGH,
            "official-calendar",
            "calendar:1",
            0.95,
            self.now - timedelta(hours=1),
            self.now - timedelta(days=7),
        )
        risk = assess_event_risk([event], asset="BTC", decision_at=self.now)
        self.assertTrue(risk.wait_required)
        self.assertAlmostEqual(risk.minutes_until, 34)

    def test_unattributed_transfer_is_not_called_whale(self) -> None:
        activity = OnchainActivity(
            "a1",
            "ethereum",
            "0xabc",
            self.now,
            "transfer",
            "ETH",
            1_000,
            3_000_000,
            None,
            "0xtx",
            "rpc",
            90,
        )
        graph = VetoEntityGraph()
        graph.add_activity(activity)
        events = attach_entity_hypotheses(large_transfer_events([activity]), graph)
        self.assertEqual(events[0]["classification"], "LARGE_TRANSFER")
        self.assertEqual(events[0]["entity_classification"], "UNATTRIBUTED")
        with self.assertRaises(ValueError):
            graph.add_label(
                EntityLabel(
                    "0xabc",
                    "ethereum",
                    EntityType.EXCHANGE,
                    "Some exchange",
                    "guess",
                    0.2,
                    self.now,
                    "guess-v1",
                    "none",
                )
            )

    def test_gold_has_asset_specific_decomposition(self) -> None:
        result = assess_gold(
            GoldInputs(
                real_yield_impulse_z=-1.0,
                usd_impulse_z=-0.8,
                fed_easing_impulse_z=1.0,
                inflation_expectations_z=0.4,
                etf_flow_impulse_z=1.2,
                central_bank_demand_z=0.5,
                physical_demand_z=0.2,
                cot_positioning_percentile=70,
                positioning_change_z=0.3,
                atm_iv_z=0.1,
                put_call_skew_z=0.2,
                futures_curve_slope_z=-0.3,
                realized_volatility_z=0.2,
                event_risk=0.1,
                spread_bps=2,
                execution_slippage_bps=3,
                source_quality={"macro": 90, "flows": 80, "market": 95},
            )
        )
        self.assertEqual(result.state, "SUPPORTIVE")
        self.assertEqual(
            {factor.name for factor in result.factors},
            {"Macro", "Positioning", "Flows", "Options", "Volatility", "Event risk", "Liquidity", "Futures curve"},
        )

    def test_execution_changes_with_size_and_visible_depth(self) -> None:
        books = [
            VenueBook(
                "a",
                self.now,
                ((99.9, 20.0),),
                ((100.0, 10.0), (101.0, 10.0)),
                2.0,
                90,
            ),
            VenueBook(
                "b",
                self.now,
                ((99.8, 20.0),),
                ((100.2, 10.0),),
                1.0,
                85,
            ),
        ]
        small = analyze_execution(
            books, side=ExecutionSide.BUY, notional_usd=500, now=self.now
        )
        large = analyze_execution(
            books, side=ExecutionSide.BUY, notional_usd=10_000, now=self.now
        )
        self.assertEqual(small.state, "EXECUTABLE")
        self.assertEqual(large.state, "INSUFFICIENT_LIQUIDITY")
        self.assertLess(large.fill_ratio, 1)

    def test_portfolio_engine_detects_incremental_crypto_beta(self) -> None:
        portfolio = PortfolioState(
            100_000,
            (
                PortfolioPosition(
                    "BTC-USDT:perpetual",
                    "BTC",
                    80_000,
                    {"crypto_beta": 1.0},
                ),
            ),
            2.0,
            0.8,
        )
        impact = assess_portfolio_impact(
            portfolio,
            asset="ETH",
            signed_notional_usd=50_000,
            factor_exposures={"crypto_beta": 0.9},
        )
        self.assertFalse(impact.limit_breached)
        self.assertTrue(any("crypto_beta" in warning for warning in impact.warnings))


if __name__ == "__main__":
    unittest.main()
