/**
 * VETO Charts V68: conservative observed-session CVD (signed executed notional).
 *
 * Unlike exchange-wide CVD, this is only the de-duplicated non-snapshot
 * Hyperliquid trades observed while this page has an uninterrupted WebSocket
 * connection. The stream resets counters on disconnect, offline or background.
 *
 * It must never enter the Decision Engine, Replay or backtesting as a complete
 * historical trade flow. The observed execution side is NOT maker intent.
 */
export type ObservedCvdInput = {
  startedAt: number | null;
  latestTradeAt: number | null;
  buyQuote: number;
  sellQuote: number;
  tradeCount: number;
  now: number;
  feedCurrent: boolean;
  connected: boolean;
};
export type ObservedCvd = {
  status: "OBSERVED" | "WITHHELD";
  reason: "OBSERVED_SESSION_TRADES" | "NO_CONTINUOUS_SESSION" |
    "STALE_TRADES" | "NO_EXECUTIONS" | "INVALID_SOURCE";
  deltaQuote: number | null;
  buyQuote: number | null;
  sellQuote: number | null;
  tradeCount: number;
  coverageSeconds: number | null;
  direction: "BUY" | "SELL" | "FLAT" | null;
  source: "HYPERLIQUID_TRADES";
  scope: "UNINTERRUPTED_BROWSER_SESSION";
  exchangeWide: false;
  historicalReplay: false;
  tradingAuthorized: false;
};
const empty = (reason: ObservedCvd["reason"]): ObservedCvd => ({
  status: "WITHHELD", reason, deltaQuote: null, buyQuote: null, sellQuote: null,
  tradeCount: 0, coverageSeconds: null, direction: null,
  source: "HYPERLIQUID_TRADES", scope: "UNINTERRUPTED_BROWSER_SESSION",
  exchangeWide: false, historicalReplay: false, tradingAuthorized: false,
});
const validStamp = (v: number | null, now: number): v is number =>
  v !== null && Number.isSafeInteger(v) && v >= 0 && v <= now + 5_000;
const nonnegative = (v: number): boolean => Number.isFinite(v) && v >= 0;
export function deriveObservedSessionCvd(input: ObservedCvdInput): ObservedCvd {
  const { startedAt, latestTradeAt, buyQuote, sellQuote, tradeCount, now,
    feedCurrent, connected } = input;
  if (!connected || !feedCurrent || startedAt === null)
    return empty("NO_CONTINUOUS_SESSION");
  if (!Number.isSafeInteger(now) || !validStamp(startedAt, now) ||
      !validStamp(latestTradeAt, now) ||
      !Number.isSafeInteger(tradeCount) || tradeCount < 0 ||
      !nonnegative(buyQuote) || !nonnegative(sellQuote) ||
      !Number.isFinite(buyQuote + sellQuote) ||
      latestTradeAt! < startedAt - 30_000)
    return empty("INVALID_SOURCE");
  if (now - latestTradeAt! > 15_000) return empty("STALE_TRADES");
  if (tradeCount === 0 || buyQuote + sellQuote <= 0)
    return empty("NO_EXECUTIONS");
  const deltaQuote = buyQuote - sellQuote;
  if (!Number.isFinite(deltaQuote)) return empty("INVALID_SOURCE");
  return {
    status: "OBSERVED", reason: "OBSERVED_SESSION_TRADES",
    deltaQuote, buyQuote, sellQuote, tradeCount,
    coverageSeconds: Math.max(0, Math.floor((now - startedAt) / 1000)),
    direction: deltaQuote > 0 ? "BUY" : deltaQuote < 0 ? "SELL" : "FLAT",
    source: "HYPERLIQUID_TRADES", scope: "UNINTERRUPTED_BROWSER_SESSION",
    exchangeWide: false, historicalReplay: false, tradingAuthorized: false,
  };
}
