/** VETO Paper Demo engine — deterministic OHLC execution, no hindsight selection.
 * Only 1h fully closed Hyperliquid candles enter the backtest or live ledger.
 * Candles do not reveal the intrabar order; stops take precedence over targets.
 */
export const CFG = {
  coins: ["BTC", "ETH"] as const,
  interval: "1h" as const,
  risk: 0.005,
  sl_atr: 1.2,
  tp1_r: 0.6,
  tp1_frac: 0.4,
  tp2_r: 1.5,
  tp2_frac: 0.4,
  trail_atr: 1.0,
  confirm: 2,
  max_open: 2,
  fee: 0.00045,
  slip: 0.0002,
  warmup_sl_atr: 2.0,
  warmup_tp1_r: 0.4,
  warmup_n: 3,
  initial_equity: 1000,
} as const;

export type Coin = (typeof CFG.coins)[number];
export type Side = "LONG" | "SHORT";
export type TradeSource = "BACKTEST" | "LIVE";
export type Bar = {
  coin: Coin;
  t: number;
  T: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
};

export type Trade = {
  id: string;
  coin: Coin;
  side: Side;
  source: TradeSource;
  status: "OPEN" | "CLOSED";
  enteredAt: number;
  closedAt: number | null;
  entry: number;
  exit: number | null;
  lastPrice: number;
  size: number;
  remaining: number;
  originalRiskPrice: number;
  riskUsd: number;
  atr: number;
  initialStop: number;
  stop: number;
  tp1: number;
  tp2: number;
  tp1Done: boolean;
  tp2Done: boolean;
  trailActive: boolean;
  warmup: boolean;
  warmupExtended: boolean;
  realizedPnl: number;
  feesPaid: number;
  pnl: number | null;
  r: number | null;
  closeReason: string | null;
  hypothesis: string;
};
export type TradeSignal = {
  coin: Coin;
  side: Side;
  atr: number;
  confirmedAt: number;
  reason: string;
};

const sane = (value: number) => Number.isFinite(value) && value > 0;
const direction = (side: Side) => side === "LONG" ? 1 : -1;
const touched = (side: Side, bar: Bar, price: number, type: "STOP" | "TARGET") => {
  const stop = type === "STOP";
  if (side === "LONG") return stop ? bar.l <= price : bar.h >= price;
  return stop ? bar.h >= price : bar.l <= price;
};
export function isClosedBar(bar: Bar, now: number): boolean {
  return CFG.coins.includes(bar.coin) && Number.isSafeInteger(bar.t) &&
    Number.isSafeInteger(bar.T) && bar.T >= bar.t &&
    bar.t % 3_600_000 === 0 && bar.T === bar.t + 3_599_999 &&
    bar.T < now && [bar.o, bar.h, bar.l, bar.c].every(sane) &&
    bar.h >= Math.max(bar.o, bar.c) && bar.l <= Math.min(bar.o, bar.c) &&
    Number.isFinite(bar.v) && bar.v >= 0;
}
export function atr(bars: readonly Bar[], length = 14): number | null {
  if (bars.length < length + 1) return null;
  const subset = bars.slice(-length - 1);
  let sum = 0;
  for (let i = 1; i < subset.length; i++) {
    const bar = subset[i]!;
    const prev = subset[i - 1]!;
    if (!sane(bar.h) || !sane(bar.l) || !sane(prev.c)) return null;
    sum += Math.max(bar.h - bar.l, Math.abs(bar.h - prev.c), Math.abs(bar.l - prev.c));
  }
  const value = sum / length;
  return sane(value) ? value : null;
}
export function swings(bars: readonly Bar[], confirm: number = CFG.confirm) {
  const highs: { price: number; at: number }[] = [];
  const lows: { price: number; at: number }[] = [];
  const n = Math.max(1, Math.min(5, Math.trunc(confirm)));
  for (let i = n; i < bars.length - n; i++) {
    const candle = bars[i]!;
    const neighbors = bars.slice(i - n, i + n + 1);
    if (neighbors.every((b, idx) => idx === n || candle.h > b.h)) {
      highs.push({ price: candle.h, at: candle.T });
    }
    if (neighbors.every((b, idx) => idx === n || candle.l < b.l)) {
      lows.push({ price: candle.l, at: candle.T });
    }
  }
  return { highs, lows };
}
export function signal(bars: readonly Bar[]): TradeSignal | null {
  if (bars.length < 34) return null;
  const recent = bars.slice(-95);
  const last = recent.at(-1)!;
  const before = recent.at(-2)!;
  const volatility = atr(recent);
  if (volatility === null || !sane(last.c) ||
    recent.some((b, i) => i > 0 && b.t - recent[i - 1]!.t !== 3_600_000)) return null;
  const pivots = swings(recent);
  const lastHigh = pivots.highs.at(-1);
  const lastLow = pivots.lows.at(-1);
  if (!lastHigh || !lastLow) return null;
  const maFast = recent.slice(-8).reduce((sum, b) => sum + b.c, 0) / 8;
  const maSlow = recent.slice(-21).reduce((sum, b) => sum + b.c, 0) / 21;
  const range = volatility / last.c;
  if (range < 0.0007 || range > 0.045) return null;
  const longReady = last.c > lastHigh.price && before.c > lastHigh.price &&
    last.c > maFast && maFast > maSlow && lastHigh.at < before.T;
  const shortReady = last.c < lastLow.price && before.c < lastLow.price &&
    last.c < maFast && maFast < maSlow && lastLow.at < before.T;
  if (!longReady && !shortReady) return null;
  return {
    coin: last.coin,
    side: longReady ? "LONG" : "SHORT",
    atr: volatility,
    confirmedAt: last.T,
    reason: longReady ? "H1 confirmed swing breakout + rising 8/21 mean" :
      "H1 confirmed swing breakdown + falling 8/21 mean",
  };
}
export function openTrade(
  setup: TradeSignal,
  entryBar: Bar,
  equity: number,
  source: TradeSource,
  warmup: boolean,
): Trade | null {
  if (setup.coin !== entryBar.coin || entryBar.t <= setup.confirmedAt ||
      !sane(equity) || !sane(setup.atr) || !sane(entryBar.o)) return null;
  const side = setup.side;
  const signed = direction(side);
  const entry = entryBar.o * (1 + signed * CFG.slip);
  const riskPrice = setup.atr * (warmup ? CFG.warmup_sl_atr : CFG.sl_atr);
  const worstStop = riskPrice * (warmup ? 1.8 : 1);
  const estimatedRoundTrip = 2 * entry * (CFG.fee + CFG.slip);
  const size = Math.min(
    equity * CFG.risk / (worstStop + estimatedRoundTrip),
    equity / CFG.max_open / entry,
  );
  if (!sane(size) || size * entry < 1) return null;
  const stop = entry - signed * riskPrice;
  const entryFee = size * entry * CFG.fee;
  const riskUsd = size * (worstStop + estimatedRoundTrip);
  const R1 = warmup ? CFG.warmup_tp1_r : CFG.tp1_r;
  return {
    id: source + "-" + setup.coin + "-" + entryBar.t + "-" + side,
    coin: setup.coin, side, source, status: "OPEN",
    enteredAt: entryBar.t, closedAt: null, entry, exit: null,
    lastPrice: entry, size, remaining: size,
    originalRiskPrice: riskPrice, riskUsd, atr: setup.atr,
    initialStop: stop, stop, tp1: entry + signed * riskPrice * R1,
    tp2: entry + signed * riskPrice * CFG.tp2_r,
    tp1Done: false, tp2Done: false, trailActive: false,
    warmup, warmupExtended: false,
    realizedPnl: -entryFee, feesPaid: entryFee,
    pnl: null, r: null, closeReason: null,
    hypothesis: setup.reason,
  };
}
function fillSlice(trade: Trade, units: number, marketPrice: number): Trade {
  const qty = Math.min(trade.remaining, Math.max(0, units));
  if (qty <= 0) return trade;
  const signed = direction(trade.side);
  const price = marketPrice * (1 - signed * CFG.slip);
  const fee = qty * price * CFG.fee;
  const gain = qty * (price - trade.entry) * signed - fee;
  return {
    ...trade, exit: price, remaining: Math.max(0, trade.remaining - qty),
    realizedPnl: trade.realizedPnl + gain, feesPaid: trade.feesPaid + fee,
  };
}
export function closeTrade(trade: Trade, bar: Bar, reason: string, exitAt?: number): Trade {
  if (trade.status === "CLOSED" || trade.coin !== bar.coin) return trade;
  const exit = exitAt ?? (reason.includes("STOP") ? trade.stop : bar.c);
  const done = fillSlice(trade, trade.remaining, exit);
  return {
    ...done, status: "CLOSED", remaining: 0,
    closedAt: bar.T, closeReason: reason,
    pnl: done.realizedPnl,
    r: done.riskUsd > 0 ? done.realizedPnl / done.riskUsd : 0,
    lastPrice: exit,
  };
}
export function manage(trade: Trade, bar: Bar): Trade {
  if (trade.status !== "OPEN" || bar.coin !== trade.coin ||
      bar.t < trade.enteredAt) return trade;
  let next: Trade = { ...trade, lastPrice: bar.c };
  const signed = direction(next.side);
  const original = next.originalRiskPrice;

  // OHLC intrabar ordering is unknowable: check the protective stop before TPs.
  if (touched(next.side, bar, next.stop, "STOP")) {
    if (next.warmup && !next.warmupExtended && !next.tp1Done) {
      const wider = next.entry - signed * original * 1.8;
      next = { ...next, stop: wider, warmup: false, warmupExtended: true };
      // A widening warmup stop can still be hit in the same bar.
      if (touched(next.side, bar, next.stop, "STOP")) {
        const exit = signed === 1 ? Math.min(next.stop, bar.o) : Math.max(next.stop, bar.o);
        return closeTrade(next, bar, "WARMUP_EXTENDED_STOP", exit);
      }
      return next;
    }
    const exit = signed === 1 ? Math.min(next.stop, bar.o) : Math.max(next.stop, bar.o);
    return closeTrade(next, bar, next.trailActive ? "TRAIL_STOP" : "STOP", exit);
  }
  if (!next.tp1Done && touched(next.side, bar, next.tp1, "TARGET")) {
    next = fillSlice(next, next.size * CFG.tp1_frac, next.tp1);
    next = { ...next, tp1Done: true, stop: next.entry, warmup: false };
  }
  if (!next.tp2Done && touched(next.side, bar, next.tp2, "TARGET")) {
    next = fillSlice(next, next.size * CFG.tp2_frac, next.tp2);
    next = { ...next, tp2Done: true, trailActive: true };
  }
  if (next.remaining <= 1e-12) {
    return closeTrade(next, bar, "TARGETS_COMPLETE", bar.c);
  }
  // Trail is computed at the candle CLOSE and applies to the next bar only.
  if (next.trailActive) {
    const candidate = bar.c - signed * next.atr * CFG.trail_atr;
    next = { ...next, stop: signed === 1 ?
      Math.max(next.stop, candidate) : Math.min(next.stop, candidate) };
  }
  return next;
}
export function unrealized(trade: Trade, market: number): number {
  if (trade.status === "CLOSED" || !sane(market)) return 0;
  const signed = direction(trade.side);
  const netExit = market * (1 - signed * CFG.slip);
  return trade.remaining * (netExit - trade.entry) * signed -
    trade.remaining * netExit * CFG.fee;
}
