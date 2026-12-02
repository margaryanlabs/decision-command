import type { VetoLiveBook, VetoLiveLevel, VetoLiveTrade } from "./veto-live-market.ts";

export type DepthChange = { price: number; size: number };
export type BinanceDepthDelta = { first: number; last: number; time: number; bids: DepthChange[]; asks: DepthChange[] };
export type BinanceDepthSeed = { id: number; bids: DepthChange[]; asks: DepthChange[] };

export const frameRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;

export function sourceNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || !/^\d+(?:\.\d+)?$/.test(value)) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

export function sourceSequence(value: unknown): number | null {
  const parsed = sourceNumber(value);
  return parsed !== null && Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export function sourceTime(value: unknown, now: number): number | null {
  const parsed = sourceSequence(value);
  return parsed !== null && parsed >= now - 30_000 && parsed <= now + 5_000 ? parsed : null;
}

export function sourceRows(value: unknown, maximum: number, allowZero = false): DepthChange[] | null {
  if (!Array.isArray(value) || value.length > maximum) return null;
  const out: DepthChange[] = [];
  const seen = new Set<number>();
  for (const row of value) {
    if (!Array.isArray(row) || row.length < 2) return null;
    const price = sourceNumber(row[0]), size = sourceNumber(row[1]);
    if (price === null || price <= 0 || size === null || size < 0 || (!allowZero && size === 0)
      || !Number.isFinite(price * size) || seen.has(price)) return null;
    seen.add(price);
    out.push({ price, size });
  }
  return out;
}

function scaledLevels(rows: readonly DepthChange[]): VetoLiveLevel[] {
  return rows.map(row => ({ ...row, quoteNotional: row.price * row.size }));
}

export function sourceBook(symbol: string, time: number, bids: readonly DepthChange[], asks: readonly DepthChange[]): VetoLiveBook | null {
  if (!bids.length || !asks.length || bids[0]!.price >= asks[0]!.price
    || bids.some((row, i) => i > 0 && row.price >= bids[i - 1]!.price)
    || asks.some((row, i) => i > 0 && row.price <= asks[i - 1]!.price)) return null;
  return { symbol, observedAt: time, bids: scaledLevels(bids), asks: scaledLevels(asks) };
}

export function sourcePrint(
  symbol: string, rawId: unknown, rawTime: unknown, rawPrice: unknown, rawSize: unknown,
  side: "B" | "A", now: number,
): VetoLiveTrade | null {
  const id = typeof rawId === "number" && Number.isSafeInteger(rawId) ? String(rawId) : rawId;
  const time = sourceTime(rawTime, now), price = sourceNumber(rawPrice), size = sourceNumber(rawSize);
  if (typeof id !== "string" || !/^[\da-zA-Z_-]{1,64}$/.test(id) || time === null
    || price === null || price <= 0 || size === null || size <= 0 || !Number.isFinite(price * size)) return null;
  return { symbol, id: symbol + ":" + id, time, price, size, side, quoteNotional: price * size };
}

export function binanceSeed(value: unknown): BinanceDepthSeed | null {
  const record = frameRecord(value);
  if (!record) return null;
  const id = sourceSequence(record["lastUpdateId"]);
  const bids = sourceRows(record["bids"], 1_000), asks = sourceRows(record["asks"], 1_000);
  return id !== null && bids && asks && sourceBook("", 0, bids, asks) ? { id, bids, asks } : null;
}

export function binanceDelta(value: Record<string, unknown>, ticker: string, now: number): BinanceDepthDelta | null {
  if (value["e"] !== "depthUpdate" || value["s"] !== ticker) return null;
  const first = sourceSequence(value["U"]), last = sourceSequence(value["u"]), time = sourceTime(value["E"], now);
  const bids = sourceRows(value["b"], 1_500, true), asks = sourceRows(value["a"], 1_500, true);
  return first !== null && last !== null && first <= last && time !== null && bids && asks
    ? { first, last, time, bids, asks } : null;
}

type Update = "IGNORED" | "APPLIED" | "RESYNC";

export function binanceDepthBook(seed: BinanceDepthSeed) {
  let id = seed.id;
  let time: number | null = null;
  let synchronized = true;
  const minimumKnownBid = seed.bids.at(-1)!.price, maximumKnownAsk = seed.asks.at(-1)!.price;
  const bidMap = new Map(seed.bids.map(row => [row.price, row.size]));
  const askMap = new Map(seed.asks.map(row => [row.price, row.size]));
  const apply = (map: Map<number, number>, rows: DepthChange[]) => {
    for (const { price, size } of rows) {
      if (size === 0) map.delete(price);
      else map.set(price, size);
    }
  };

  return {
    update(delta: BinanceDepthDelta): Update {
      if (!synchronized) return "RESYNC";
      if (delta.last <= id) return "IGNORED";
      if (delta.first > id + 1) {
        synchronized = false;
        return "RESYNC";
      }
      apply(bidMap, delta.bids);
      apply(askMap, delta.asks);
      if (bidMap.size > 5_000 || askMap.size > 5_000) {
        synchronized = false;
        return "RESYNC";
      }
      id = delta.last;
      time = Math.max(time ?? 0, delta.time);
      return "APPLIED";
    },
    snapshot(symbol: string): VetoLiveBook | null {
      if (!synchronized || time === null) return null;
      const known = (map: Map<number, number>, bid: boolean) => [...map.entries()]
        .filter(([price]) => bid ? price >= minimumKnownBid : price <= maximumKnownAsk)
        .sort(([a], [b]) => bid ? b - a : a - b).slice(0, 20)
        .map(([price, size]) => ({ price, size }));
      const bids = known(bidMap, true), asks = known(askMap, false);
      if (bids.length < 20 || asks.length < 20) return null;
      return sourceBook(symbol, time, bids, asks);
    },
  };
}
