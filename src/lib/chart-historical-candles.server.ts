import "@tanstack/react-start/server-only";
import type { Candle } from "../data/market/market-intelligence";
import {
  VETO_MEMORY_INTERVAL_MS,
  type MemoryInterval,
  type MemorySymbol,
  type ProspectiveSnapshot,
} from "../domain/chart-prospective-memory";

/**
 * Exact 13-bar historical window for source-bound *outcome observation*.
 * The request is deliberately computed from the original signed receipt:
 * client timestamps and arbitrary candle queries cannot reach this function.
 * Never substitute current candles or infer missing bars.
 */
export type HistoricalOutcomeWindow =
  | { status: "OK"; futureBars: Candle[] }
  | { status: "SOURCE_UNAVAILABLE" | "SOURCE_REVISION_OR_WINDOW_GAP" };

type RawCandle = {
  t: unknown; T: unknown; o: unknown; h: unknown;
  l: unknown; c: unknown; v: unknown; n: unknown;
};
const finitePositive = (n: number) => Number.isFinite(n) && n > 0;

export async function fetchHistoricalOutcomeWindow(
  snapshot: ProspectiveSnapshot,
  evaluatedAtMs: number,
  fetchSource: typeof fetch = fetch,
): Promise<HistoricalOutcomeWindow> {
  const step = VETO_MEMORY_INTERVAL_MS[snapshot.interval];
  if (
    !Number.isSafeInteger(evaluatedAtMs) ||
    evaluatedAtMs < snapshot.observedCloseMs + 12 * step
  ) return { status: "SOURCE_UNAVAILABLE" };
  const issued = snapshot.sourceBars.at(-1);
  if (!issued || issued.closeTime !== snapshot.observedCloseMs)
    return { status: "SOURCE_REVISION_OR_WINDOW_GAP" };
  // Hyperliquid timestamps use candle opening milliseconds and closing
  // milliseconds. End is exclusive: one millisecond after the 12th close.
  const startTime = issued.openTime;
  const endTime = snapshot.observedCloseMs + 12 * step + 1;
  if (
    !Number.isSafeInteger(startTime) ||
    !Number.isSafeInteger(endTime) ||
    endTime - startTime > 14 * step ||
    endTime > evaluatedAtMs + 1
  ) return { status: "SOURCE_UNAVAILABLE" };
  let payload: unknown;
  try {
    const response = await fetchSource("https://api.hyperliquid.xyz/info", {
      method: "POST",
      signal: AbortSignal.timeout(12_000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "candleSnapshot",
        req: {
          coin: snapshot.symbol,
          interval: snapshot.interval,
          startTime,
          endTime,
        },
      }),
    });
    if (!response.ok) return { status: "SOURCE_UNAVAILABLE" };
    payload = await response.json();
  } catch {
    return { status: "SOURCE_UNAVAILABLE" };
  }
  if (!Array.isArray(payload) || payload.length > 20)
    return { status: "SOURCE_UNAVAILABLE" };
  const seen = new Set<number>();
  const parsed: Candle[] = [];
  for (const item of payload as RawCandle[]) {
    if (!item || typeof item !== "object")
      return { status: "SOURCE_UNAVAILABLE" };
    // Convert numeric strings only for the OHLCV fields, as in fetchCandles.
    const bar: Candle = {
      openTime: Number(item.t),
      closeTime: Number(item.T),
      open: Number(item.o),
      high: Number(item.h),
      low: Number(item.l),
      close: Number(item.c),
      volume: Number(item.v),
      trades: Number(item.n),
    };
    if (
      !Number.isSafeInteger(bar.openTime) ||
      !Number.isSafeInteger(bar.closeTime) ||
      bar.closeTime - bar.openTime < step - 1 ||
      bar.closeTime - bar.openTime > step ||
      !finitePositive(bar.open) ||
      !finitePositive(bar.high) ||
      !finitePositive(bar.low) ||
      !finitePositive(bar.close) ||
      !Number.isFinite(bar.volume) ||
      bar.volume < 0 ||
      !Number.isSafeInteger(bar.trades) ||
      bar.trades < 0 ||
      bar.high < Math.max(bar.open, bar.close) ||
      bar.low > Math.min(bar.open, bar.close) ||
      bar.low > bar.high ||
      seen.has(bar.closeTime)
    ) return { status: "SOURCE_UNAVAILABLE" };
    seen.add(bar.closeTime);
    // We request only a bounded historical range; a malicious upstream
    // response must never inject out-of-range candles or future outcomes.
    if (
      bar.openTime < startTime ||
      bar.closeTime > snapshot.observedCloseMs + 12 * step ||
      bar.closeTime > evaluatedAtMs
    ) return { status: "SOURCE_UNAVAILABLE" };
    parsed.push(bar);
  }
  parsed.sort((a, b) => a.closeTime - b.closeTime);
  if (parsed.length !== 13)
    return { status: "SOURCE_REVISION_OR_WINDOW_GAP" };
  for (let i = 0; i < parsed.length; i++) {
    const bar = parsed[i]!;
    if (
      bar.closeTime !== snapshot.observedCloseMs + i * step ||
      bar.openTime !== issued.openTime + i * step
    ) return { status: "SOURCE_REVISION_OR_WINDOW_GAP" };
  }
  const head = parsed[0]!;
  if (
    head.open !== issued.open || head.high !== issued.high ||
    head.low !== issued.low || head.close !== issued.close ||
    head.volume !== issued.volume
  ) return { status: "SOURCE_REVISION_OR_WINDOW_GAP" };
  return { status: "OK", futureBars: parsed.slice(1) };
}
