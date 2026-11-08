/** VETO Charts public, client-only paper demo session.
 * BACKTEST and LIVE are independent ledgers. Backtest entries use the next
 * candle's open; LIVE entries only occur after the new candle is observed.
 */
import {
  CFG, isClosedBar, manage, openTrade, signal, unrealized,
  type Bar, type Coin, type Trade, type TradeSignal,
} from "./engine.ts";
import { STRATEGIES, diagnostics, type StrategyId, type MarketDiagnostics } from "./strategies.ts";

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
  lastQuoteAt?: number | null;
  strategy?: StrategyId;
  research?: StrategyResearch[];
  marketDiagnostics?: Record<Coin, MarketDiagnostics>;
};

export type PaperHistory = Record<Coin, Bar[]>;
export type MarketQuote = { price: number; observedAt: number };
export type MarketQuotes = Partial<Record<Coin, MarketQuote>>;
export type StrategyResearch = {
  id: StrategyId;
  train: PaperStats;
  validation: PaperStats;
  all: PaperStats;
  maxDrawdownPct: number;
  expectancyR: number | null;
  sample: "LOW" | "MODERATE" | "HIGH";
};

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
  if (obj["s"] !== coin || obj["i"] !== "1h") return null;
  const bar: Bar = {
    coin, t: Number(obj["t"]), T: Number(obj["T"]), o: Number(obj["o"]),
    h: Number(obj["h"]), l: Number(obj["l"]), c: Number(obj["c"]), v: Number(obj["v"]),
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
/** Current perpetual reference marks: never substitute old hour-close as a LIVE entry. */
export async function fetchMarketQuotes(abort?: AbortSignal): Promise<MarketQuotes> {
  const response = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "metaAndAssetCtxs" }),
    ...(abort ? { signal: abort } : {}),
  });
  if (!response.ok) throw new Error("Hyperliquid mark HTTP " + response.status);
  const payload: unknown = await response.json();
  if (!Array.isArray(payload) || payload.length !== 2 ||
      !Array.isArray(payload[1]) || !payload[0] || typeof payload[0] !== "object") {
    throw new Error("Invalid public mark response");
  }
  const market = payload[0] as { universe?: unknown };
  if (!Array.isArray(market.universe) || market.universe.length !== payload[1].length) {
    throw new Error("Market metadata mismatch");
  }
  const marks: MarketQuotes = {};
  const observedAt = Date.now();
  for (let i = 0; i < market.universe.length; i++) {
    const identity: unknown = market.universe[i];
    if (!identity || typeof identity !== "object") continue;
    const coin = (identity as { name?: unknown }).name;
    if (coin !== "BTC" && coin !== "ETH") continue;
    const row: unknown = payload[1][i];
    if (!row || typeof row !== "object") continue;
    const price = Number((row as { midPx?: unknown; markPx?: unknown }).midPx ??
      (row as { markPx?: unknown }).markPx);
    if (Number.isFinite(price) && price > 0) {
      marks[coin] = { price, observedAt };
    }
  }
  if (!marks.BTC || !marks.ETH) throw new Error("Missing verified BTC/ETH public marks");
  return marks;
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
function backtest(history: PaperHistory, now: number, strategy: StrategyId): { all: Trade[]; result: PaperStats } {
  const timeline = [...history.BTC, ...history.ETH].filter(b => b.T < now)
    .sort((a, b) => a.t - b.t || a.coin.localeCompare(b.coin));
  const seen: PaperHistory = { BTC: [], ETH: [] };
  const pending: Partial<Record<Coin, TradeSignal>> = {};
  const open: Trade[] = [];
  const closed: Trade[] = [];
  const price: Record<Coin, number> = { BTC: history.BTC[0]?.c ?? 0, ETH: history.ETH[0]?.c ?? 0 };
  for (const candle of timeline) {
    const coin = candle.coin;
    // Before next-bar open, only the opening price is observable; never
    // size from the current bar close (which is future information).
    price[coin] = candle.o;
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
    price[coin] = candle.c;
    seen[coin].push(candle);
    if (seen[coin].length > 100) seen[coin].shift();
    if (open.length < CFG.max_open && ensureOnePerCoin(open, coin)) {
      const next = signal(seen[coin], strategy);
      if (next) pending[coin] = next;
    }
  }
  return { all: closed, result: stats(closed) };
}

/**
 * Registered models are evaluated on the SAME unfiltered date window.
 * The last 30 days are a later historical segment, not a prospective
 * out-of-sample forward record, and the user must not select a 'winner'
 * then claim the validation sample is independently confirmed.
 */
export function compareStrategies(history: PaperHistory, now = Date.now()): StrategyResearch[] {
  const boundary = now - 30 * 24 * ONE_HOUR;
  return STRATEGIES.map(model => {
    const result = backtest(history, now, model.id);
    const trainTrades = result.all.filter(t => t.closedAt !== null && t.closedAt < boundary);
    const validationTrades = result.all.filter(t => t.closedAt !== null && t.closedAt >= boundary);
    const train = stats(trainTrades), validation = stats(validationTrades);
    let equity: number = CFG.initial_equity, high = equity, drawdown = 0;
    for (const t of result.all) {
      equity += t.pnl ?? 0;
      high = Math.max(high, equity);
      if (high > 0) drawdown = Math.max(drawdown, 100 * (high - equity) / high);
    }
    const closedCount = validation.count;
    return {
      id: model.id, train, validation, all: result.result,
      maxDrawdownPct: drawdown,
      expectancyR: result.result.count > 0 ?
        result.result.totalR / result.result.count : null,
      sample: closedCount < 5 ? "LOW" : closedCount < 20 ? "MODERATE" : "HIGH",
    };
  });
}

export function createSession(history: PaperHistory, id = "public-v1", now = Date.now(), strategy: StrategyId = "AUTO_REGIME"): PaperSession {
  const BTC = safeHistory(history.BTC, now);
  const ETH = safeHistory(history.ETH, now);
  if (BTC.length < 45 || ETH.length < 45) {
    throw new Error("90-day history insufficient for a verified backtest");
  }
  const verified = { BTC, ETH };
  const research = compareStrategies(verified, now);
  const historical = backtest(verified, now, strategy);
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
    lastQuoteAt: null,
    strategy, research,
    marketDiagnostics: {
      BTC: diagnostics(BTC.slice(-120)), ETH: diagnostics(ETH.slice(-120)),
    },
  };
}

/**
 * A LIVE fill is created only after a NEW hourly candle has been received.
 * Missed old candles are skipped, never replayed as prospective execution.
 * Repeated ticks for the same lastBar are no-ops.
 */
export function tick(session: PaperSession, incoming: Partial<PaperHistory>, now = Date.now(), quotes: MarketQuotes = {}): PaperSession {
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
    const quote = quotes[coin];
    const quoteFresh = quote && Number.isFinite(quote.price) && quote.price > 0 &&
      Number.isFinite(quote.observedAt) && quote.observedAt <= now &&
      now - quote.observedAt <= 20_000;
    if (quoteFresh && result.lastPrice[coin] !== quote.price) {
      result.lastPrice[coin] = quote.price;
      result.lastQuoteAt = quote.observedAt;
      changed = true;
    }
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
    if (!quoteFresh) result.lastPrice[coin] = bar.c;
    result.history[coin] = [...result.history[coin], bar].slice(-100);
    result.marketDiagnostics = {
      ...(result.marketDiagnostics ?? {
        BTC: diagnostics(result.history.BTC), ETH: diagnostics(result.history.ETH),
      }),
      [coin]: diagnostics(result.history[coin].slice(-120)),
    };
    if (result.paused || result.open.length >= CFG.max_open ||
        !ensureOnePerCoin(result.open, coin)) continue;
    // A fresh closed hourly candle is a signal, NOT an executable price.
    // Entry requires a contemporaneously observed Hyperliquid public mid.
    if (!quoteFresh || quote.observedAt < bar.T || now - bar.T > 180_000 ||
        Math.abs(quote.price / bar.c - 1) > .025) continue;
    const setup = signal(result.history[coin], result.strategy ?? "SWING_BREAKOUT");
    if (!setup) continue;
    // Model at decision time using the just-observed closed price. No
    // retroactive entry at the now-past opening price of the hourly candle.
    const mark: Bar = { ...bar, t: now, T: now + ONE_HOUR - 1,
      o: quote.price, h: quote.price, l: quote.price, c: quote.price };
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
    const allowed = STRATEGIES.map(item => item.id);
    const selected = allowed.includes(state.strategy as StrategyId) ?
      state.strategy as StrategyId : "SWING_BREAKOUT";
    return {
      ...state, strategy: selected,
      research: Array.isArray(state.research) ? state.research : [],
      lastQuoteAt: state.lastQuoteAt ?? null,
      marketDiagnostics: state.marketDiagnostics ?? {
        BTC: diagnostics(state.history.BTC), ETH: diagnostics(state.history.ETH),
      },
    } as PaperSession;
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
