import type { ConnectorHealth, VenueId } from "@/domain/execution-infra";

export type VenueMarketSnapshot = {
  venue: VenueId;
  symbol: string;
  last: number;
  bid: number;
  ask: number;
  spreadBps: number;
  change24hPct: number;
  volume24hUsd: number;
  openInterestUsd?: number;
  fundingRate?: number;
  fetchedAt: number;
  latencyMs: number;
};

export type VenueHealth = {
  venue: VenueId;
  status: ConnectorHealth;
  latencyMs?: number;
  checkedAt: number;
  error?: string;
};

const timed = async <T>(fn: () => Promise<T>) => {
  const started = performance.now();
  const value = await fn();
  return { value, latencyMs: Math.max(1, Math.round(performance.now() - started)) };
};

const n = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const spread = (bid: number, ask: number) => {
  const mid = bid > 0 && ask > 0 ? (bid + ask) / 2 : 0;
  return mid > 0 ? ((ask - bid) / mid) * 10_000 : 0;
};

function canonicalSymbol(symbol: string) {
  return symbol.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

function baseSymbol(symbol: string) {
  return canonicalSymbol(symbol).replace(/USDT$|USDC$|USD$/g, "");
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response.json() as Promise<T>;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response.json() as Promise<T>;
}

export async function fetchBinanceMarket(symbol: string): Promise<VenueMarketSnapshot> {
  const s = `${baseSymbol(symbol)}USDT`;
  const { value, latencyMs } = await timed(async () => {
    const [ticker, book, premium] = await Promise.all([
      getJson<any>(`https://fapi.binance.com/fapi/v1/ticker/24hr?symbol=${s}`),
      getJson<any>(`https://fapi.binance.com/fapi/v1/ticker/bookTicker?symbol=${s}`),
      getJson<any>(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${s}`),
    ]);
    return { ticker, book, premium };
  });
  const last = n(value.ticker.lastPrice);
  const bid = n(value.book.bidPrice);
  const ask = n(value.book.askPrice);
  return {
    venue: "binance",
    symbol: baseSymbol(symbol),
    last,
    bid,
    ask,
    spreadBps: spread(bid, ask),
    change24hPct: n(value.ticker.priceChangePercent),
    volume24hUsd: n(value.ticker.quoteVolume),
    fundingRate: n(value.premium.lastFundingRate),
    fetchedAt: Date.now(),
    latencyMs,
  };
}

export async function fetchBybitMarket(symbol: string): Promise<VenueMarketSnapshot> {
  const s = `${baseSymbol(symbol)}USDT`;
  const { value, latencyMs } = await timed(() =>
    getJson<any>(`https://api.bybit.com/v5/market/tickers?category=linear&symbol=${s}`),
  );
  if (value.retCode !== 0) throw new Error(value.retMsg || "Bybit market error");
  const row = value.result?.list?.[0];
  if (!row) throw new Error("Bybit market unavailable");
  const last = n(row.lastPrice);
  const bid = n(row.bid1Price);
  const ask = n(row.ask1Price);
  return {
    venue: "bybit",
    symbol: baseSymbol(symbol),
    last,
    bid,
    ask,
    spreadBps: spread(bid, ask),
    change24hPct: n(row.price24hPcnt) * 100,
    volume24hUsd: n(row.turnover24h),
    openInterestUsd: n(row.openInterestValue),
    fundingRate: n(row.fundingRate),
    fetchedAt: Date.now(),
    latencyMs,
  };
}

export async function fetchOkxMarket(symbol: string): Promise<VenueMarketSnapshot> {
  const base = baseSymbol(symbol);
  const instId = `${base}-USDT-SWAP`;
  const { value, latencyMs } = await timed(async () => {
    const [ticker, funding, oi] = await Promise.all([
      getJson<any>(`https://www.okx.com/api/v5/market/ticker?instId=${instId}`),
      getJson<any>(`https://www.okx.com/api/v5/public/funding-rate?instId=${instId}`),
      getJson<any>(`https://www.okx.com/api/v5/public/open-interest?instType=SWAP&instId=${instId}`),
    ]);
    return { ticker, funding, oi };
  });
  const row = value.ticker?.data?.[0];
  if (!row) throw new Error("OKX market unavailable");
  const last = n(row.last);
  const bid = n(row.bidPx);
  const ask = n(row.askPx);
  const open24h = n(row.open24h);
  return {
    venue: "okx",
    symbol: base,
    last,
    bid,
    ask,
    spreadBps: spread(bid, ask),
    change24hPct: open24h > 0 ? ((last - open24h) / open24h) * 100 : 0,
    volume24hUsd: n(row.volCcy24h),
    openInterestUsd: n(value.oi?.data?.[0]?.oiCcy || value.oi?.data?.[0]?.oiUsd),
    fundingRate: n(value.funding?.data?.[0]?.fundingRate),
    fetchedAt: Date.now(),
    latencyMs,
  };
}

export async function fetchHyperliquidMarket(symbol: string): Promise<VenueMarketSnapshot> {
  const base = baseSymbol(symbol);
  const { value, latencyMs } = await timed(() =>
    postJson<any[]>("https://api.hyperliquid.xyz/info", { type: "metaAndAssetCtxs" }),
  );
  const meta = value[0]?.universe ?? [];
  const ctxs = value[1] ?? [];
  const index = meta.findIndex((entry: any) => String(entry.name).toUpperCase() === base);
  if (index < 0 || !ctxs[index]) throw new Error("Hyperliquid market unavailable");
  const ctx = ctxs[index];
  const last = n(ctx.midPx || ctx.markPx || ctx.oraclePx);
  return {
    venue: "hyperliquid",
    symbol: base,
    last,
    bid: last,
    ask: last,
    spreadBps: 0,
    change24hPct: n(ctx.prevDayPx) > 0 ? ((last - n(ctx.prevDayPx)) / n(ctx.prevDayPx)) * 100 : 0,
    volume24hUsd: n(ctx.dayNtlVlm),
    openInterestUsd: n(ctx.openInterest) * last,
    fundingRate: n(ctx.funding),
    fetchedAt: Date.now(),
    latencyMs,
  };
}

export const PUBLIC_MARKET_FETCHERS: Record<VenueId, (symbol: string) => Promise<VenueMarketSnapshot>> = {
  hyperliquid: fetchHyperliquidMarket,
  binance: fetchBinanceMarket,
  bybit: fetchBybitMarket,
  okx: fetchOkxMarket,
};

export async function healthCheckVenue(venue: VenueId): Promise<VenueHealth> {
  const checkedAt = Date.now();
  try {
    const snapshot = await PUBLIC_MARKET_FETCHERS[venue]("BTC");
    return { venue, status: snapshot.latencyMs > 1500 ? "DEGRADED" : "HEALTHY", latencyMs: snapshot.latencyMs, checkedAt };
  } catch (error) {
    return { venue, status: "STALE", checkedAt, error: error instanceof Error ? error.message : "Unknown venue error" };
  }
}
