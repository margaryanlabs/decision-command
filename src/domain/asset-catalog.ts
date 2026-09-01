export type AssetClass = "crypto" | "stocks" | "indices" | "commodities" | "fx" | "rates" | "rwa";
export type AssetCoverage = "LIVE_DECISION" | "MODULE_READY" | "CONTEXT_ONLY" | "RESEARCH";
export type AssetDefinition = {
  symbol: string;
  name: string;
  assetClass: AssetClass;
  coverage: AssetCoverage;
  factors: string[];
  noteEn: string;
  noteRu: string;
};
const asset = (
  symbol: string,
  name: string,
  assetClass: AssetClass,
  coverage: AssetCoverage,
  factors: string[],
  noteEn: string,
  noteRu: string,
): AssetDefinition => ({ symbol, name, assetClass, coverage, factors, noteEn, noteRu });

export const ASSET_CATALOG: AssetDefinition[] = [
  asset(
    "BTC",
    "Bitcoin",
    "crypto",
    "LIVE_DECISION",
    [
      "Market structure",
      "Spot flow",
      "Derivatives",
      "Liquidity",
      "On-chain",
      "Options",
      "Macro",
      "Kronos",
    ],
    "Full VETO decision universe.",
    "Полный decision universe VETO.",
  ),
  asset(
    "ETH",
    "Ethereum",
    "crypto",
    "LIVE_DECISION",
    [
      "Market structure",
      "Spot flow",
      "Derivatives",
      "Liquidity",
      "On-chain",
      "Options",
      "Macro",
      "Kronos",
    ],
    "Primary VETO decision universe.",
    "Основной decision universe VETO.",
  ),
  asset(
    "SOL",
    "Solana",
    "crypto",
    "LIVE_DECISION",
    [
      "Market structure",
      "Spot flow",
      "Derivatives",
      "Liquidity",
      "On-chain",
      "Ecosystem flow",
      "Macro",
      "Kronos",
    ],
    "Primary VETO decision universe.",
    "Основной decision universe VETO.",
  ),
  asset(
    "BNB",
    "BNB",
    "crypto",
    "CONTEXT_ONLY",
    ["Liquidity", "Derivatives", "Spot flow", "Exchange ecosystem", "On-chain"],
    "Liquidity and history gate must pass before VETO publishes a decision.",
    "Перед публикацией решения должны пройти проверки ликвидности и истории.",
  ),
  asset(
    "XRP",
    "XRP",
    "crypto",
    "CONTEXT_ONLY",
    ["Liquidity", "Derivatives", "Spot flow", "Event risk", "On-chain"],
    "Liquidity and history gate must pass before VETO publishes a decision.",
    "Перед публикацией решения должны пройти проверки ликвидности и истории.",
  ),
  asset(
    "AAVE",
    "Aave",
    "crypto",
    "CONTEXT_ONLY",
    ["DEX liquidity", "Lending stress", "Stablecoin flow", "CEX/DEX divergence", "On-chain"],
    "DeFi intelligence contract exists; decision admission is not active.",
    "Контур DeFi intelligence существует; admission решения ещё не активирован.",
  ),

  asset(
    "NVDA",
    "NVIDIA",
    "stocks",
    "CONTEXT_ONLY",
    ["Earnings", "Valuation", "Options", "Institutional flow", "Sector regime", "Macro"],
    "Equity module contract exists; production equity feed is not active.",
    "Контракт equity-модуля существует; production feed акций ещё не активен.",
  ),
  asset(
    "AAPL",
    "Apple",
    "stocks",
    "CONTEXT_ONLY",
    ["Earnings", "Valuation", "Options", "Institutional flow", "Sector regime", "Macro"],
    "Equity module contract exists; production equity feed is not active.",
    "Контракт equity-модуля существует; production feed акций ещё не активен.",
  ),
  asset(
    "MSFT",
    "Microsoft",
    "stocks",
    "CONTEXT_ONLY",
    ["Earnings", "Valuation", "Options", "Institutional flow", "Sector regime", "Macro"],
    "Equity module contract exists; production equity feed is not active.",
    "Контракт equity-модуля существует; production feed акций ещё не активен.",
  ),
  asset(
    "AMZN",
    "Amazon",
    "stocks",
    "CONTEXT_ONLY",
    ["Earnings", "Valuation", "Options", "Consumer regime", "Institutional flow", "Macro"],
    "Equity module contract exists; production equity feed is not active.",
    "Контракт equity-модуля существует; production feed акций ещё не активен.",
  ),
  asset(
    "META",
    "Meta",
    "stocks",
    "CONTEXT_ONLY",
    ["Earnings", "Valuation", "Options", "Ad cycle", "Institutional flow", "Macro"],
    "Equity module contract exists; production equity feed is not active.",
    "Контракт equity-модуля существует; production feed акций ещё не активен.",
  ),
  asset(
    "GOOGL",
    "Alphabet",
    "stocks",
    "CONTEXT_ONLY",
    ["Earnings", "Valuation", "Options", "Ad cycle", "Institutional flow", "Macro"],
    "Equity module contract exists; production equity feed is not active.",
    "Контракт equity-модуля существует; production feed акций ещё не активен.",
  ),

  asset(
    "SPX",
    "S&P 500",
    "indices",
    "CONTEXT_ONLY",
    ["Breadth", "Sector leadership", "Volatility", "Rates", "Credit", "Liquidity", "Macro"],
    "Cross-asset context exists; index decision feed is not active.",
    "Cross-asset контекст есть; decision feed индекса ещё не активирован.",
  ),
  asset(
    "NDX",
    "Nasdaq 100",
    "indices",
    "CONTEXT_ONLY",
    ["Breadth", "Tech leadership", "Volatility", "Rates", "Liquidity", "Macro"],
    "Cross-asset context exists; index decision feed is not active.",
    "Cross-asset контекст есть; decision feed индекса ещё не активирован.",
  ),
  asset(
    "DAX",
    "DAX",
    "indices",
    "RESEARCH",
    ["Breadth", "Rates", "EUR", "European growth", "Sector leadership"],
    "Market-data integration is queued.",
    "Интеграция market data находится в очереди.",
  ),
  asset(
    "N225",
    "Nikkei 225",
    "indices",
    "RESEARCH",
    ["Breadth", "JPY", "Rates", "Export cycle", "Macro"],
    "Market-data integration is queued.",
    "Интеграция market data находится в очереди.",
  ),

  asset(
    "XAU",
    "Gold",
    "commodities",
    "MODULE_READY",
    [
      "Real yields",
      "USD",
      "ETF flows",
      "COT positioning",
      "Options",
      "Curve",
      "Event risk",
      "Liquidity",
    ],
    "Dedicated gold factor model exists; licensed production feed is required.",
    "Отдельная gold-factor модель готова; требуется licensed production feed.",
  ),
  asset(
    "XAG",
    "Silver",
    "commodities",
    "CONTEXT_ONLY",
    ["Gold beta", "Industrial demand", "USD", "Rates", "Positioning", "Liquidity"],
    "Commodity decision feed is not active.",
    "Commodity decision feed ещё не активирован.",
  ),
  asset(
    "WTI",
    "WTI Crude Oil",
    "commodities",
    "CONTEXT_ONLY",
    ["Curve", "Inventories", "OPEC supply", "Demand", "USD", "Geopolitics", "Positioning"],
    "Oil module contract exists; decision admission is context-only.",
    "Контракт oil-модуля существует; admission пока context-only.",
  ),
  asset(
    "COPPER",
    "Copper",
    "commodities",
    "CONTEXT_ONLY",
    ["China growth", "Inventories", "USD", "Industrial cycle", "Positioning"],
    "Industrial-metals context exists; decision feed is not active.",
    "Контекст industrial metals есть; decision feed ещё не активирован.",
  ),

  asset(
    "EURUSD",
    "EUR / USD",
    "fx",
    "CONTEXT_ONLY",
    [
      "Rate differential",
      "ECB",
      "Fed",
      "Inflation",
      "Growth",
      "Carry",
      "Positioning",
      "USD liquidity",
    ],
    "FX module contract exists; macro context is available before decision activation.",
    "Контракт FX-модуля существует; macro context доступен до активации решений.",
  ),
  asset(
    "USDJPY",
    "USD / JPY",
    "fx",
    "CONTEXT_ONLY",
    ["Rate differential", "BoJ", "Fed", "Carry", "Volatility", "Intervention risk"],
    "FX module contract exists; macro context is available before decision activation.",
    "Контракт FX-модуля существует; macro context доступен до активации решений.",
  ),
  asset(
    "GBPUSD",
    "GBP / USD",
    "fx",
    "RESEARCH",
    ["Rate differential", "BoE", "Fed", "Inflation", "Growth", "Positioning"],
    "FX feed integration is queued.",
    "Интеграция FX feed находится в очереди.",
  ),

  asset(
    "US2Y",
    "US Treasury 2Y",
    "rates",
    "CONTEXT_ONLY",
    ["Fed path", "Inflation", "Growth", "Liquidity", "Curve", "Positioning"],
    "Rates context is available through the macro layer; standalone admission is not active.",
    "Контекст ставок доступен через macro layer; отдельный admission ещё не активирован.",
  ),
  asset(
    "US10Y",
    "US Treasury 10Y",
    "rates",
    "CONTEXT_ONLY",
    ["Growth", "Inflation", "Term premium", "Fed path", "Liquidity", "Curve", "Positioning"],
    "Rates context is available through the macro layer; standalone admission is not active.",
    "Контекст ставок доступен через macro layer; отдельный admission ещё не активирован.",
  ),
  asset(
    "US30Y",
    "US Treasury 30Y",
    "rates",
    "RESEARCH",
    ["Term premium", "Inflation", "Supply", "Curve", "Positioning"],
    "Curve-intelligence expansion is queued.",
    "Расширение curve intelligence находится в очереди.",
  ),

  asset(
    "TBILL-RWA",
    "Tokenized Treasuries",
    "rwa",
    "RESEARCH",
    [
      "Underlying quality",
      "Reserve proof",
      "Custodian",
      "Liquidity",
      "Yield",
      "Redemption",
      "Legal clarity",
    ],
    "RWA risk/quality framework only. VETO does not claim execution or custody.",
    "Только RWA risk/quality framework. VETO не заявляет execution или custody.",
  ),
  asset(
    "GOLD-RWA",
    "Tokenized Gold",
    "rwa",
    "RESEARCH",
    ["Reserve proof", "Custodian", "Redemption", "Spread", "Liquidity", "Legal clarity"],
    "Reserve and redemption verification is required before a VETO quality assessment.",
    "До VETO quality assessment нужна проверка резервов и redemption.",
  ),
  asset(
    "RE-CREDIT",
    "Private Credit / Real Estate",
    "rwa",
    "RESEARCH",
    [
      "Legal structure",
      "Counterparty",
      "Collateral",
      "Cash flow",
      "Liquidity",
      "Valuation",
      "Redemption",
    ],
    "Legal, liquidity and counterparty evidence must be source-verified before scoring.",
    "Legal, liquidity и counterparty evidence должны быть проверены по источникам до scoring.",
  ),
  asset(
    "TSLA",
    "Tesla",
    "stocks",
    "CONTEXT_ONLY",
    ["Earnings", "Deliveries", "Valuation", "Options", "Sector regime", "Macro"],
    "Equity evidence is required before decision activation.",
    "Решение будет доступно после подключения данных по акциям.",
  ),
  asset(
    "BRENT",
    "Brent Crude Oil",
    "commodities",
    "CONTEXT_ONLY",
    ["Curve", "Inventories", "Supply", "Demand", "Geopolitics"],
    "Energy evidence is required before decision activation.",
    "Решение будет доступно после подключения данных по энергетике.",
  ),
];
export const ASSETS = Object.fromEntries(ASSET_CATALOG.map((item) => [item.symbol, item]));
export const DECISION_SYMBOLS = ASSET_CATALOG.filter(
  (item) => item.coverage === "LIVE_DECISION",
).map((item) => item.symbol);
export const ASSET_CLASSES: { id: AssetClass; en: string; ru: string }[] = [
  { id: "crypto", en: "Crypto", ru: "Крипто" },
  { id: "stocks", en: "Equities", ru: "Акции" },
  { id: "indices", en: "Indices", ru: "Индексы" },
  { id: "commodities", en: "Commodities", ru: "Товары" },
  { id: "fx", en: "Currencies", ru: "Валюты" },
  { id: "rates", en: "Rates", ru: "Ставки" },
  { id: "rwa", en: "RWA", ru: "RWA" },
];
export function normalizeAssetSymbol(input: string): string {
  const upper = input.trim().toUpperCase();
  if (ASSETS[upper]) return upper;
  const direct = upper.replaceAll("/", "");
  if (ASSETS[direct]) return direct;
  const base = upper.replace(/[-_/]?(USDT|USDC|USD|PERP)$/, "");
  return ASSETS[base] ? base : upper;
}
export function coverageLabel(coverage: AssetCoverage, ru: boolean): string {
  if (coverage === "LIVE_DECISION") return ru ? "Ожидание данных" : "Awaiting evidence";
  if (coverage === "MODULE_READY") return ru ? "Ожидание источника" : "Awaiting source";
  if (coverage === "CONTEXT_ONLY") return ru ? "Обзор рынка" : "Context only";
  return ru ? "В исследовании" : "In research";
}
