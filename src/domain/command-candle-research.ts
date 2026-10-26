import type { PublicCandleObservation } from "./observed-closed-candles.ts";
import { PUBLIC_CANDLE_INTERVAL_MS } from "./observed-closed-candles.ts";

/** Server-computed, read-only RESEARCH levels from continuous closed 15m candles.
 * Not a prediction, exchange quote, verified trading edge or executable order.
 * The original VETO Trade Admission is a SEPARATE authority.
 */
export type CommandResearchLevel = {
  side: "LONG" | "SHORT";
  entry: number;
  stop: number;
  takeProfit1: number;
  takeProfit2: number;
  riskDistancePct: number;
  atr14: number;
  observedSwing: number;
  rrGross1: 1.5;
  rrGross2: 2.5;
  assumption: "LAST_COMPLETED_CLOSE_AND_20_BAR_SWING_WITH_ATR_BUFFER";
};
export type CommandResearchPlan = {
  kind: "VETO_CLOSED_CANDLE_RESEARCH_ONLY";
  provenance: "HYPERLIQUID_PUBLIC_15M_CLOSED_CANDLES";
  venue: "Hyperliquid";
  symbol: string;
  observedAt: number;
  createdAt: number;
  expiresAt: number;
  candleCount: number;
  lookbackBars: 20;
  atrBars: 14;
  marketReferenceClose: number;
  long: CommandResearchLevel | null;
  short: CommandResearchLevel | null;
  admissionVerified: false;
  allowsTrading: false;
  reasons: string[];
};

const n = (value: number): number => Number(value.toPrecision(11));
const finite = (value: number) => Number.isFinite(value) && value > 0;
const BACKWARD_MS = 32 * 60_000;
const LOOKBACK = 20;
const ATR_BARS = 14;
const MIN_BARS = 48;
const MAX_STOP_DISTANCE = .06;
const MIN_STOP_DISTANCE = .001;
const BUFFER_ATR = .2;

/** Strict, reproducible, gap-intolerant, bounded source validation. */
export function validateResearchCandles(rows: readonly PublicCandleObservation[], now: number): boolean {
  if (!Number.isFinite(now) || !Array.isArray(rows) || rows.length < MIN_BARS || rows.length > 100) return false;
  const slice = rows.slice(-MIN_BARS);
  let previous: PublicCandleObservation | null = null;
  for (const c of slice) {
    if (![c.at, c.completedAt, c.open,c.high,c.low,c.close,c.volume].every(Number.isFinite) ||
        !finite(c.open) || !finite(c.high) || !finite(c.low) || !finite(c.close) || c.volume < 0 ||
        c.low > Math.min(c.open,c.close) || c.high < Math.max(c.open,c.close) ||
        c.at % PUBLIC_CANDLE_INTERVAL_MS !== 0 ||
        Math.abs(c.completedAt - (c.at + PUBLIC_CANDLE_INTERVAL_MS - 1)) > 1 ||
        c.completedAt > now || previous && c.at - previous.at !== PUBLIC_CANDLE_INTERVAL_MS) return false;
    previous = c;
  }
  const last = slice.at(-1)!;
  return now >= last.completedAt && now - last.completedAt <= BACKWARD_MS;
}
function riskCandidate(side:"LONG"|"SHORT", entry:number, atr:number, pivot:number):CommandResearchLevel|null {
  const buffer = BUFFER_ATR * atr;
  const long = side === "LONG";
  const stop = long ? pivot - buffer : pivot + buffer;
  const distance = Math.abs(entry - stop);
  const pct = distance / entry;
  if (!finite(stop) || (long ? stop >= entry : stop <= entry) ||
      pct < MIN_STOP_DISTANCE || pct > MAX_STOP_DISTANCE || !finite(distance)) return null;
  const target1 = long ? entry + distance * 1.5 : entry - distance * 1.5;
  const target2 = long ? entry + distance * 2.5 : entry - distance * 2.5;
  if (!finite(target1) || !finite(target2)) return null;
  return {
    side, entry:n(entry),stop:n(stop),takeProfit1:n(target1),takeProfit2:n(target2),
    riskDistancePct:n(pct * 100),atr14:n(atr),observedSwing:n(pivot),
    rrGross1:1.5,rrGross2:2.5,
    assumption:"LAST_COMPLETED_CLOSE_AND_20_BAR_SWING_WITH_ATR_BUFFER",
  };
}
/** Never accepts or reflects a client "verified admission" flag. */
export function buildCommandCandleResearch(
  symbol: string, raw: readonly PublicCandleObservation[], now: number,
): CommandResearchPlan | null {
  if (!/^(BTC|ETH|SOL|BNB|XRP|DOGE|AVAX|LINK|SUI|AAVE)$/.test(symbol) ||
      !validateResearchCandles(raw,now)) return null;
  const candles = raw.slice(-MIN_BARS);
  const last = candles.at(-1)!;
  const close = last.close;
  let trSum = 0;
  for (let k=candles.length-ATR_BARS; k<candles.length; k++) {
    const c=candles[k]!;
    const prev=candles[k-1]!;
    trSum+=Math.max(c.high-c.low,Math.abs(c.high-prev.close),Math.abs(c.low-prev.close));
  }
  const atr=trSum/ATR_BARS;
  if (!finite(atr) || atr/close > .12) return null;
  const swing=candles.slice(-LOOKBACK);
  const swingLow=Math.min(...swing.map(c=>c.low));
  const swingHigh=Math.max(...swing.map(c=>c.high));
  const long=riskCandidate("LONG",close,atr,swingLow);
  const short=riskCandidate("SHORT",close,atr,swingHigh);
  if (!long && !short) return null;
  const nextClose = Math.ceil((last.completedAt+1) / PUBLIC_CANDLE_INTERVAL_MS) * PUBLIC_CANDLE_INTERVAL_MS + PUBLIC_CANDLE_INTERVAL_MS - 1;
  return {
    kind:"VETO_CLOSED_CANDLE_RESEARCH_ONLY", provenance:"HYPERLIQUID_PUBLIC_15M_CLOSED_CANDLES",
    venue:"Hyperliquid",symbol,observedAt:last.completedAt,createdAt:now,
    expiresAt:Math.min(now+5*60_000,nextClose+BACKWARD_MS),
    candleCount:candles.length,lookbackBars:20,atrBars:14,marketReferenceClose:n(close),
    long,short,admissionVerified:false,allowsTrading:false,
    reasons:[
      "RESEARCH_ONLY_NOT_TRADE_ADMISSION",
      "REFERENCE_ENTRY_FROM_LAST_COMPLETED_CLOSE_NOT_EXECUTABLE_QUOTE",
      "STOP_FROM_20_BAR_SWING_PLUS_0_2_ATR_BUFFER",
      "TARGETS_FIXED_1_5_AND_2_5_GROSS_R_NOT_STATISTICAL_FORECASTS",
      "EXCLUDES_FEES_SLIPPAGE_FUNDING_LIQUIDATION_AND_PORTFOLIO_RISK",
    ],
  };
}
