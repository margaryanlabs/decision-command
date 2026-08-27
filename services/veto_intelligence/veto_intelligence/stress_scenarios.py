from __future__ import annotations

from .fund_stress import StressScenario


STRESS_SCENARIO_VERSION = "institutional-stress-scenarios-v1"


def default_stress_scenarios() -> tuple[StressScenario, ...]:
    return (
        StressScenario(
            "CRYPTO_LIQUIDITY_CRASH",
            {
                "BTC_BETA": -0.15,
                "ETH_BETA": -0.18,
                "SOL_BETA": -0.22,
                "CRYPTO_BETA": -0.14,
                "CRYPTO_EQUITY_BETA": -0.20,
                "LIQUIDITY_BETA": -0.08,
            },
            liquidity_shock=0.025,
            margin_shock=0.10,
        ),
        StressScenario(
            "AI_CAPEX_UNWIND",
            {
                "AI_CAPEX_BETA": -0.14,
                "SEMICONDUCTOR_BETA": -0.12,
                "LIQUIDITY_BETA": -0.04,
            },
            liquidity_shock=0.01,
            margin_shock=0.03,
        ),
        StressScenario(
            "TAIWAN_SEMICONDUCTOR_SHOCK",
            {
                "TAIWAN_GEO_BETA": -0.25,
                "SEMICONDUCTOR_BETA": -0.12,
                "AI_CAPEX_BETA": -0.07,
            },
            liquidity_shock=0.02,
            margin_shock=0.04,
        ),
        StressScenario(
            "GLOBAL_LIQUIDITY_TIGHTENING",
            {
                "LIQUIDITY_BETA": -0.10,
                "CRYPTO_BETA": -0.09,
                "BTC_BETA": -0.07,
                "AI_CAPEX_BETA": -0.06,
            },
            liquidity_shock=0.015,
            margin_shock=0.05,
        ),
    )
