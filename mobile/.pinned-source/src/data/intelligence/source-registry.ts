export type EvidenceSourceState =
  | "ACTIVE_PUBLIC"
  | "OPT_IN_READY"
  | "ADAPTER_READY"
  | "KEY_OPTIONAL"
  | "GATEWAY_READY"
  | "NEXT"
  | "CONTRACT_REQUIRED"
  | "INFRA_REQUIRED";

export type EvidenceSource = {
  id: string;
  name: string;
  family: "MARKET" | "DERIVATIVES" | "MACRO" | "FLOWS" | "EVENTS" | "PREDICTION" | "STORAGE";
  role: string;
  state: EvidenceSourceState;
  cadence: string;
  costBand: "FREE" | "FREE KEY" | "USAGE" | "PAID" | "QUOTE";
  gate: string;
  truth: string;
};

export const EVIDENCE_SOURCES: EvidenceSource[] = [
  {
    id: "bybit-public",
    name: "Bybit Public V5",
    family: "MARKET",
    role: "Trades, L50 book, liquidation stream",
    state: "ACTIVE_PUBLIC",
    cadence: "streaming",
    costBand: "FREE",
    gate: "Direct public WebSocket",
    truth: "Primary microstructure collector in the Python intelligence worker.",
  },
  {
    id: "hyperliquid-public",
    name: "Hyperliquid Public API",
    family: "MARKET",
    role: "Mid/mark, funding, OI, volume and public account evidence",
    state: "ACTIVE_PUBLIC",
    cadence: "stream + 30s",
    costBand: "FREE",
    gate: "Direct public API",
    truth: "Observed frontend market fabric and optional public-address portfolio evidence.",
  },
  {
    id: "binance-public",
    name: "Binance Public API",
    family: "MARKET",
    role: "Independent price, spread, funding and OI context",
    state: "ACTIVE_PUBLIC",
    cadence: "5s context",
    costBand: "FREE",
    gate: "Direct public REST",
    truth:
      "Active REST context plus an opt-in raw and normalized WebSocket collector when ClickHouse is configured.",
  },
  {
    id: "okx-public",
    name: "OKX Public API",
    family: "MARKET",
    role: "Independent price, spread, funding and OI context",
    state: "ACTIVE_PUBLIC",
    cadence: "5s context",
    costBand: "FREE",
    gate: "Direct public REST",
    truth:
      "Active REST context plus an opt-in raw and normalized WebSocket collector when ClickHouse is configured.",
  },
  {
    id: "coinbase-public",
    name: "Coinbase Advanced Trade",
    family: "MARKET",
    role: "Independent spot trades, L2 book and spot confirmation",
    state: "OPT_IN_READY",
    cadence: "streaming",
    costBand: "FREE",
    gate: "ClickHouse + VETO_AUX_STREAM_VENUES",
    truth:
      "Provider-specific spot adapter is implemented; it never gets normalized as a perpetual venue.",
  },
  {
    id: "fred",
    name: "FRED",
    family: "MACRO",
    role: "Rates, dollar, yields and financial-conditions inputs",
    state: "KEY_OPTIONAL",
    cadence: "60s poll / release cadence",
    costBand: "FREE KEY",
    gate: "VETO_FRED_API_KEY",
    truth: "Adapter is implemented; evidence stays missing unless the server key is configured.",
  },
  {
    id: "coingecko",
    name: "CoinGecko",
    family: "FLOWS",
    role: "Pilot market-flow proxy",
    state: "KEY_OPTIONAL",
    cadence: "60s poll",
    costBand: "FREE KEY",
    gate: "COINGECKO_API_KEY",
    truth: "Implemented as a low-confidence proxy, not institutional flow truth.",
  },
  {
    id: "newsapi",
    name: "NewsAPI",
    family: "EVENTS",
    role: "Pilot event-risk headlines",
    state: "KEY_OPTIONAL",
    cadence: "60s poll",
    costBand: "PAID",
    gate: "NEWSAPI_KEY",
    truth: "Event-risk input only; it is not allowed to emit directional trade calls.",
  },
  {
    id: "external-gateway",
    name: "Licensed Context Gateway",
    family: "FLOWS",
    role: "Normalized positioning, flows, calendar and geopolitical evidence",
    state: "GATEWAY_READY",
    cadence: "provider-defined",
    costBand: "USAGE",
    gate: "VETO_EXTERNAL_CONTEXT_URL",
    truth: "Normalized ingestion contract is implemented; the operator chooses licensed vendors.",
  },
  {
    id: "polymarket-public",
    name: "Polymarket Public APIs",
    family: "PREDICTION",
    role: "Market-implied probabilities for explicitly mapped macro and event questions",
    state: "NEXT",
    cadence: "event-specific snapshots",
    costBand: "FREE",
    gate: "Event taxonomy + liquidity and resolution-quality filters",
    truth:
      "Public data is available without credentials, but VETO must not treat an unmapped or illiquid contract as macro truth.",
  },
  {
    id: "deribit",
    name: "Deribit Public API",
    family: "DERIVATIVES",
    role: "Options surface, skew, term structure and dealer-risk proxies",
    state: "OPT_IN_READY",
    cadence: "stream + snapshots",
    costBand: "FREE",
    gate: "ClickHouse + VETO_AUX_STREAM_VENUES",
    truth:
      "Public chain, IV, Greeks, OI, term structure and skew adapters are implemented; missing Greeks never become invented 25-delta statistics.",
  },
  {
    id: "defi-gateway",
    name: "DEX / DeFi Gateway",
    family: "FLOWS",
    role: "Pools, swaps, LP migration, stablecoins, bridges and lending stress",
    state: "ADAPTER_READY",
    cadence: "provider-defined",
    costBand: "USAGE",
    gate: "VETO_DEFI_GATEWAY_URL + rights envelope",
    truth:
      "Typed AMM and credit contracts are ready; no protocol is presented as live without configured ingestion.",
  },
  {
    id: "gold-gateway",
    name: "Gold Context Gateway",
    family: "MACRO",
    role: "GC curve, options, COT, ETF flows and physical-demand evidence",
    state: "ADAPTER_READY",
    cadence: "source-specific",
    costBand: "QUOTE",
    gate: "VETO_GOLD_CONTEXT_URL + licensed source",
    truth:
      "The gold factor engine is separate from crypto; this adapter is intentionally not labelled live.",
  },
  {
    id: "sec-etf",
    name: "SEC EDGAR + issuer files",
    family: "FLOWS",
    role: "Filings and auditable ETF context",
    state: "NEXT",
    cadence: "filing / daily",
    costBand: "FREE",
    gate: "Document and issuer normalizers",
    truth: "Useful for audit trails; not a substitute for intraday licensed ETF flow data.",
  },
  {
    id: "coinmetrics-community",
    name: "Coin Metrics Community API",
    family: "FLOWS",
    role: "Auditable network activity, supply and valuation context",
    state: "NEXT",
    cadence: "five-minute to daily",
    costBand: "FREE",
    gate: "Network-metric normalizer and historical baselines",
    truth:
      "Useful free network evidence; it is not a substitute for licensed exchange-flow or entity-labelled data.",
  },
  {
    id: "trading-economics",
    name: "Trading Economics",
    family: "EVENTS",
    role: "Economic calendar, consensus and surprise values",
    state: "CONTRACT_REQUIRED",
    cadence: "event-driven",
    costBand: "PAID",
    gate: "Commercial API plan",
    truth: "Needed before event proximity can be treated as production-grade global coverage.",
  },
  {
    id: "onchain",
    name: "Glassnode / CryptoQuant",
    family: "FLOWS",
    role: "Exchange, stablecoin, miner and on-chain flows",
    state: "CONTRACT_REQUIRED",
    cadence: "minute to daily",
    costBand: "PAID",
    gate: "Commercial API plan",
    truth: "Buy one normalized provider first; using both is unnecessary for the initial release.",
  },
  {
    id: "kaiko",
    name: "Kaiko",
    family: "MARKET",
    role: "Institutional normalized market history and reference data",
    state: "CONTRACT_REQUIRED",
    cadence: "stream + history",
    costBand: "QUOTE",
    gate: "Enterprise contract",
    truth: "An upgrade path for SLA-backed normalization, not required to validate VETO V1.",
  },
  {
    id: "ravenpack",
    name: "RavenPack",
    family: "EVENTS",
    role: "Machine-readable event and narrative impact evidence",
    state: "CONTRACT_REQUIRED",
    cadence: "streaming",
    costBand: "QUOTE",
    gate: "Enterprise contract",
    truth:
      "Institutional narrative layer; should be purchased only after admission economics validate.",
  },
  {
    id: "clickhouse",
    name: "ClickHouse Raw Store",
    family: "STORAGE",
    role: "Trades, liquidations, order books and high-frequency features",
    state: "INFRA_REQUIRED",
    cadence: "batched streaming",
    costBand: "USAGE",
    gate: "ClickHouse endpoint and credentials",
    truth:
      "The correct raw-data plane; Supabase retains identities, decisions and compact projections.",
  },
];
