from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from enum import StrEnum


class IntegrationState(StrEnum):
    LIVE = "live"
    IMPLEMENTED = "implemented"
    ADAPTER_READY = "adapter_ready"
    KEY_REQUIRED = "key_required"
    CONTRACT_REQUIRED = "contract_required"


@dataclass(slots=True, frozen=True)
class ProviderLicense:
    commercial_use: str
    storage: str
    redistribution: str
    attribution: str
    verified_at: str | None = None
    terms_url: str | None = None

    @property
    def redistribution_allowed(self) -> bool:
        return self.redistribution == "allowed"


@dataclass(slots=True, frozen=True)
class ProviderDefinition:
    provider_id: str
    name: str
    layer: str
    state: IntegrationState
    capabilities: tuple[str, ...]
    transport: tuple[str, ...]
    asset_classes: tuple[str, ...]
    license: ProviderLicense
    quality_tier: str = "public"
    adapter: str | None = None
    required_env: tuple[str, ...] = ()
    notes: str = ""


PUBLIC_API_LICENSE = ProviderLicense(
    commercial_use="verify_terms",
    storage="derived_and_operational_only_until_verified",
    redistribution="restricted",
    attribution="provider_required",
)

OPERATOR_GATEWAY_LICENSE = ProviderLicense(
    commercial_use="contract_dependent",
    storage="contract_dependent",
    redistribution="restricted",
    attribution="contract_dependent",
)

MASSIVE_LICENSE = ProviderLicense(
    commercial_use="contract_dependent",
    storage="contract_dependent",
    redistribution="restricted",
    attribution="provider_required",
    terms_url="https://massive.com/terms",
)

_BOOLEAN_ENV_REQUIREMENTS = {
    "VETO_MASSIVE_ENABLED",
    "VETO_MASSIVE_COMMERCIAL_RIGHTS_ACKNOWLEDGED",
    "VETO_MASSIVE_REALTIME_ENTITLEMENT_ACKNOWLEDGED",
    "VETO_MASSIVE_XAU_ENABLED",
    "VETO_MASSIVE_XAU_COMMERCIAL_RIGHTS_ACKNOWLEDGED",
    "VETO_MASSIVE_XAU_REALTIME_ENTITLEMENT_ACKNOWLEDGED",
}


def _environment_requirement_satisfied(environment: dict[str, str], name: str) -> bool:
    value = environment.get(name, "").strip()
    if name in _BOOLEAN_ENV_REQUIREMENTS:
        return value.lower() in {"1", "true", "yes", "on"}
    return bool(value)


PROVIDERS: tuple[ProviderDefinition, ...] = (
    ProviderDefinition("bybit", "Bybit V5", "cex_derivatives", IntegrationState.LIVE, ("trades", "order_book", "liquidations", "funding", "open_interest"), ("websocket", "rest"), ("crypto",), PUBLIC_API_LICENSE, adapter="PublicMarketCollector"),
    ProviderDefinition("binance", "Binance USD-M", "cex_derivatives", IntegrationState.IMPLEMENTED, ("trades", "order_book", "liquidations", "funding", "open_interest", "basis"), ("websocket", "rest"), ("crypto",), PUBLIC_API_LICENSE, adapter="BinanceStreamAdapter"),
    ProviderDefinition("okx", "OKX V5", "cex_derivatives", IntegrationState.IMPLEMENTED, ("trades", "order_book", "funding", "open_interest", "basis"), ("websocket", "rest"), ("crypto",), PUBLIC_API_LICENSE, adapter="OkxStreamAdapter"),
    ProviderDefinition("coinbase", "Coinbase Advanced Trade", "cex_spot", IntegrationState.IMPLEMENTED, ("trades", "level2", "spot_volume", "heartbeat_sequence"), ("websocket", "rest"), ("crypto",), PUBLIC_API_LICENSE, adapter="CoinbaseStreamAdapter"),
    ProviderDefinition("deribit", "Deribit", "options_derivatives", IntegrationState.IMPLEMENTED, ("options_chain", "iv", "greeks", "open_interest", "term_structure", "skew", "perpetual"), ("websocket", "http_jsonrpc"), ("crypto",), PUBLIC_API_LICENSE, adapter="DeribitOptionsAdapter"),
    ProviderDefinition("hyperliquid", "Hyperliquid", "perp_dex", IntegrationState.LIVE, ("funding", "positions", "fills", "liquidations", "open_interest", "spot"), ("websocket", "rest"), ("crypto",), PUBLIC_API_LICENSE, adapter="HyperliquidAdapter"),
    ProviderDefinition("uniswap", "Uniswap", "dex_spot", IntegrationState.ADAPTER_READY, ("swaps", "pool_liquidity", "concentrated_liquidity", "price_impact", "lp_migration"), ("subgraph", "rpc"), ("crypto",), PUBLIC_API_LICENSE, adapter="DexGatewayAdapter", required_env=("VETO_DEFI_GATEWAY_URL",)),
    ProviderDefinition("aerodrome", "Aerodrome", "dex_spot", IntegrationState.ADAPTER_READY, ("swaps", "pool_liquidity", "lp_migration"), ("subgraph", "rpc"), ("crypto",), PUBLIC_API_LICENSE, adapter="DexGatewayAdapter", required_env=("VETO_DEFI_GATEWAY_URL",)),
    ProviderDefinition("curve", "Curve", "dex_spot", IntegrationState.ADAPTER_READY, ("stablecoin_swaps", "pool_liquidity", "imbalance", "price_impact"), ("api", "rpc"), ("crypto",), PUBLIC_API_LICENSE, adapter="DexGatewayAdapter", required_env=("VETO_DEFI_GATEWAY_URL",)),
    ProviderDefinition("pancakeswap", "PancakeSwap", "dex_spot", IntegrationState.ADAPTER_READY, ("swaps", "pool_liquidity", "price_impact"), ("subgraph", "rpc"), ("crypto",), PUBLIC_API_LICENSE, adapter="DexGatewayAdapter", required_env=("VETO_DEFI_GATEWAY_URL",)),
    ProviderDefinition("jupiter", "Jupiter", "dex_aggregator", IntegrationState.ADAPTER_READY, ("routes", "quotes", "price_impact", "solana_liquidity"), ("api",), ("crypto",), PUBLIC_API_LICENSE, adapter="DexGatewayAdapter", required_env=("VETO_DEFI_GATEWAY_URL",)),
    ProviderDefinition("dydx", "dYdX", "perp_dex", IntegrationState.ADAPTER_READY, ("funding", "fills", "liquidations", "open_interest", "order_book"), ("indexer", "websocket"), ("crypto",), PUBLIC_API_LICENSE, adapter="DexGatewayAdapter", required_env=("VETO_DEFI_GATEWAY_URL",)),
    ProviderDefinition("aave", "Aave", "defi_credit", IntegrationState.ADAPTER_READY, ("utilization", "supply_rate", "borrow_rate", "health_factor", "liquidations"), ("graphql",), ("crypto",), PUBLIC_API_LICENSE, adapter="CreditGatewayAdapter", notes="Official GraphQL endpoint verified; VETO normalization contract is ready, production reserve/entity queries are not yet activated."),
    ProviderDefinition("morpho", "Morpho", "defi_credit", IntegrationState.ADAPTER_READY, ("utilization", "rates", "collateral", "liquidations"), ("graphql",), ("crypto",), PUBLIC_API_LICENSE, adapter="CreditGatewayAdapter", required_env=("VETO_DEFI_GATEWAY_URL",)),
    ProviderDefinition(
        "fred", "Federal Reserve Economic Data", "macro", IntegrationState.IMPLEMENTED,
        ("rates", "real_yields", "dollar", "inflation", "financial_conditions"),
        ("rest",), ("macro", "rates", "fx", "commodity"), PUBLIC_API_LICENSE,
        adapter="FredAdapter", required_env=("FRED_API_KEY",),
        notes="ATLAS DGS10. The legacy fetch_fred_context collector retains its own VETO_FRED_API_KEY.",
    ),
    ProviderDefinition(
        "twelve_data", "Twelve Data", "macro", IntegrationState.IMPLEMENTED,
        ("closed_fx_bars",), ("rest",), ("fx",), PUBLIC_API_LICENSE,
        adapter="TwelveDataAdapter", required_env=("TWELVE_DATA_API_KEY",),
    ),
    ProviderDefinition(
        "bea", "Bureau of Economic Analysis", "macro", IntegrationState.IMPLEMENTED,
        ("nominal_gdp",), ("rest",), ("macro",), PUBLIC_API_LICENSE,
        adapter="BeaAdapter", required_env=("BEA_API_KEY",),
    ),
    ProviderDefinition(
        "bls", "Bureau of Labor Statistics", "macro", IntegrationState.IMPLEMENTED,
        ("consumer_prices",), ("rest",), ("macro",), PUBLIC_API_LICENSE,
        adapter="BlsAdapter", required_env=("BLS_API_KEY",),
    ),
    ProviderDefinition(
        "massive",
        "Massive",
        "licensed_market_data",
        IntegrationState.IMPLEMENTED,
        ("us_equity_snapshots", "us_index_snapshots", "provider_timestamps", "raw_lineage"),
        ("rest",),
        ("equity", "index"),
        MASSIVE_LICENSE,
        quality_tier="licensed",
        adapter="MassiveMarketDataClient",
        required_env=(
            "VETO_MASSIVE_ENABLED",
            "MASSIVE_API_KEY",
            "VETO_MASSIVE_COMMERCIAL_RIGHTS_ACKNOWLEDGED",
            "VETO_MASSIVE_REALTIME_ENTITLEMENT_ACKNOWLEDGED",
        ),
        notes="Adapter is implemented but disabled by default. Runtime activation additionally requires explicit commercial/realtime entitlement acknowledgement and ClickHouse raw retention.",
    ),
    ProviderDefinition(
        "massive_xau",
        "Massive XAU/USD",
        "licensed_gold_market_data",
        IntegrationState.IMPLEMENTED,
        ("xauusd_snapshot", "bid_ask", "provider_timestamps", "raw_lineage"),
        ("rest",),
        ("commodity",),
        MASSIVE_LICENSE,
        quality_tier="licensed",
        adapter="MassiveXauClient",
        required_env=(
            "VETO_MASSIVE_XAU_ENABLED",
            "MASSIVE_API_KEY",
            "VETO_MASSIVE_XAU_COMMERCIAL_RIGHTS_ACKNOWLEDGED",
            "VETO_MASSIVE_XAU_REALTIME_ENTITLEMENT_ACKNOWLEDGED",
        ),
        notes="Official C:XAUUSD adapter through Massive forex data. Separate entitlement gate from stocks/indices; disabled by default; ClickHouse raw retention required before activation.",
    ),
    ProviderDefinition("gold_gateway", "Licensed Gold Context Gateway", "gold", IntegrationState.ADAPTER_READY, ("gc_curve", "options", "cot", "etf_flows", "physical_demand", "central_bank_demand"), ("gateway",), ("commodity",), OPERATOR_GATEWAY_LICENSE, adapter="GoldGatewayAdapter", required_env=("VETO_GOLD_CONTEXT_URL",)),
    ProviderDefinition("onchain_gateway", "VETO On-chain Gateway", "onchain", IntegrationState.ADAPTER_READY, ("large_transfers", "stablecoins", "bridges", "dex_activity", "entity_labels"), ("rpc", "gateway"), ("crypto",), OPERATOR_GATEWAY_LICENSE, adapter="OnchainGatewayAdapter", required_env=("VETO_ONCHAIN_GATEWAY_URL",)),
    ProviderDefinition("licensed_market_data", "Institutional Market Data Adapter", "premium_market_data", IntegrationState.CONTRACT_REQUIRED, ("historical_ticks", "full_depth", "reference_data", "sla"), ("gateway",), ("crypto", "equity", "fx", "rates", "commodity"), OPERATOR_GATEWAY_LICENSE, adapter="LicensedProviderAdapter"),
    ProviderDefinition("professional_news", "Professional News Adapter", "premium_events", IntegrationState.CONTRACT_REQUIRED, ("machine_readable_news", "event_taxonomy", "low_latency"), ("gateway",), ("macro", "crypto", "equity", "fx", "commodity"), OPERATOR_GATEWAY_LICENSE, adapter="LicensedProviderAdapter"),
)


class ProviderRegistry:
    def __init__(self, definitions: Iterable[ProviderDefinition] = PROVIDERS) -> None:
        self._definitions = {row.provider_id: row for row in definitions}

    def get(self, provider_id: str) -> ProviderDefinition:
        try:
            return self._definitions[provider_id]
        except KeyError as exc:
            raise KeyError(f"Unknown provider {provider_id!r}") from exc

    def by_layer(self, layer: str) -> tuple[ProviderDefinition, ...]:
        return tuple(row for row in self._definitions.values() if row.layer == layer)

    def enabled(self, environment: dict[str, str]) -> tuple[ProviderDefinition, ...]:
        return tuple(
            row
            for row in self._definitions.values()
            if row.state in {IntegrationState.LIVE, IntegrationState.IMPLEMENTED}
            and all(_environment_requirement_satisfied(environment, name) for name in row.required_env)
        )

    def all(self) -> tuple[ProviderDefinition, ...]:
        return tuple(self._definitions.values())
