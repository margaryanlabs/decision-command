/** Market discovery is not price validation. Only exchange-reported coins
 * enter the selectable chart catalog; unsupported global tokens stay out. */
export type VetoMarket = {
  // coin is the exact Hyperliquid candleSnapshot identity (e.g. BTC, @107,
  // xyz:NVDA). Never collapse two venues or market types into one ticker.
  coin: string;
  base: string;
  quote: string;
  kind: "perp" | "spot";
  venue: "Hyperliquid" | "Binance";
  binanceMarket?: "spot" | "usdm";
  binanceSymbol?: string;
  label: string;
  /** Optional exchange-provided precision, presentation only. */
  tickSize?:string;
  szDecimals?:number;
  // For HIP-3 this is the deployer-owned perpetual DEX namespace, not a
  // traditional securities exchange. Undefined for native perps and spot.
  dex?: string;
  // Research/discovery classification ONLY: not ownership of the underlying,
  // not proof of oracle quality, and not eligibility for a paper strategy.
  assetClass?: "crypto" | "equity" | "index" | "commodity" | "hip3";
};

const marketCoinPattern = /^(?:[A-Za-z0-9][A-Za-z0-9_.:-]{0,49}|@[0-9]{1,6}|PURR\/USDC)$/;
export function isChartMarketCoin(value: unknown): value is string {
  return typeof value === "string" &&
    value.length <= 50 && marketCoinPattern.test(value) &&
    !value.includes("..") && !value.includes("::");
}
const safeTicker = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,49}$/.test(value);

export const FALLBACK_MARKETS: VetoMarket[] = [
  { coin: "BTC", base: "BTC", quote: "USD", kind: "perp", venue: "Hyperliquid", label: "Bitcoin" },
  { coin: "ETH", base: "ETH", quote: "USD", kind: "perp", venue: "Hyperliquid", label: "Ethereum" },
  { coin: "SOL", base: "SOL", quote: "USD", kind: "perp", venue: "Hyperliquid", label: "Solana" },
];


const safeDexName = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z][A-Za-z0-9_-]{0,24}$/.test(value);

/** The official perpDexs feed contains null for the native DEX. Never infer
 * HIP-3 DEX names from an asset search query or user-controlled URL. */
export function parsePerpDexNames(payload: unknown): string[] {
  if (!Array.isArray(payload)) return [];
  const names: string[] = [];
  const seen = new Set<string>();
  for (const row of payload) {
    if (!row || typeof row !== "object" || Array.isArray(row)) continue;
    const name = (row as { name?: unknown }).name;
    if (!safeDexName(name) || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
    // Avoid an uncontrolled request fan-out if the remote catalog grows.
    if (names.length >= 24) break;
  }
  return names;
}

const equityLinked = new Set([
  "AAPL", "NVDA", "AMD", "MSFT", "GOOGL", "GOOG", "META", "AMZN",
  "TSLA", "COIN", "MSTR", "HOOD", "PLTR", "MU", "SNDK", "TSM",
  "NFLX", "UBER", "SHOP", "SOXL", "QQQ", "SPY",
]);
const indexLinked = new Set([
  "SP500", "US500", "US30", "NAS100", "NDX", "DAX", "NIKKEI", "JP225", "XYZ100",
]);
const commodityLinked = new Set([
  "GOLD", "SILVER", "BRENTOIL", "CL", "WTI", "XAU", "XAG", "COPPER", "NATGAS",
]);

function classifyHip3(base: string): NonNullable<VetoMarket["assetClass"]> {
  const ticker = base.toUpperCase();
  if (equityLinked.has(ticker)) return "equity";
  if (indexLinked.has(ticker)) return "index";
  if (commodityLinked.has(ticker)) return "commodity";
  // A generic builder asset MUST NOT be guessed to be an equity.
  return "hip3";
}

export function parsePerpMarkets(payload: unknown, dex = ""): VetoMarket[] {
  if (dex && !safeDexName(dex)) return [];
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return [];
  const universe = (payload as { universe?: unknown }).universe;
  if (!Array.isArray(universe)) return [];
  const markets: VetoMarket[] = [];
  const seen = new Set<string>();
  for (const raw of universe) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as { name?: unknown; isDelisted?: unknown;szDecimals?:unknown };
    if (typeof row.name !== "string" || row.isDelisted === true) continue;
    const prefix = dex ? dex + ":" : "";
    // HIP-3 metadata may already return prefixed names; never double-prefix
    // or accept a coin belonging to a different builder DEX.
    if (dex && row.name.includes(":") && !row.name.startsWith(prefix)) continue;
    const base = dex && row.name.startsWith(prefix)
      ? row.name.slice(prefix.length) : row.name;
    if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/.test(base) ||
        base.includes("..") || !isChartMarketCoin(prefix + base)) continue;
    const coin = prefix + base;
    if (seen.has(coin)) continue;
    seen.add(coin);
    markets.push({
      coin, base, quote: "USD",
      kind: "perp", venue: "Hyperliquid",
      ...(typeof row.szDecimals==="number"&&Number.isInteger(row.szDecimals)&&row.szDecimals>=0&&row.szDecimals<=6?{szDecimals:row.szDecimals}:{}),
      ...(dex ? { dex, assetClass: classifyHip3(base) } as const : { assetClass: "crypto" } as const),
      label: dex
        ? base + " · HIP-3 " + dex
        : ({ BTC: "Bitcoin", ETH: "Ethereum", SOL: "Solana" } as Record<string, string>)[base] ?? base,
    });
  }
  return markets;
}

export function parseSpotMarkets(payload: unknown): VetoMarket[] {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return [];
  const data = payload as { universe?: unknown; tokens?: unknown };
  if (!Array.isArray(data.universe) || !Array.isArray(data.tokens)) return [];
  const tokens = new Map<number, string>();
  const sizes = new Map<number,number>();
  for (const token of data.tokens) {
    if (!token || typeof token !== "object") continue;
    const t = token as { index?: unknown; name?: unknown;szDecimals?:unknown };
    if (typeof t.index === "number" && Number.isSafeInteger(t.index) && safeTicker(t.name)){
      tokens.set(t.index, t.name);
      if(typeof t.szDecimals==="number"&&Number.isInteger(t.szDecimals)&&t.szDecimals>=0&&t.szDecimals<=8)sizes.set(t.index,t.szDecimals);
    }
  }
  const seen = new Set<string>();
  const markets: VetoMarket[] = [];
  for (const raw of data.universe) {
    if (!raw || typeof raw !== "object") continue;
    const pair = raw as { index?: unknown; tokens?: unknown; isDelisted?: unknown };
    if (pair.isDelisted === true || typeof pair.index !== "number" ||
        !Number.isSafeInteger(pair.index) || pair.index < 0 || pair.index > 999999 ||
        !Array.isArray(pair.tokens) || pair.tokens.length !== 2) continue;
    const base = tokens.get(pair.tokens[0]), quote = tokens.get(pair.tokens[1]);
    if (!base || !quote) continue;
    // Hyperliquid API spot candleSnapshot uses PURR/USDC for the genesis
    // pair, and @<spot universe index> for all remaining spot pairs.
    const coin = pair.index === 0 && base === "PURR" && quote === "USDC"
      ? "PURR/USDC" : "@" + pair.index;
    if (!isChartMarketCoin(coin) || seen.has(coin)) continue;
    seen.add(coin);
    markets.push({ coin, base, quote, kind: "spot", venue: "Hyperliquid",
      label: base + " / " + quote,
      ...(sizes.has(pair.tokens[0])?{szDecimals:sizes.get(pair.tokens[0])!}:{}) });
  }
  return markets;
}

export function combineMarkets(...groups: readonly VetoMarket[][]): VetoMarket[] {
  const selected = new Map<string, VetoMarket>();
  for (const group of groups) for (const m of group)
    if (isChartMarketCoin(m.coin) && !selected.has(m.coin)) selected.set(m.coin, m);
  return Array.from(selected.values());
}

/** Display-only name hints for recognized instruments. Never expand the catalog or
 * infer an ownership right from the underlying of a builder perpetual. */
const CRYPTO_DISPLAY_NAMES: Readonly<Record<string,string>> = {
 BTC:"Bitcoin", ETH:"Ethereum", SOL:"Solana", BNB:"BNB", XRP:"XRP", ADA:"Cardano",
 DOGE:"Dogecoin", AVAX:"Avalanche", DOT:"Polkadot", LINK:"Chainlink", LTC:"Litecoin",
 BCH:"Bitcoin Cash", TON:"Toncoin", TRX:"TRON", HYPE:"Hyperliquid", SUI:"Sui",
 UNI:"Uniswap", AAVE:"Aave", XLM:"Stellar", ATOM:"Cosmos", NEAR:"NEAR Protocol",
 ARB:"Arbitrum", OP:"Optimism", USDC:"USD Coin", USDT:"Tether", SHIB:"Shiba Inu",
 PEPE:"Pepe", WBTC:"Wrapped Bitcoin", ETC:"Ethereum Classic", FIL:"Filecoin"
};
const EQUITY_DISPLAY_NAMES: Readonly<Record<string,string>> = {
 AAPL:"Apple", NVDA:"NVIDIA", AMD:"Advanced Micro Devices", MSFT:"Microsoft",
 GOOGL:"Alphabet Class A", GOOG:"Alphabet Class C", META:"Meta Platforms",
 AMZN:"Amazon", TSLA:"Tesla", COIN:"Coinbase", MSTR:"Strategy", HOOD:"Robinhood",
 PLTR:"Palantir", MU:"Micron Technology", SNDK:"SanDisk", TSM:"Taiwan Semiconductor",
 NFLX:"Netflix", UBER:"Uber Technologies", SHOP:"Shopify", QQQ:"Invesco QQQ",
 SPY:"SPDR S&P 500 ETF", SOXL:"Direxion Daily Semiconductor Bull 3X"
};
export function marketDisplayName(market:VetoMarket):string {
 const key=market.base.toUpperCase();
 const known=market.dex?(market.assetClass==="equity"?EQUITY_DISPLAY_NAMES[key]:undefined):CRYPTO_DISPLAY_NAMES[key];
 return known??market.label;
}

/** Common issuer and instrument-name aliases. Matching is still restricted
 * to exchange-confirmed listings; this never invents a security or price. */
const MARKET_QUERY_ALIASES: Readonly<Record<string,string>> = {
  apple:"aapl",appl:"aapl",appleinc:"aapl",эппл:"aapl",эпл:"aapl",аппл:"aapl",
  microsoft:"msft",microsoftcorp:"msft",майкрософт:"msft",
  nvidia:"nvda",нвидиа:"nvda",энвидиа:"nvda",
  tesla:"tsla",тесла:"tsla",
  amazon:"amzn",амазон:"amzn",
  google:"googl",alphabet:"googl",гугл:"googl",
  meta:"meta",facebook:"meta",фейсбук:"meta",
  // Do not redirect GOLD/SILVER to XAU/XAG: exchange-listed names may differ.
  золото:"gold",серебро:"silver",
};
export function normalizeMarketSearchQuery(query:string):string {
  const trimmed=query.trim().toLocaleLowerCase().slice(0,80);
  const compact=trimmed.replace(/[\s.,_-]+/g,"");
  return Object.prototype.hasOwnProperty.call(MARKET_QUERY_ALIASES,compact)?MARKET_QUERY_ALIASES[compact]!:trimmed;
}

/** Resolve only catalog members. Multi-token searches distinguish venue,
 * instrument type, issuer and pair without collapsing canonical IDs. */
export function searchMarkets(markets: readonly VetoMarket[], query: string,
  kind: "all" | "perp" | "spot" = "all", max = 80): VetoMarket[] {
  const needle=normalizeMarketSearchQuery(query);
  const eligible=markets.filter(m=>kind==="all"||m.kind===kind);
  if(!needle)return eligible.slice(0,max);
  const compact=(s:string)=>s.toLocaleLowerCase().replace(/[\s/_.:-]+/g,"");
  const tokens=needle.split(/[\s/]+/).filter(Boolean).map(normalizeMarketSearchQuery);
  const rank=(m:VetoMarket):number=>{
    const base=m.base.toLowerCase(),coin=m.coin.toLowerCase(),pair=compact(m.base+m.quote);
    if(coin===needle)return 0;
    if(base===needle)return 1;
    if(pair===compact(needle))return 2;
    const fields=[m.coin,m.base,m.quote,m.label,marketDisplayName(m),m.binanceSymbol??"",m.dex??""].map(x=>x.toLocaleLowerCase());
    const categories=[m.kind,m.venue,m.binanceMarket??"",m.assetClass??"",...(m.kind==="perp"?["perpetual","futures","бессрочный"]:["spot","спот"]),...(m.dex?["hip-3","hip3"]:[])].map(x=>x.toLocaleLowerCase());
    const matches=(token:string)=>fields.some(x=>x.includes(token))||categories.includes(token);
    if(base.startsWith(needle))return 3;
    if(m.label.toLowerCase().startsWith(needle))return 4;
    if(matches(needle))return 5;
    if(tokens.length>1&&tokens.every(token=>matches(token)||pair.includes(compact(token))))return 6;
    return Infinity;
  };
  return eligible.map(m=>({m,rank:rank(m)})).filter(x=>Number.isFinite(x.rank))
    .sort((a,b)=>a.rank-b.rank||a.m.base.localeCompare(b.m.base)||a.m.coin.localeCompare(b.m.coin))
    .slice(0,max).map(x=>x.m);
}

/** Rank the full available set *before* limiting the visible picker rows.
 * Otherwise a favorite beyond the first 100 exchange symbols disappears
 * until its name is manually searched. Search relevance takes precedence
 * when a query is present; favorites do not hide exact ticker matches.
 */
export function selectMarketPickerResults(
  markets: readonly VetoMarket[],
  query: string,
  kind: "all" | "perp" | "spot",
  favorites: readonly string[],
  recent: readonly string[],
  max = 100,
): { results: VetoMarket[]; total: number } {
  const matched = searchMarkets(markets, query, kind, markets.length);
  if (!query.trim()) {
    const rank = (market: VetoMarket): number => {
      const favorite = favorites.indexOf(market.coin);
      if (favorite >= 0) return favorite;
      const previous = recent.indexOf(market.coin);
      return previous >= 0 ? 100 + previous : 1000;
    };
    // Stable JS sorting preserves provider order within the same rank.
    matched.sort((a, b) => rank(a) - rank(b));
  }
  return { results: matched.slice(0, max), total: matched.length };
}

/** Identify a selected pair only when its actual catalog source succeeded.
 * A restored @spot-id must never be labeled as a USD perpetual simply
 * because its metadata request failed or is still loading.
 */
export function resolveVerifiedSelectedMarket(
  coin: string,
  markets: readonly VetoMarket[],
  perpOk: boolean,
  spotOk: boolean,
  binanceSpotOk = false,
  binanceUsdmOk = false,
): VetoMarket | null {
  if (!isChartMarketCoin(coin)) return null;
  const match = markets.find(m => m.coin === coin);
  if (!match) return null;
  if (match.venue === "Binance") {
    // Never treat the Hyperliquid metadata state as validation for Binance.
    const expected = match.binanceMarket === "spot"
      ? "BINANCE:SPOT:" : match.binanceMarket === "usdm" ? "BINANCE:USDM:" : null;
    if (!expected || !match.binanceSymbol || match.coin !== expected + match.binanceSymbol)
      return null;
    return (match.binanceMarket === "spot" ? binanceSpotOk : binanceUsdmOk) ? match : null;
  }
  return (match.kind === "perp" ? perpOk : spotOk) ? match : null;
}
