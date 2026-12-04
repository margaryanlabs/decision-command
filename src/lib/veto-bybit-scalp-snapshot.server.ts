import "@tanstack/react-start/server-only";
import {
  parseBybitRestSnapshot, vetoVenueFeed,
  type BybitRestSnapshot,
} from "../domain/veto-multivenue-flow.ts";
import { readScalpCatalogue } from "./veto-scalp-catalogue.server.ts";

type Venue = BybitRestSnapshot["venue"];
type Result =
  | { ok: true; snapshot: BybitRestSnapshot }
  | { ok: false; code: string; retryAfter: number };
const TTL_MS = 8_000;
const MAX_CACHED = 96;
const MAX_ACTIVE = 4;
const cache = new Map<string, { result: Result; until: number }>();
const pending = new Map<string, Promise<Result>>();
let upstreamBackoff: { result: Extract<Result, { ok: false }>; until: number } | null = null;

function backoff(code: string, seconds: number) {
  const until = Date.now() + seconds * 1_000;
  if (upstreamBackoff && upstreamBackoff.until >= until) return;
  upstreamBackoff = { until, result: { ok: false, code, retryAfter: seconds } };
}

async function fetchObservation(path: "orderbook" | "recent-trade", category: string, symbol: string): Promise<unknown> {
  const query = new URLSearchParams({ category, symbol, limit: path === "orderbook" ? "50" : "24" });
  const response = await fetch("https://api.bybit.com/v5/market/" + path + "?" + query, {
    headers: { Accept: "application/json" }, redirect: "error",
    cache: "no-store", signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) {
    if (response.status === 429) {
      const retryAfter = response.headers.get("Retry-After");
      backoff("BYBIT_RATE_LIMIT", retryAfter && /^\d{1,6}$/.test(retryAfter) ? Math.max(1, Number(retryAfter)) : 60);
    }
    if ([401,403,451].includes(response.status)) backoff("BYBIT_REST_ACCESS_DENIED", 60);
    return null;
  }
  const data: unknown = await response.json();
  if (data && typeof data === "object" && "retCode" in data && data.retCode === 10006)
    backoff("BYBIT_RATE_LIMIT", 60);
  return data;
}

async function requestSnapshot(venue: Venue, base: string): Promise<Result> {
  try {
    const feed = vetoVenueFeed(venue, base);
    if (!feed) return { ok: false, code: "BYBIT_MARKET_NOT_LISTED", retryAfter: 30 };
    const catalogue = await readScalpCatalogue(venue);
    if (!catalogue.symbols.includes(base)) return {
      ok: false, code: catalogue.complete ? "BYBIT_MARKET_NOT_LISTED" : "BYBIT_REST_UNAVAILABLE",
      retryAfter: 30,
    };
    const category = venue === "bybit-spot" ? "spot" : "linear";
    const [book, trades] = await Promise.allSettled([
      fetchObservation("orderbook", category, feed.exchangeSymbol),
      fetchObservation("recent-trade", category, feed.exchangeSymbol),
    ]);
    const snapshot = parseBybitRestSnapshot(feed,
      book.status === "fulfilled" ? book.value : null,
      trades.status === "fulfilled" ? trades.value : null, Date.now());
    if (snapshot) return { ok: true, snapshot };
    if (upstreamBackoff && upstreamBackoff.until > Date.now()) return upstreamBackoff.result;
  } catch {
    // A missing catalogue or malformed provider response supplies no market evidence.
  }
  return { ok: false, code: "BYBIT_REST_UNAVAILABLE", retryAfter: 15 };
}

export async function readBybitScalpSnapshot(venue: Venue, base: string): Promise<Result> {
  const key = venue + ":" + base;
  const now = Date.now();
  const existing = cache.get(key);
  if (existing && existing.until > now) return existing.result;
  if (upstreamBackoff && upstreamBackoff.until > now) return {
    ...upstreamBackoff.result, retryAfter: Math.ceil((upstreamBackoff.until - now) / 1000),
  };
  const inFlight = pending.get(key);
  if (inFlight) return inFlight;
  if (pending.size >= MAX_ACTIVE) return { ok: false, code: "BYBIT_REST_BUSY", retryAfter: 10 };
  const promise = requestSnapshot(venue, base).then(result => {
    cache.delete(key);
    cache.set(key, { result, until: Date.now() + TTL_MS });
    if (cache.size > MAX_CACHED) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    return result;
  }).finally(() => { pending.delete(key); });
  pending.set(key, promise);
  return promise;
}
