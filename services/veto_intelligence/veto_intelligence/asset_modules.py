from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from typing import Iterable


ASSET_MODULE_REGISTRY_VERSION = "asset-modules-v1"


class ModuleState(StrEnum):
    ACTIVE = "ACTIVE"
    ENGINE_READY = "ENGINE_READY"
    ADAPTER_READY = "ADAPTER_READY"
    ELIGIBILITY_GATED = "ELIGIBILITY_GATED"
    CONTRACT_REQUIRED = "CONTRACT_REQUIRED"


@dataclass(slots=True, frozen=True)
class AssetModuleDefinition:
    module_id: str
    name: str
    asset_class: str
    assets: tuple[str, ...]
    state: ModuleState
    feature_families: tuple[str, ...]
    provider_requirements: tuple[str, ...]
    decision_model: str
    admission_requirements: tuple[str, ...]
    notes: str
    registry_version: str = ASSET_MODULE_REGISTRY_VERSION


MODULES: tuple[AssetModuleDefinition, ...] = (
    AssetModuleDefinition(
        "crypto-core",
        "Crypto core",
        "crypto",
        ("BTC", "ETH", "SOL"),
        ModuleState.ACTIVE,
        ("price", "liquidity", "flow", "derivatives", "cross_venue"),
        ("bybit", "binance", "okx", "coinbase", "deribit", "hyperliquid"),
        "pretrade-decision-v1",
        ("multi-venue quality", "spot/perp separation", "cost hurdle"),
        "Primary decision universe. Auxiliary streams require ClickHouse opt-in.",
    ),
    AssetModuleDefinition(
        "crypto-liquid-expansion",
        "Liquidity-gated crypto expansion",
        "crypto",
        ("BNB", "XRP", "DOGE", "AVAX", "LINK", "SUI", "AAVE"),
        ModuleState.ELIGIBILITY_GATED,
        ("price", "liquidity", "flow", "derivatives", "supply"),
        ("multi-venue public feeds", "token supply gateway"),
        "pretrade-decision-v1",
        ("minimum venue count", "depth threshold", "history threshold", "unlock coverage"),
        "Assets activate one by one only after data-quality and liquidity gates pass.",
    ),
    AssetModuleDefinition(
        "gold",
        "Gold / XAU",
        "commodity",
        ("XAU", "GC"),
        ModuleState.ENGINE_READY,
        ("macro", "positioning", "flows", "options", "volatility", "events", "liquidity"),
        ("gold_gateway", "fred"),
        "gold-factor-v1",
        ("licensed GC/ETF/COT lineage", "macro as-of integrity"),
        "Separate factor weights; crypto weights are never reused.",
    ),
    AssetModuleDefinition(
        "defi-intelligence",
        "DEX / DeFi / stablecoin intelligence",
        "crypto",
        ("ETH", "SOL", "USDT", "USDC", "DAI", "USDS", "PYUSD"),
        ModuleState.ADAPTER_READY,
        ("dex_flow", "lp_migration", "stablecoins", "credit_stress", "bridges", "chain_rotation"),
        ("uniswap", "aerodrome", "curve", "pancakeswap", "jupiter", "aave", "morpho"),
        "defi-intelligence-v1",
        ("protocol-specific normalization", "block finality", "attribution confidence"),
        "Gateway contracts are ready; no protocol is shown as live without configured ingestion.",
    ),
    AssetModuleDefinition(
        "equity-risk-context",
        "Equity risk context",
        "equity",
        ("SPY", "QQQ", "NVDA", "MSFT", "AAPL", "META", "AMZN", "GOOGL", "TSLA", "AMD"),
        ModuleState.ADAPTER_READY,
        ("returns", "volatility", "breadth", "options", "risk_appetite"),
        ("licensed_market_data",),
        "cross-asset-context-v1",
        ("licensed real-time price rights", "session/calendar normalization"),
        "Context module first; it does not claim Bloomberg-equivalent coverage.",
    ),
    AssetModuleDefinition(
        "rates-context",
        "US rates",
        "rate",
        ("US2Y", "US5Y", "US10Y", "US30Y", "DFII10", "SOFR", "FED_EXPECTATIONS"),
        ModuleState.ENGINE_READY,
        ("nominal_yields", "real_yields", "curve", "policy_expectations"),
        ("fred", "licensed_market_data"),
        "macro-asof-v1",
        ("release-aware timestamps", "licensed intraday futures for execution use"),
        "FRED supports slow context; intraday tradable rates need licensed data.",
    ),
    AssetModuleDefinition(
        "fx-context",
        "FX context",
        "fx",
        ("DXY", "EURUSD", "USDJPY", "USDCNH", "GBPUSD", "AUDUSD", "USDCHF"),
        ModuleState.ADAPTER_READY,
        ("usd_impulse", "carry", "volatility", "risk_context"),
        ("fred", "licensed_market_data"),
        "cross-asset-context-v1",
        ("session normalization", "tradable spot/futures license"),
        "DXY is first priority; broader FX stays context-only until source quality passes.",
    ),
    AssetModuleDefinition(
        "commodity-context",
        "Commodity context",
        "commodity",
        ("XAG", "WTI", "BRENT", "COPPER"),
        ModuleState.ADAPTER_READY,
        ("curve", "inventory", "inflation", "global_growth", "event_risk"),
        ("licensed_market_data",),
        "cross-asset-context-v1",
        ("licensed futures curves", "contract-roll normalization"),
        "Silver, oil and copper are staged as macro context before trade admission.",
    ),
)


class AssetModuleRegistry:
    def __init__(self, modules: Iterable[AssetModuleDefinition] = MODULES) -> None:
        self._modules = {row.module_id: row for row in modules}

    def get(self, module_id: str) -> AssetModuleDefinition:
        return self._modules[module_id]

    def for_asset(self, asset: str) -> tuple[AssetModuleDefinition, ...]:
        asset = asset.upper()
        return tuple(row for row in self._modules.values() if asset in row.assets)

    def all(self) -> tuple[AssetModuleDefinition, ...]:
        return tuple(self._modules.values())
