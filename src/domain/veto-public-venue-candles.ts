import type { ResearchInterval, ResearchPoint } from "./veto-multi-asset-research";

export type PublicSpotVenue = "kraken" | "coinbase";
export type PublicSpotSymbol = string;
export type PublicSpotPair = {
  symbol: string;
  venue: PublicSpotVenue;
  pairId: string;
  krakenResponseKey?: string;
};

// Public exchange instruments are discovered from each venue's official listing.
// Never derive availability from an arbitrary whitelist or silently replace USD with USDT.
export const PUBLIC_SPOT_INTERVAL_MINUTES: Record<ResearchInterval, number> = {
  "1h": 60, "4h": 240, "1day": 1440,
};
const BASE_RE = /^[A-Z0-9]{2,20}$/;
function obj(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : null;
}
function standardBase(base: string): string {
  return base === "XBT" ? "BTC" : base;
}
export function parsePublicSpotUniverse(raw: unknown, venue: PublicSpotVenue): PublicSpotPair[] {
  const discovered = new Map<string, PublicSpotPair>();
  const ambiguous = new Set<string>();
  if (venue === "kraken") {
    const top = obj(raw), result = obj(top?.["result"]);
    if (!top || !result || !Array.isArray(top["error"]) || top["error"].length) throw Error("VENUE_DIRECTORY_UNAVAILABLE");
    for (const [responseKey, unknownPair] of Object.entries(result)) {
      const pair = obj(unknownPair);
      if (!pair || typeof pair["wsname"] !== "string" || typeof pair["altname"] !== "string"
          || pair["status"] !== "online") continue;
      const parts = pair["wsname"].split("/");
      if (parts.length !== 2 || parts[1] !== "USD" || !BASE_RE.test(parts[0]!)) continue;
      const symbol = standardBase(parts[0]!);
      if (!BASE_RE.test(symbol) || !/^[A-Z0-9]{3,36}$/.test(pair["altname"])) continue;
      if (discovered.has(symbol)) {ambiguous.add(symbol); continue;}
      discovered.set(symbol, {
        symbol, venue, pairId:pair["altname"], krakenResponseKey:responseKey,
      });
    }
  } else if (venue === "coinbase") {
    if (!Array.isArray(raw)) throw Error("VENUE_DIRECTORY_UNAVAILABLE");
    for (const item of raw) {
      const pair = obj(item);
      if (!pair || typeof pair["base_currency"] !== "string" ||
          !BASE_RE.test(pair["base_currency"]) || pair["quote_currency"] !== "USD" ||
          pair["id"] !== pair["base_currency"] + "-USD" ||
          pair["status"] !== "online" || pair["trading_disabled"] === true) continue;
      const symbol = standardBase(pair["base_currency"]);
      if (discovered.has(symbol)) {ambiguous.add(symbol); continue;}
      discovered.set(symbol,{symbol,venue,pairId:pair["id"] as string});
    }
  } else throw Error("VENUE_DIRECTORY_UNAVAILABLE");
  for (const symbol of ambiguous) discovered.delete(symbol);
  return [...discovered.values()].sort((a,b)=>a.symbol.localeCompare(b.symbol));
}
function finite(v: unknown, allowZero = false): number {
  if (typeof v !== "number" && typeof v !== "string") throw Error("INVALID_VENUE_CANDLE");
  const n = Number(v);
  if (!Number.isFinite(n) || (allowZero ? n < 0 : n <= 0)) throw Error("INVALID_VENUE_CANDLE");
  return n;
}
export function parsePublicSpotCandles(
  raw: unknown, pair: PublicSpotPair, interval: ResearchInterval,
  now: number = Date.now(),
): ResearchPoint[] {
  if (!pair || !BASE_RE.test(pair.symbol) || !Object.hasOwn(PUBLIC_SPOT_INTERVAL_MINUTES, interval))
    throw Error("UNSUPPORTED_PUBLIC_SPOT_PAIR");
  const venue = pair.venue;
  let rows: unknown;
  if (venue === "kraken") {
    const top = obj(raw), result = obj(top?.["result"]);
    if (!top || !Array.isArray(top["error"]) || top["error"].length || !result)
      throw Error("VENUE_SOURCE_UNAVAILABLE");
    const keys = Object.keys(result).filter(k => k !== "last");
    if (keys.length !== 1 || keys[0] !== pair.krakenResponseKey)
      throw Error("VENUE_PAIR_MISMATCH");
    rows = result[keys[0]!];
  } else if (venue === "coinbase") {
    rows = raw;
  } else throw Error("VENUE_SOURCE_UNAVAILABLE");

  if (!Array.isArray(rows) || rows.length > 800) throw Error("VENUE_SOURCE_UNAVAILABLE");
  const width = venue === "kraken" ? 8 : 6;
  const periodMs = PUBLIC_SPOT_INTERVAL_MINUTES[interval] * 60_000;
  // Coinbase Exchange has no 4h granularity. Request 1h and aggregate four fully completed bars.
  const inputPeriodMs = venue === "coinbase" && interval === "4h" ? 3_600_000 : periodMs;
  const points: ResearchPoint[] = [];
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== width) throw Error("INVALID_VENUE_CANDLE");
    const stamp = row[0];
    if (typeof stamp !== "number" || !Number.isSafeInteger(stamp)) throw Error("INVALID_VENUE_CANDLE");
    const timeMs = stamp * 1000;
    if (!Number.isSafeInteger(timeMs) || timeMs < Date.UTC(2010,0,1) || timeMs > now + periodMs)
      throw Error("INVALID_VENUE_CANDLE");
    if (timeMs + inputPeriodMs > now - 2_000) continue;
    const open = finite(row[venue === "kraken" ? 1 : 3]);
    const high = finite(row[venue === "kraken" ? 2 : 2]);
    const low = finite(row[venue === "kraken" ? 3 : 1]);
    const close = finite(row[venue === "kraken" ? 4 : 4]);
    const volume = finite(row[venue === "kraken" ? 6 : 5], true);
    if (low > high || high < Math.max(open, close) || low > Math.min(open, close))
      throw Error("INVALID_VENUE_CANDLE");
    const date = new Date(timeMs).toISOString();
    points.push({
      date: interval === "1day" ? date.slice(0,10) : date.slice(0,19).replace("T"," "),
      timeMs, open, high, low, close, volume,
    });
  }
  points.sort((a,b) => a.timeMs - b.timeMs);
  for (let i=1;i<points.length;i++) if (points[i]!.timeMs === points[i-1]!.timeMs)
    throw Error("VENUE_DUPLICATE_CANDLE");
  let completed = points;
  if (venue === "coinbase" && interval === "4h") {
    const byWindow = new Map<number, ResearchPoint[]>();
    for (const p of points) {
      const key = Math.floor(p.timeMs / periodMs) * periodMs;
      const list = byWindow.get(key) ?? [];
      list.push(p);
      byWindow.set(key, list);
    }
    completed = [...byWindow.entries()].sort(([a],[b]) => a-b).flatMap(([windowStart,bars]) => {
      if (bars.length !== 4 || bars.some((p,i) => p.timeMs !== windowStart + i * 3_600_000)) return [];
      return [{
        date:new Date(windowStart).toISOString().slice(0,19).replace("T"," "),
        timeMs:windowStart, open:bars[0]!.open, close:bars[3]!.close,
        high:Math.max(...bars.map(p=>p.high!)),low:Math.min(...bars.map(p=>p.low!)),
        volume:bars.reduce((total,p)=>total+p.volume!,0),
      }];
    });
  }
  if (completed.length < 20) throw Error("VENUE_HISTORY_INSUFFICIENT");
  const recent = completed.slice(-150);
  if (now - recent.at(-1)!.timeMs > Math.max(periodMs * 3, 8 * 60 * 60 * 1000))
    throw Error("VENUE_HISTORY_STALE");
  return recent;
}
