/**
 * VETO HELIX / RESEARCH CORE v0.1
 *
 * Deterministic, point-in-time candidate evaluation. Not an order generator.
 * No live or paper execution authority, no optimized/validated alpha claim.
 * All indicators use finished candles. Any missing, stale or inconsistent
 * evidence fails closed. Integration into a server Paper ledger is a separate gate.
 */
export type HelixSide = "LONG" | "SHORT";
export type HelixRegime = "UPTREND" | "DOWNTREND" | "UNCERTAIN";
export type HelixState = "WITHHELD" | "WAIT" | "CANDIDATE_LONG" | "CANDIDATE_SHORT";
export type HelixCandle = {
  openTime: number; open: number; high: number; low: number;
  close: number; volume: number;
};
export type HelixFrame = {
  symbol: "BTC" | "ETH" | "SOL";
  instrument: "PERPETUAL" | "SPOT";
  observedAt: number;
  asOf: number;
  daily: readonly HelixCandle[];
  fourHour: readonly HelixCandle[];
  book: {
    observedAt: number; bid: number; ask: number;
    depthUsd: number;
  };
  costs: {
    feeBpsPerSide: number; adverseSlippageBpsPerSide: number;
    fundingStressProxyBps: number | null;
  };
  equityUsd: number;
};
export type HelixResearchVerdict = {
  version: "HELIX_RESEARCH_V1";
  state: HelixState;
  reason: string;
  regime: HelixRegime | null;
  side: HelixSide | null;
  entryReference: number | null;
  invalidation: number | null;
  riskBudgetUsd: number | null;
  maximumNotionalUsd: number | null;
  modeledRoundTripCostBps: number | null;
  evidenceTime: number | null;
  paperAuthorized: false;
  liveAuthorized: false;
  validatedProfitability: false;
};
export const HELIX_PROTOCOL = Object.freeze({
  dailyFast: 50,
  dailySlow: 200,
  fourHourEma: 20,
  fourHourAtr: 14,
  breakoutWindow: 20,
  maxRiskPct: 0.25,
  maxGrossExposurePct: 25,
  maxSpreadBps: 12,
  minimumBookDepthUsd: 100_000,
  maxCostBps: 35,
  minimumVolFraction: 0.002,
  maximumVolFraction: 0.08,
  sourceMaxAgeMs: 120_000,
  bookMaxAgeMs: 20_000,
  maxFundingAbsoluteBps: 8,
  stopAtr: 2.5,
} as const);
const D = 86_400_000, H4 = 14_400_000;
const validNumber = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const mean = (rows: readonly number[]): number => rows.reduce((s, x) => s + x, 0) / rows.length;
function ema(rows: readonly number[], period: number, end: number): number {
  const k = 2 / (period + 1);
  let value = rows[0]!;
  for (let i = 1; i < end; i++) value = rows[i]! * k + value * (1 - k);
  return value;
}
function candlesValid(rows: readonly HelixCandle[], period: number, asOf: number, required: number): boolean {
  if (!Array.isArray(rows) || rows.length < required || rows.length > 20_000) return false;
  for (let i = 0; i < rows.length; i++) {
    if (!(i in rows)) return false;
    const b = rows[i];
    if (!b || ![b.openTime,b.open,b.high,b.low,b.close,b.volume].every(validNumber) ||
      !Number.isSafeInteger(b.openTime) || b.openTime <= 0 ||
      b.openTime % period !== 0 || b.openTime + period > asOf ||
      b.open <= 0 || b.close <= 0 || b.low <= 0 || b.volume < 0 ||
      b.high < Math.max(b.open,b.close,b.low) || b.low > Math.min(b.open,b.close) ||
      (i > 0 && b.openTime !== rows[i - 1]!.openTime + period)) return false;
  }
  return true;
}
function atr14(rows: readonly HelixCandle[]): number {
  const tails = rows.slice(-HELIX_PROTOCOL.fourHourAtr);
  return mean(tails.map((row,i) => {
    const prev = rows[rows.length - tails.length + i - 1]!.close;
    return Math.max(row.high-row.low,Math.abs(row.high-prev),Math.abs(row.low-prev));
  }));
}
export function evaluateHelixResearch(frame: HelixFrame): HelixResearchVerdict {
  const result: HelixResearchVerdict = {
    version:"HELIX_RESEARCH_V1",state:"WITHHELD",reason:"INVALID_INPUT",
    regime:null,side:null,entryReference:null,invalidation:null,
    riskBudgetUsd:null,maximumNotionalUsd:null,modeledRoundTripCostBps:null,
    evidenceTime:null,paperAuthorized:false,liveAuthorized:false,validatedProfitability:false,
  };
  const deny = (reason: string, state: HelixState = "WITHHELD"): HelixResearchVerdict =>
    ({...result,reason,state});
  if (!frame || !["BTC","ETH","SOL"].includes(frame.symbol) ||
      !["SPOT","PERPETUAL"].includes(frame.instrument) ||
      !validNumber(frame.asOf) || !validNumber(frame.observedAt) ||
      frame.asOf <= 0 || frame.observedAt > frame.asOf ||
      frame.asOf - frame.observedAt > HELIX_PROTOCOL.sourceMaxAgeMs) return deny("UNTRUSTED_SOURCE");
  if (!candlesValid(frame.daily,D,frame.asOf,201) ||
      !candlesValid(frame.fourHour,H4,frame.asOf,60)) return deny("MISSING_OR_INVALID_CLOSED_CANDLES");
  const lastDay = frame.daily.at(-1)!;
  const lastH4 = frame.fourHour.at(-1)!;
  if (frame.asOf-(lastDay.openTime+D)>D+HELIX_PROTOCOL.sourceMaxAgeMs ||
      frame.asOf-(lastH4.openTime+H4)>H4+HELIX_PROTOCOL.sourceMaxAgeMs)
    return deny("STALE_CANDLE_EVIDENCE");
  const book = frame.book;
  if (!book || ![book.observedAt,book.bid,book.ask,book.depthUsd].every(validNumber) ||
      book.observedAt > frame.asOf || frame.asOf-book.observedAt>HELIX_PROTOCOL.bookMaxAgeMs ||
      book.bid<=0 || book.ask<=book.bid || book.depthUsd<HELIX_PROTOCOL.minimumBookDepthUsd)
    return deny("BOOK_INSUFFICIENT_OR_STALE");
  const mid=(book.ask+book.bid)/2;
  const spread=(book.ask-book.bid)/mid*10_000;
  if (spread>HELIX_PROTOCOL.maxSpreadBps ||
      Math.abs(mid/lastH4.close-1)>0.08) return deny("SPREAD_OR_PRICE_DISLOCATION");
  const costs=frame.costs;
  if (!costs || !validNumber(costs.feeBpsPerSide) ||
      !validNumber(costs.adverseSlippageBpsPerSide) ||
      costs.feeBpsPerSide<0 || costs.adverseSlippageBpsPerSide<0 ||
      costs.feeBpsPerSide>100 || costs.adverseSlippageBpsPerSide>100 ||
      !validNumber(frame.equityUsd) || frame.equityUsd<100)
    return deny("UNVERIFIED_COSTS_OR_CAPITAL");
  // This is the observed published funding-rate proxy, NOT a prediction or settled cashflow.\n  // Unknown funding fails closed for perps: do not pretend settlement is free.
  if (frame.instrument==="PERPETUAL" &&
      (costs.fundingStressProxyBps===null ||
       !validNumber(costs.fundingStressProxyBps))) return deny("FUNDING_UNKNOWN");
  if (costs.fundingStressProxyBps!==null &&
      (!validNumber(costs.fundingStressProxyBps) ||
       Math.abs(costs.fundingStressProxyBps)>HELIX_PROTOCOL.maxFundingAbsoluteBps))
    return deny("FUNDING_STRESS");
  const grossCost=2*(costs.feeBpsPerSide+costs.adverseSlippageBpsPerSide)+spread+
    Math.abs(costs.fundingStressProxyBps??0);
  if (grossCost>HELIX_PROTOCOL.maxCostBps) return deny("EXECUTION_COST_TOO_HIGH");
  const daily=frame.daily.map(b=>b.close),hourly=frame.fourHour.map(b=>b.close);
  const fast=mean(daily.slice(-50)),slow=mean(daily.slice(-200));
  const prevFast=mean(daily.slice(-51,-1));
  const up=lastDay.close>slow&&fast>slow&&fast>prevFast;
  const down=lastDay.close<slow&&fast<slow&&fast<prevFast;
  const regime:HelixRegime=up?"UPTREND":down?"DOWNTREND":"UNCERTAIN";
  const wait=(reason:string):HelixResearchVerdict=>({...result,regime,state:"WAIT",reason,
    evidenceTime:lastH4.openTime+H4,modeledRoundTripCostBps:grossCost});
  if(regime==="UNCERTAIN")return wait("REGIME_UNCERTAIN");
  if(regime==="DOWNTREND"&&frame.instrument==="SPOT")return wait("SPOT_SHORT_NOT_ALLOWED");
  const atr=atr14(frame.fourHour),v=atr/lastH4.close;
  if (!validNumber(v)||v<HELIX_PROTOCOL.minimumVolFraction||v>HELIX_PROTOCOL.maximumVolFraction)
    return wait("VOLATILITY_OUTSIDE_POLICY");
  const ePrev=ema(hourly,HELIX_PROTOCOL.fourHourEma,hourly.length-1);
  const eNow=ema(hourly,HELIX_PROTOCOL.fourHourEma,hourly.length);
  const prior=frame.fourHour.slice(-HELIX_PROTOCOL.breakoutWindow-1,-1);
  const volumeThreshold=mean(prior.map(b=>b.volume));
  const priorHigh=Math.max(...prior.map(b=>b.high)),priorLow=Math.min(...prior.map(b=>b.low));
  const longTrend=up&&hourly.at(-2)!<=ePrev&&lastH4.close>eNow&&eNow>ePrev;
  const shortTrend=down&&hourly.at(-2)!>=ePrev&&lastH4.close<eNow&&eNow<ePrev;
  const longBreak=up&&lastH4.close>priorHigh+atr*0.1&&lastH4.volume>=volumeThreshold;
  const shortBreak=down&&lastH4.close<priorLow-atr*0.1&&lastH4.volume>=volumeThreshold;
  const side:HelixSide|null=(longTrend||longBreak)?"LONG":(shortTrend||shortBreak)?"SHORT":null;
  if(!side)return wait("NO_CONFIRMED_ENTRY");
  // Stretched entries and expected cost pressure must veto chasing.
  if (Math.abs(mid-lastH4.close)>atr*0.5) return wait("ENTRY_REFERENCE_TOO_DISTANT");
  const stop=side==="LONG"?mid-atr*HELIX_PROTOCOL.stopAtr:mid+atr*HELIX_PROTOCOL.stopAtr;
  if(stop<=0)return wait("INVALID_STOP");
  const riskBudget=frame.equityUsd*HELIX_PROTOCOL.maxRiskPct/100;
  const lossFraction=Math.abs(mid-stop)/mid+grossCost/10_000;
  const notional=Math.min(frame.equityUsd*HELIX_PROTOCOL.maxGrossExposurePct/100,
    riskBudget/lossFraction);
  if(!validNumber(notional)||notional<=0)return wait("RISK_BUDGET_UNAVAILABLE");
  return {...result,state:side==="LONG"?"CANDIDATE_LONG":"CANDIDATE_SHORT",
    regime,side,reason:longTrend||shortTrend?"TREND_RECLAIM":"CONFIRMED_BREAKOUT",
    entryReference:mid,invalidation:stop,riskBudgetUsd:riskBudget,
    maximumNotionalUsd:notional,modeledRoundTripCostBps:grossCost,
    evidenceTime:lastH4.openTime+H4};
}
