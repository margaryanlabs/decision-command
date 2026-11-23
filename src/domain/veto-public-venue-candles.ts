import type { ResearchInterval, ResearchPoint } from "./veto-multi-asset-research";

export type PublicSpotVenue = "kraken" | "coinbase";
export type PublicSpotSymbol = "BTC" | "ETH" | "SOL";

// Verified USD spot pairs. Never silently substitute USD-denominated perp or USDT.
export const PUBLIC_SPOT_PAIRS: Record<PublicSpotSymbol, { kraken: string; coinbase: string; krakenKeys: readonly string[] }> = {
  BTC: { kraken: "XBTUSD", coinbase: "BTC-USD", krakenKeys: ["XXBTZUSD", "XBTUSD"] },
  ETH: { kraken: "ETHUSD", coinbase: "ETH-USD", krakenKeys: ["XETHZUSD", "ETHUSD"] },
  SOL: { kraken: "SOLUSD", coinbase: "SOL-USD", krakenKeys: ["SOLUSD"] },
};
export const PUBLIC_SPOT_INTERVAL_MINUTES: Record<ResearchInterval, number> = {
  "1h": 60, "4h": 240, "1day": 1440,
};

function obj(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : null;
}
function finite(v: unknown, allowZero = false): number {
  if (typeof v !== "number" && typeof v !== "string") throw Error("INVALID_VENUE_CANDLE");
  const n = Number(v);
  if (!Number.isFinite(n) || (allowZero ? n < 0 : n <= 0)) throw Error("INVALID_VENUE_CANDLE");
  return n;
}
export function parsePublicSpotCandles(
  raw: unknown, venue: PublicSpotVenue, symbol: PublicSpotSymbol,
  interval: ResearchInterval, now: number = Date.now(),
): ResearchPoint[] {
  const pair = PUBLIC_SPOT_PAIRS[symbol];
  if (!pair || !Object.hasOwn(PUBLIC_SPOT_INTERVAL_MINUTES, interval)) throw Error("UNSUPPORTED_PUBLIC_SPOT_PAIR");
  let rows: unknown;
  if (venue === "kraken") {
    const top = obj(raw), result = obj(top?.["result"]);
    if (!top || !Array.isArray(top["error"]) || top["error"].length || !result) throw Error("VENUE_SOURCE_UNAVAILABLE");
    const keys = Object.keys(result).filter(k => k !== "last");
    if (keys.length !== 1 || !pair.krakenKeys.includes(keys[0]!)) throw Error("VENUE_PAIR_MISMATCH");
    rows = result[keys[0]!];
  } else if (venue === "coinbase") {
    rows = raw;
  } else throw Error("VENUE_SOURCE_UNAVAILABLE");

  if (!Array.isArray(rows) || rows.length > 800) throw Error("VENUE_SOURCE_UNAVAILABLE");
  const width = venue === "kraken" ? 8 : 6;
  const periodMs = PUBLIC_SPOT_INTERVAL_MINUTES[interval] * 60_000;
  // Coinbase Exchange has no 4h granularity: request 1h and aggregate four verified closed bars.
  const inputPeriodMs = venue === "coinbase" && interval === "4h" ? 3_600_000 : periodMs;
  const points: ResearchPoint[] = [];
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== width) throw Error("INVALID_VENUE_CANDLE");
    const stamp = row[0];
    if (typeof stamp !== "number" || !Number.isSafeInteger(stamp)) throw Error("INVALID_VENUE_CANDLE");
    const timeMs = stamp * 1000;
    if (!Number.isSafeInteger(timeMs) || timeMs < Date.UTC(2010,0,1) || timeMs > now + periodMs)
      throw Error("INVALID_VENUE_CANDLE");
    if (timeMs + inputPeriodMs > now - 2_000) continue; // provider's still-forming bar is not final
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
