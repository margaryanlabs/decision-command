/** Market discovery is not price validation. Only exchange-reported coins
 * enter the selectable chart catalog; unsupported global tokens stay out. */
export type VetoMarket = {
  coin: string;
  base: string;
  quote: string;
  kind: "perp" | "spot";
  venue: "Hyperliquid";
  label: string;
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

export function parsePerpMarkets(payload: unknown): VetoMarket[] {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return [];
  const universe = (payload as { universe?: unknown }).universe;
  if (!Array.isArray(universe)) return [];
  const markets: VetoMarket[] = [];
  const seen = new Set<string>();
  for (const raw of universe) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as { name?: unknown; isDelisted?: unknown };
    if (!isChartMarketCoin(row.name) || row.isDelisted === true || seen.has(row.name)) continue;
    seen.add(row.name);
    markets.push({
      coin: row.name, base: row.name, quote: "USD",
      kind: "perp", venue: "Hyperliquid",
      label: ({ BTC: "Bitcoin", ETH: "Ethereum", SOL: "Solana" } as Record<string, string>)[row.name] ?? row.name,
    });
  }
  return markets;
}

export function parseSpotMarkets(payload: unknown): VetoMarket[] {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return [];
  const data = payload as { universe?: unknown; tokens?: unknown };
  if (!Array.isArray(data.universe) || !Array.isArray(data.tokens)) return [];
  const tokens = new Map<number, string>();
  for (const token of data.tokens) {
    if (!token || typeof token !== "object") continue;
    const t = token as { index?: unknown; name?: unknown };
    if (typeof t.index === "number" && Number.isSafeInteger(t.index) && safeTicker(t.name))
      tokens.set(t.index, t.name);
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
      label: base + " / " + quote });
  }
  return markets;
}

export function combineMarkets(...groups: readonly VetoMarket[][]): VetoMarket[] {
  const selected = new Map<string, VetoMarket>();
  for (const group of groups) for (const m of group)
    if (isChartMarketCoin(m.coin) && !selected.has(m.coin)) selected.set(m.coin, m);
  return Array.from(selected.values());
}

export function searchMarkets(markets: readonly VetoMarket[], query: string,
  kind: "all" | "perp" | "spot" = "all", max = 80): VetoMarket[] {
  const needle = query.trim().toLocaleLowerCase().slice(0, 80);
  const matched = markets.filter(m =>
    (kind === "all" || m.kind === kind) &&
    (!needle || [m.coin, m.base, m.quote, m.label, m.kind].some(value =>
      value.toLocaleLowerCase().includes(needle))));
  if (!needle) return matched.slice(0, max);
  // Exact ticker first, then ticker prefix, then name/substrings.
  return matched.sort((a, b) => {
    const rank = (m: VetoMarket) => m.base.toLowerCase() === needle ? 0
      : m.coin.toLowerCase() === needle ? 1
      : m.base.toLowerCase().startsWith(needle) ? 2
      : m.label.toLowerCase().startsWith(needle) ? 3 : 4;
    return rank(a) - rank(b) || a.base.localeCompare(b.base);
  }).slice(0, max);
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
): VetoMarket | null {
  if (!isChartMarketCoin(coin)) return null;
  const match = markets.find(m => m.coin === coin);
  if (!match) return null;
  return (match.kind === "perp" ? perpOk : spotOk) ? match : null;
}
