from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from typing import Iterable


ASSET_MODULE_REGISTRY_VERSION = "asset-modules-v2"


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
        ("price", "liquidity", "flow", "derivatives", "cross_venue", "onchain", "options", "multimodel"),
        ("bybit", "binance", "okx", "coinbase", "deribit", "hyperliquid"),
        "pretrade-decision-v1",
        ("multi-venue quality", "spot/perp separation", "cost hurdle", "fresh canonical admission"),
        "Primary decision universe. Kronos/multimodel evidence is advisory and never owns decision authority.",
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
        ("macro", "positioning", "flows", "options", "volatility", "events", "liquidity", "curve"),
        ("gold_gateway", "fred"),
        "gold-factor-v1",
        ("licensed GC/ETF/COT lineage", "macro as-of integrity", "market calendar normalization"),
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
        "Equity intelligence",
        "equity",
        ("NVDA", "MSFT", "AAPL", "META", "AMZN", "GOOGL", "TSLA", "AMD", "COIN", "MSTR"),
        ModuleState.ADAPTER_READY,
        ("returns", "volume", "earnings", "guidance", "valuation", "options", "institutional_flow", "sector_regime", "macro_sensitivity"),
        ("licensed_equity_market_data", "fundamentals", "corporate_events", "options_data"),
        "equity-admission-v1",
        (
            "licensed real-time price rights",
            "session/calendar normalization",
            "point-in-time fundamentals",
            "corporate-action adjustment",
            "asset-specific replay validation",
        ),
        "Equities require their own factor weights and point-in-time fundamentals. Crypto weights are prohibited.",
    ),
    AssetModuleDefinition(
        "index-risk-context",
        "Global index intelligence",
        "index",
        ("SPX", "NDX", "DJI", "RUT", "DAX", "FTSE", "STOXX50", "N225", "HSI"),
        ModuleState.ADAPTER_READY,
        ("breadth", "sector_leadership", "volatility", "rates", "credit", "futures_positioning", "options", "liquidity", "macro"),
        ("licensed_index_market_data", "constituent_breadth", "futures_options_data"),
        "index-admission-v1",
        (
            "index and futures session normalization",
            "constituent point-in-time membership",
            "breadth quality threshold",
            "replay validation",
        ),
        "Indices are evaluated as market regimes, not as a renamed equity ticker feed.",
    ),
    AssetModuleDefinition(
        "rates-context",
        "US rates",
        "rate",
        ("US2Y", "US5Y", "US10Y", "US30Y", "DFII10", "SOFR", "FED_EXPECTATIONS"),
        ModuleState.ENGINE_READY,
        ("nominal_yields", "real_yields", "curve", "term_premium", "policy_expectations", "inflation", "growth", "positioning"),
        ("fred", "licensed_rates_market_data"),
        "rates-admission-v1",
        ("release-aware timestamps", "curve consistency", "licensed intraday futures for standalone decision use"),
        "FRED supports slow macro context; standalone tradable rates decisions need licensed intraday data.",
    ),
    AssetModuleDefinition(
        "fx-context",
        "FX intelligence",
        "fx",
        ("DXY", "EURUSD", "USDJPY", "USDCNH", "GBPUSD", "AUDUSD", "USDCHF"),
        ModuleState.ADAPTER_READY,
        ("rate_differential", "central_bank_policy", "inflation_differential", "growth_differential", "carry", "positioning", "volatility", "usd_liquidity"),
        ("fred", "licensed_fx_market_data"),
        "fx-admission-v1",
        ("session normalization", "tradable spot/futures license", "central-bank event calendar", "replay validation"),
        "DXY is first macro priority; standalone FX decisions stay gated until source and replay quality pass.",
    ),
    AssetModuleDefinition(
        "commodity-context",
        "Commodity intelligence",
        "commodity",
        ("XAG", "WTI", "BRENT", "NATGAS", "COPPER", "PLATINUM"),
        ModuleState.ADAPTER_READY,
        ("curve", "inventory", "physical_supply_demand", "usd", "rates", "positioning", "options", "seasonality", "event_risk"),
        ("licensed_commodity_market_data", "fundamental_inventory_data"),
        "commodity-admission-v1",
        ("licensed futures curves", "contract-roll normalization", "inventory as-of integrity", "asset-specific replay validation"),
        "Silver, energy and industrial metals activate separately. Gold remains a dedicated module.",
    ),
    AssetModuleDefinition(
        "rwa-intelligence",
        "RWA intelligence",
        "rwa",
        ("TBILL-RWA", "GOLD-RWA", "RE-CREDIT", "PRIVATE-CREDIT", "TOKENIZED-FUND"),
        ModuleState.CONTRACT_REQUIRED,
        (
            "legal_structure",
            "underlying_quality",
            "reserve_collateral",
            "custodian_counterparty",
            "valuation",
            "cashflow_yield",
            "liquidity",
            "redemption",
            "oracle_integrity",
            "smart_contract_risk",
        ),
        ("rights-aware_rwa_gateway", "issuer_documents", "reserve_attestations", "legal_classification"),
        "rwa-quality-v1",
        (
            "instrument legal classification",
            "source and data-rights envelope",
            "reserve/collateral verification",
            "issuer/custodian attribution",
            "redemption terms",
            "valuation lineage",
            "no execution or custody implication",
        ),
        "RWA begins as risk/quality intelligence. A token price alone can never create a VETO investment decision.",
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
