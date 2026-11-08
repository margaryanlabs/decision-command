/** VETO Charts public, client-only paper demo session.
 * BACKTEST and LIVE are independent ledgers. Backtest entries use the next
 * candle's open; LIVE entries only occur after the new candle is observed.
 */
import {
  CFG, isClosedBar, manage, openTrade, signal, unrealized,
  type Bar, type Coin, type Trade, type TradeSignal,
} from "./engine";

export type PaperStats = {
  count: number;
  wins: number;
  losses: number;
  winRate: number | null;
  profitFactor: number | null;
  totalR: number;
  netPnl: number;
};
export type PaperSession = {
  version: 1;
  id: string;
  createdAt: number;
  updatedAt: number;
  paused: boolean;
  pausedReason: "LIMIT_REACHED" | null;
  gateTarget: 3 | 4;
  closedLive: number;
  warmupLeft: number;
  initialEquity: number;
  equity: number;
  lastBar: Record<Coin, number>;
  history: Record<Coin, Bar[]>;
  historicalTrades: Trade[];
  historicalStats: PaperStats;
  liveTrades: Trade[];
  open: Trade[];
  lastPrice: Record<Coin, number>;
};

export type PaperHistory = Record<Coin, Bar[]>;
const ONE_HOUR = 3_600_000;
const NINETY_DAYS = 90 * 24 * ONE_HOUR;
const KEY_PREFIX = "veto.paper.";
const emptyStats: PaperStats = {
  count: 0, wins: 0, losses: 0, winRate: null,
  profitFactor: null, totalR: 0, netPnl: 0,
};

export function stats(trades: readonly Trade[]): PaperStats {
  const closed = trades.filter(t => t.status === "CLOSED");
  if (!closed.length) return { ...emptyStats };
  const wins = closed.filter(t => (t.pnl ?? 0) > 0).length;
  const plus = closed.reduce((n, t) => n + Math.max(0, t.pnl ?? 0), 0);
  const minus = closed.reduce((n, t) => n + Math.max(0, -(t.pnl ?? 0)), 0);
  return {
    count: closed.length,
    wins, losses: closed.length - wins,
    winRate: (wins / closed.length) * 100,
    profitFactor: minus > 0 ? plus / minus : plus > 0 ? Infinity : null,
    totalR: closed.reduce((n, t) => n + (t.r ?? 0), 0),
    netPnl: closed.reduce((n, t) => n + (t.pnl ?? 0), 0),
  };
}

/** The provider returns strings for numeric candle fields. Fail if invalid. */
function parseCandle(input: unknown, coin: Coin): Bar | null {
  if (!input || typeof input !== "object") return null;
  const obj = input as Record<string, unknown>;
  if (obj.s !== coin || obj.i !== "1h") return null;
  const bar: Bar = {
    coin, t: Number(obj.t), T: Number(obj.T), o: Number(obj.o),
    h: Number(obj.h), l: Number(obj.l), c: Number(obj.c), v: Number(obj.v),
  };
  return isClosedBar(bar, Date.now()) ? bar : null;
}
export async function fetchClosedBars(coin: Coin, days = 90, abort?: AbortSignal): Promise<Bar[]> {
  const now = Date.now();
  const response = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "candleSnapshot",
      req: { coin, interval: CFG.interval,
        startTime: now - Math.min(90, Math.max(1, days)) * 24 * ONE_HOUR,
        endTime: now },
    }),
    ...(abort ? { signal: abort } : {}),
  });
  if (!response.ok) throw new Error("Hyperliquid HTTP " + response.status);
  const raw: unknown = await response.json();
  if (!Array.isArray(raw)) throw new Error("Hyperliquid candle format invalid");
  const seen = new Set<number>();
  const bars = raw.map(row => parseCandle(row, coin)).filter((b): b is Bar => b !== null)
    .sort((a, b) => a.t - b.t).filter(b => {
      if (seen.has(b.T)) return false;
      seen.add(b.T);
      return b.T < now;
    });
  if (!bars.length) throw new Error("No closed " + coin + " candles from Hyperliquid");
  return bars;
}
export async function fetchHistory(abort?: AbortSignal): Promise<PaperHistory> {
  const [btc, eth] = await Promise.all([
    fetchClosedBars("BTC", 90, abort),
    fetchClosedBars("ETH", 90, abort),
  ]);
  if (btc.length < 45 || eth.length < 45) throw new Error("Not enough verified 1h history");
  return { BTC: btc, ETH: eth };
}

function safeHistory(bars: readonly Bar[], now: number): Bar[] {
  const distinct = new Map<number, Bar>();
  for (const bar of bars) {
    if (isClosedBar(bar, now) && bar.T >= now - NINETY_DAYS - ONE_HOUR) {
      distinct.set(bar.T, bar);
    }
  }
  return [...distinct.values()].sort((a, b) => a.T - b.T);
}
function equityOf(initial: number, closed: readonly Trade[], active: readonly Trade[], price: Record<Coin, number>) {
  return initial +
    closed.reduce((sum, t) => sum + t.realizedPnl, 0) +
    active.reduce((sum, t) => sum + t.realizedPnl + unrealized(t, price[t.coin]), 0);
}
function ensureOnePerCoin(positions: readonly Trade[], coin: Coin) {
  return !positions.some(t => t.coin === coin && t.status === "OPEN");
}
/** Runs every historical entry on the following bar; no profitable-only sampling. */
function backtest(history: PaperHistory, now: number): { all: Trade[]; result: PaperStats } {
  const timeline = [...history.BTC, ...history.ETH].filter(b => b.T < now)
    .sort((a, b) => a.t - b.t || a.coin.localeCompare(b.coin));
  const seen: PaperHistory = { BTC: [], ETH: [] };
  const pending: Partial<Record<Coin, TradeSignal>> = {};
  const open: Trade[] = [];
  const closed: Trade[] = [];
  const price: Record<Coin, number> = { BTC: history.BTC[0]?.c ?? 0, ETH: history.ETH[0]?.c ?? 0 };
  for (const candle of timeline) {
    const coin = candle.coin;
    price[coin] = candle.c;
    const ready = pending[coin];
    // Signals are derived only from the bars preceding this entry candle.
    if (ready && open.length < CFG.max_open && ensureOnePerCoin(open, coin)) {
      const equity = Math.max(1, equityOf(CFG.initial_equity, closed, open, price));
      const opened = openTrade(ready, candle, equity, "BACKTEST", false);
      if (opened) open.push(opened);
    }
    delete pending[coin];
    const positionIndex = open.findIndex(t => t.coin === coin);
    if (positionIndex >= 0) {
      const updated = manage(open[positionIndex]!, candle);
      if (updated.status === "CLOSED") {
        closed.push(updated);
        open.splice(positionIndex, 1);
      } else open[positionIndex] = updated;
    }
    seen[coin].push(candle);
    if (seen[coin].length > 100) seen[coin].shift();
    if (open.length < CFG.max_open && ensureOnePerCoin(open, coin)) {
      const next = signal(seen[coin]);
      if (next) pending[coin] = next;
    }
  }
  return { all: closed, result: stats(closed) };
}

export function createSession(history: PaperHistory, id = "public-v1", now = Date.now()): PaperSession {
  const BTC = safeHistory(history.BTC, now);
  const ETH = safeHistory(history.ETH, now);
  if (BTC.length < 45 || ETH.length < 45) {
    throw new Error("90-day history insufficient for a verified backtest");
  }
  const historical = backtest({ BTC, ETH }, now);
  return {
    version: 1, id, createdAt: now, updatedAt: now,
    paused: false, pausedReason: null, gateTarget: 3, closedLive: 0,
    warmupLeft: CFG.warmup_n, initialEquity: CFG.initial_equity,
    equity: CFG.initial_equity,
    lastBar: { BTC: BTC.at(-1)!.T, ETH: ETH.at(-1)!.T },
    history: { BTC: BTC.slice(-100), ETH: ETH.slice(-100) },
    // The most recent 7 chronologically closed trades, WITHOUT profitable
    // outcome selection. Historical statistics cover the entire 90 days.
    historicalTrades: historical.all.slice(-7),
    historicalStats: historical.result,
    liveTrades: [], open: [],
    lastPrice: { BTC: BTC.at(-1)!.c, ETH: ETH.at(-1)!.c },
  };
}

/**
 * A LIVE fill is created only after a NEW hourly candle has been received.
 * Missed old candles are skipped, never replayed as prospective execution.
 * Repeated ticks for the same lastBar are no-ops.
 */
export function tick(session: PaperSession, incoming: Partial<PaperHistory>, now = Date.now()): PaperSession {
  if (session.paused) return session;
  const result: PaperSession = {
    ...session,
    history: { BTC: [...session.history.BTC], ETH: [...session.history.ETH] },
    lastBar: { ...session.lastBar },
    lastPrice: { ...session.lastPrice },
    liveTrades: [...session.liveTrades],
    open: [...session.open],
  };
  let changed = false;
  for (const coin of CFG.coins) {
    const recent = (incoming[coin] ?? []).filter(b =>
      isClosedBar(b, now) && b.T > result.lastBar[coin]).sort((a, b) => a.T - b.T);
    if (!recent.length) continue;
    // Never call the last 90 days' unobserved, missed candle stream LIVE.
    const bar = recent.at(-1)!;
    result.lastBar[coin] = bar.T;
    changed = true;
    if (bar.T < session.createdAt || now - bar.T > 2 * ONE_HOUR) {
      result.history[coin] = [...result.history[coin], ...recent].slice(-100);
      result.lastPrice[coin] = bar.c;
      continue;
    }
    const ix = result.open.findIndex(t => t.coin === coin);
    if (ix >= 0) {
      const updated = manage(result.open[ix]!, bar);
      if (updated.status === "CLOSED") {
        result.liveTrades.push(updated);
        result.open.splice(ix, 1);
        result.closedLive++;
        if (result.closedLive === 3 && (updated.pnl ?? 0) < 0) {
          result.gateTarget = 4;
        }
        if (result.closedLive >= result.gateTarget) {
          result.paused = true;
          result.pausedReason = "LIMIT_REACHED";
        }
      } else result.open[ix] = updated;
    }
    result.lastPrice[coin] = bar.c;
    result.history[coin] = [...result.history[coin], bar].slice(-100);
    if (result.paused || result.open.length >= CFG.max_open ||
        !ensureOnePerCoin(result.open, coin)) continue;
    const setup = signal(result.history[coin]);
    if (!setup) continue;
    // Model at decision time using the just-observed closed price. No
    // retroactive entry at the now-past opening price of the hourly candle.
    const mark: Bar = { ...bar, t: now, T: now + ONE_HOUR - 1,
      o: bar.c, h: bar.c, l: bar.c, c: bar.c };
    const sizeEquity = Math.max(1, equityOf(result.initialEquity,
      result.liveTrades, result.open, result.lastPrice));
    const trade = openTrade(setup, mark, sizeEquity, "LIVE", result.warmupLeft > 0);
    if (trade) {
      result.open.push(trade);
      result.warmupLeft = Math.max(0, result.warmupLeft - 1);
    }
  }
  if (!changed) return session;
  result.equity = equityOf(result.initialEquity,
    result.liveTrades, result.open, result.lastPrice);
  result.updatedAt = now;
  return result;
}

export function load(id = "public-v1"): PaperSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY_PREFIX + id);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;
    const state = value as Partial<PaperSession>;
    if (state.version !== 1 || state.id !== id ||
        typeof state.createdAt !== "number" || !Number.isFinite(state.createdAt) || !Array.isArray(state.liveTrades) ||
        !Array.isArray(state.open) || !Array.isArray(state.historicalTrades) ||
        !state.history || !state.lastBar || !state.lastPrice ||
        state.initialEquity !== CFG.initial_equity) return null;
    return state as PaperSession;
  } catch {
    return null;
  }
}
export function save(session: PaperSession): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(KEY_PREFIX + session.id, JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}
export function reset(id = "public-v1"): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(KEY_PREFIX + id);
}
export function sessionStats(session: PaperSession) {
  return { historical: session.historicalStats, live: stats(session.liveTrades) };
}
