export type ImplementationState =
  | "OBSERVED"
  | "LIVE_CODE"
  | "IMPLEMENTED"
  | "OPT_IN_READY"
  | "ADAPTER_READY"
  | "KEY_REQUIRED"
  | "CONTRACT_REQUIRED"
  | "INFRA_REQUIRED"
  | "STAGED";

export type PipelineLayer = {
  id: string;
  label: string;
  shortLabel: string;
  state: ImplementationState;
  summary: string;
  evidence: string;
};

export const PIPELINE_LAYERS: PipelineLayer[] = [
  {
    id: "collection",
    label: "Data collection",
    shortLabel: "COLLECT",
    state: "LIVE_CODE",
    summary: "Provider-owned REST and WebSocket adapters with reconnect and recovery boundaries.",
    evidence: "Bybit primary + five opt-in public stream adapters",
  },
  {
    id: "raw",
    label: "Raw observations",
    shortLabel: "RAW",
    state: "INFRA_REQUIRED",
    summary: "Immutable provider payloads stay outside the transactional decision plane.",
    evidence: "ClickHouse tables, TTL policy and object-reference contract",
  },
  {
    id: "normalization",
    label: "Normalization",
    shortLabel: "NORMALIZE",
    state: "IMPLEMENTED",
    summary: "Symbols, units, contracts, clocks and sequences become canonical observations.",
    evidence: "Duplicate, gap, stale, drift and out-of-order detection",
  },
  {
    id: "features",
    label: "Feature store",
    shortLabel: "FEATURES",
    state: "IMPLEMENTED",
    summary: "Versioned price, liquidity, flow, derivatives and options calculations.",
    evidence: "Value + lookback + input lineage + calculation version + quality",
  },
  {
    id: "regimes",
    label: "Regime engine",
    shortLabel: "REGIME",
    state: "IMPLEMENTED",
    summary: "Probabilistic market and cross-asset capital state classification.",
    evidence: "Confidence describes evidence strength, never profit probability",
  },
  {
    id: "decision",
    label: "Decision engine",
    shortLabel: "DECIDE",
    state: "IMPLEMENTED",
    summary: "ENTER, WAIT, REDUCE, EXIT, VETO or unavailable — with deterministic factors.",
    evidence: "Structured object, decomposition, counter-evidence and expiry",
  },
  {
    id: "outcomes",
    label: "Outcome engine",
    shortLabel: "OUTCOME",
    state: "IMPLEMENTED",
    summary: "Durable horizon jobs measure the path after every decision.",
    evidence: "5m / 15m / 1h / 4h / 24h MFE, MAE and counterfactuals",
  },
  {
    id: "dataset",
    label: "Proprietary dataset",
    shortLabel: "DATASET",
    state: "IMPLEMENTED",
    summary: "Context → decision → action → outcome → failure → correction.",
    evidence: "Consent-separated records and non-identifying flywheel counters",
  },
];

export type NetworkProvider = {
  id: string;
  provider: string;
  domain: string;
  state: ImplementationState;
  transport: string;
  coverage: string;
  quality: string;
  rights: string;
};

export const NETWORK_PROVIDERS: NetworkProvider[] = [
  {
    id: "bybit",
    provider: "Bybit",
    domain: "CEX derivatives",
    state: "LIVE_CODE",
    transport: "WS + REST",
    coverage: "Trades · L50 book · liquidations · funding · OI",
    quality: "Sequence + freshness + reconnect",
    rights: "Provider terms review",
  },
  {
    id: "binance",
    provider: "Binance",
    domain: "CEX spot / perp",
    state: "OPT_IN_READY",
    transport: "WS + REST history",
    coverage: "Trades · book · mark · funding · OI · OHLCV",
    quality: "Canonical sequence monitoring",
    rights: "Provider terms review",
  },
  {
    id: "okx",
    provider: "OKX",
    domain: "CEX spot / swap",
    state: "OPT_IN_READY",
    transport: "WS + REST",
    coverage: "Trades · book · mark · funding · OI",
    quality: "Checksum boundary retained",
    rights: "Provider terms review",
  },
  {
    id: "coinbase",
    provider: "Coinbase",
    domain: "CEX spot",
    state: "OPT_IN_READY",
    transport: "WS + REST",
    coverage: "Market trades · level2 · best bid/ask",
    quality: "Product sequence + freshness",
    rights: "Provider terms review",
  },
  {
    id: "deribit",
    provider: "Deribit",
    domain: "Options / futures",
    state: "OPT_IN_READY",
    transport: "WS + REST",
    coverage: "Chain · IV · Greeks · OI · term structure · skew",
    quality: "No synthetic 25Δ when Greeks are absent",
    rights: "Provider terms review",
  },
  {
    id: "hyperliquid",
    provider: "Hyperliquid",
    domain: "Perp DEX",
    state: "OPT_IN_READY",
    transport: "WS + public API",
    coverage: "Book · trades · funding · OI · fills",
    quality: "Separate on-chain venue evidence",
    rights: "Public API terms review",
  },
  {
    id: "defi-gateway",
    provider: "DEX / DeFi Gateway",
    domain: "AMM + credit",
    state: "ADAPTER_READY",
    transport: "Licensed HTTPS gateway",
    coverage: "Pools · swaps · LP migration · lending stress · stablecoins",
    quality: "Source confidence and as-of required",
    rights: "Explicit rights envelope required",
  },
  {
    id: "aave",
    provider: "Aave",
    domain: "DeFi credit",
    state: "ADAPTER_READY",
    transport: "GraphQL contract",
    coverage: "Utilization · rates · collateral · liquidation proximity",
    quality: "Protocol-native values; no entity guessing",
    rights: "Public API terms review",
  },
  {
    id: "fred",
    provider: "FRED",
    domain: "Macro / rates",
    state: "KEY_REQUIRED",
    transport: "Release-aware REST",
    coverage: "UST yields · real yields · USD · liquidity proxies",
    quality: "Publication time and series frequency retained",
    rights: "Free key + series metadata",
  },
  {
    id: "gold-gateway",
    provider: "Gold Data Gateway",
    domain: "XAU / macro",
    state: "ADAPTER_READY",
    transport: "Licensed HTTPS gateway",
    coverage: "XAU · curve · COT · ETF flows · IV · skew",
    quality: "Separate gold factor model",
    rights: "Licensed source required",
  },
  {
    id: "onchain-gateway",
    provider: "On-chain Gateway",
    domain: "BTC / ETH / SOL",
    state: "ADAPTER_READY",
    transport: "Licensed HTTPS gateway",
    coverage: "Transfers · bridges · DEX · stablecoins · entity hypotheses",
    quality: "Label source, confidence and verification required",
    rights: "No unlabeled-address redistribution",
  },
  {
    id: "premium-market",
    provider: "Institutional Market Gateway",
    domain: "Tick / book history",
    state: "CONTRACT_REQUIRED",
    transport: "Replaceable adapter",
    coverage: "SLA feeds · deep history · reference data",
    quality: "Provider-specific quality contract",
    rights: "Commercial license required",
  },
];

export type AssetModule = {
  id: string;
  label: string;
  className: string;
  state: ImplementationState;
  role: string;
  evidence: string[];
};

export const ASSET_MODULES: AssetModule[] = [
  {
    id: "crypto-core",
    label: "BTC · ETH · SOL",
    className: "CRYPTO CORE",
    state: "LIVE_CODE",
    role: "Core production decision tier",
    evidence: ["CEX + perp DEX", "Spot/perp divergence", "Funding, OI, flow and liquidity"],
  },
  {
    id: "gold",
    label: "XAU / Gold",
    className: "CROSS-ASSET",
    state: "ADAPTER_READY",
    role: "Independent monetary and macro factor model",
    evidence: [
      "Real-yield and USD impulse",
      "COT / ETF / curve",
      "Options, event and liquidity decomposition",
    ],
  },
  {
    id: "defi",
    label: "DEX · DeFi · Stablecoins",
    className: "ON-CHAIN LIQUIDITY",
    state: "ADAPTER_READY",
    role: "Capital rotation, AMM liquidity and credit stress",
    evidence: [
      "CEX ↔ DEX divergence",
      "LP migration and slippage",
      "Lending and stablecoin intelligence",
    ],
  },
  {
    id: "liquid-alt",
    label: "Liquid crypto expansion",
    className: "LIQUIDITY-GATED",
    state: "LIVE_CODE",
    role: "Expanded production decision tier · BNB · XRP · DOGE · AVAX · LINK · SUI · AAVE",
    evidence: ["Live VETO Core decisions", "Kronos multimodel coverage", "Liquidity and evidence quality gates"],
  },
  {
    id: "macro",
    label: "Nasdaq · S&P · DXY · US rates",
    className: "CAPITAL CONTEXT",
    state: "KEY_REQUIRED",
    role: "Global risk appetite and liquidity context",
    evidence: [
      "Frequency-aware macro snapshots",
      "Capital regime evidence",
      "No tick/monthly frequency mixing",
    ],
  },
  {
    id: "future",
    label: "Equities · FX · Oil · Silver · Copper",
    className: "MODULE CONTRACTS",
    state: "STAGED",
    role: "Future asset modules — deliberately not shallow coverage",
    evidence: [
      "Shared Data and Outcome Core",
      "Asset-specific features",
      "Independent model governance",
    ],
  },
];

export const DECISION_FACTORS = [
  { label: "Structure", score: 14, tone: "pos" as const },
  { label: "Liquidity", score: 8, tone: "pos" as const },
  { label: "Spot confirmation", score: 11, tone: "pos" as const },
  { label: "Derivatives", score: 6, tone: "pos" as const },
  { label: "Macro", score: -7, tone: "warn" as const },
  { label: "Crowding", score: -15, tone: "neg" as const },
  { label: "Event risk", score: -9, tone: "neg" as const },
  { label: "Execution", score: -3, tone: "warn" as const },
];

export const OUTCOME_HORIZONS = ["5m", "15m", "1h", "4h", "24h"];

export type CatalogRow = {
  component_id: string;
  component_name: string;
  layer: string;
  implementation_state: string;
  capabilities: string[];
  data_rights_status: string;
  truth: string;
  updated_at: string;
};

export type FlywheelStatus = {
  decision_records: number;
  outcome_records: number;
  counterfactual_records: number;
  override_records: number;
  correction_records: number;
  last_decision_at: string | null;
  last_outcome_at: string | null;
  updated_at: string;
};
