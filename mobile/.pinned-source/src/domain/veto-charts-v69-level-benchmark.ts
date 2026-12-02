/**
 * VETO Charts V69 — reproducible, historical RECONSTRUCTION (not live forecast).
 *
 * Re-analyzes each *closed-candle prefix* with the exact existing VETO AutoChart
 * algorithm. Compares nearest confirmed-pivot levels against rolling extrema and
 * seeded distance-similar placebo levels on PAIRED observations.
 *
 * Outcomes are inspected strictly AFTER the origin. Never represents levels
 * reconstructed today as prospective forecasts that existed at that time.
 * This module has no imports from Supabase, payment, AI or trading systems.
 */
import {
  analyzeAutoChart, closedAutoChartCandles, AUTO_CHART_INTERVALS,
  MIN_AUTO_CHART_READY_BARS,
  type AutoChartInterval, type AutoChartLevel,
} from "./auto-chart-analysis.ts";
import type { Candle } from "../data/market/market-intelligence.ts";

export const LEVEL_BENCHMARK_VERSION = "veto-levels-holdout/1.0" as const;
export const LEVEL_BENCHMARK_HORIZON = 8;
export const LEVEL_BENCHMARK_STEP = 4;
export const LEVEL_BENCHMARK_MIN_HOLDOUT_TOUCHES = 30;
export type BenchmarkMethod = "VETO" | "ROLLING20" | "PLACEBO";
export type BenchmarkSide = "support" | "resistance";
export type BenchmarkSplit = "TRAIN" | "HOLDOUT";
export type BenchmarkOutcome =
  "REACTED" | "BROKEN" | "UNRESOLVED" | "NOT_TOUCHED" | "GAPPED_PAST";

export type LevelBenchmarkObservation = {
  method: BenchmarkMethod;
  side: BenchmarkSide;
  split: BenchmarkSplit;
  originCloseTime: number;
  observedAsOf: number;
  level: number;
  closeAtOrigin: number;
  horizonBars: typeof LEVEL_BENCHMARK_HORIZON;
  barrier: number;
  outcome: BenchmarkOutcome;
  firstTouchCloseTime: number | null;
  outcomeCloseTime: number | null;
};

export type LevelBenchmarkStats = {
  trials: number;
  touched: number;
  reacted: number;
  broken: number;
  unresolved: number;
  notTouched: number;
  gappedPast: number;
  resolvedReactionShare: number | null;
};
export type BenchmarkSection = Record<BenchmarkMethod, LevelBenchmarkStats>;
export type LevelBenchmarkReport = {
  version: typeof LEVEL_BENCHMARK_VERSION;
  status: "WITHHELD" | "EXPLORATORY" | "INSUFFICIENT_HOLDOUT" | "REPORTABLE";
  reason: string;
  provenance: "RECONSTRUCTED_FROM_RECORDED_OHLCV";
  forwardPrediction: false;
  tradingAuthorized: false;
  interval: AutoChartInterval;
  bars: number;
  holdoutFrom: number | null;
  pairedOriginSides: number;
  train: BenchmarkSection;
  holdout: BenchmarkSection;
  observations: LevelBenchmarkObservation[];
  caveats: readonly string[];
};

const SIDES: readonly BenchmarkSide[] = ["support", "resistance"];
const MAX_BARS = 1800;
const CAVEATS = [
  "Reconstructed research, not previously published forecasts. No proof of prospective skill.",
  "Same origin, side and horizon are used for all three methods; horizons can overlap, so observations are NOT independent.",
  "Touch means future OHLCV range crosses the level. Success/failure uses future CLOSED prices only, after a touch.",
  "Reaction and break barriers use 0.5 ATR14 from the origin; no intrabar ordering or transaction PnL is inferred.",
  "Conditional reaction rate excludes non-touches, gaps and unresolved trials. Always disclose each denominator.",
  "PLACEBO distance = VETO distance × deterministic factor 0.75–1.25. It is not an independent economic strategy.",
  "Neither fees nor slippage nor latency are simulated. This is NOT a backtest of trading profitability.",
] as const;

function blankStats(): LevelBenchmarkStats {
  return { trials: 0, touched: 0, reacted: 0, broken: 0,
    unresolved: 0, notTouched: 0, gappedPast: 0,
    resolvedReactionShare: null };
}
function blankSection(): BenchmarkSection {
  return { VETO: blankStats(), ROLLING20: blankStats(), PLACEBO: blankStats() };
}
function report(
  interval: AutoChartInterval, reason: string, status: LevelBenchmarkReport["status"]="WITHHELD",
): LevelBenchmarkReport {
  return {
    version: LEVEL_BENCHMARK_VERSION, status, reason,
    provenance: "RECONSTRUCTED_FROM_RECORDED_OHLCV", forwardPrediction: false,
    tradingAuthorized: false, interval, bars: 0,
    holdoutFrom: null, pairedOriginSides: 0, train: blankSection(),
    holdout: blankSection(), observations: [], caveats: CAVEATS,
  };
}
function accumulate(rows: LevelBenchmarkObservation[], method: BenchmarkMethod): LevelBenchmarkStats {
  const stats = blankStats();
  for (const row of rows) {
    if (row.method !== method) continue;
    stats.trials++;
    switch (row.outcome) {
      case "REACTED": stats.reacted++; stats.touched++; break;
      case "BROKEN": stats.broken++; stats.touched++; break;
      case "UNRESOLVED": stats.unresolved++; stats.touched++; break;
      case "NOT_TOUCHED": stats.notTouched++; break;
      case "GAPPED_PAST": stats.gappedPast++; break;
    }
  }
  const resolved = stats.reacted + stats.broken;
  // With unresolved observations present, this is a conditional RESOLVED
  // outcome share, NOT "success rate of all touched levels".
  stats.resolvedReactionShare = resolved ? stats.reacted / resolved : null;
  return stats;
}
const section = (rows: LevelBenchmarkObservation[]): BenchmarkSection => ({
  VETO: accumulate(rows,"VETO"),
  ROLLING20: accumulate(rows,"ROLLING20"),
  PLACEBO: accumulate(rows,"PLACEBO"),
});
function fnvUnit(input: string): number {
  let h = 2166136261;
  for (let i=0; i<input.length; i++) {
    h = Math.imul(h ^ input.charCodeAt(i),16777619) >>> 0;
  }
  return h / 4294967296;
}
function nearest(levels: readonly AutoChartLevel[], close: number, side: BenchmarkSide): number | null {
  const candidates=levels.filter(x =>
    Number.isFinite(x.price) && x.price > 0 &&
    (side==="support" ? x.price < close : x.price > close) &&
    x.source==="confirmed_pivots" && x.touches >= 1 &&
    x.anchors?.length === x.touches);
  return candidates.length
    ? candidates.reduce((best,row)=>Math.abs(row.price-close)<Math.abs(best.price-close)?row:best).price
    : null;
}

/** Start with the first future bar, never the origin bar. A price gap past
 * the zone before a trade at its price is explicitly ineligible rather than a
 * fake contact. We don't order high/low intrabar; only CLOSE decides outcomes. */
export function classifyLevelOutcome(
  future: readonly Candle[], side: BenchmarkSide, level: number, atr: number,
): {outcome: BenchmarkOutcome; firstTouchCloseTime:number|null; outcomeCloseTime:number|null} {
  const empty = (outcome: BenchmarkOutcome, firstTouchCloseTime:number|null=null) =>
    ({outcome,firstTouchCloseTime,outcomeCloseTime:null});
  if (!(Number.isFinite(level)&&level>0&&Number.isFinite(atr)&&atr>0) ||
      future.length!==LEVEL_BENCHMARK_HORIZON) return empty("UNRESOLVED");
  let touchedAt: number | null = null;
  const buffer = Math.max(atr*0.5,level*0.00001);
  for(const bar of future){
    if(touchedAt===null){
      if(side==="support" && bar.high < level ||
         side==="resistance" && bar.low > level)
        return empty("GAPPED_PAST");
      if(!(bar.low <= level && bar.high >= level))continue;
      touchedAt=bar.closeTime;
    }
    if(side==="support" && bar.close>=level+buffer ||
       side==="resistance" && bar.close<=level-buffer)
      return {outcome:"REACTED",firstTouchCloseTime:touchedAt,outcomeCloseTime:bar.closeTime};
    if(side==="support" && bar.close<=level-buffer ||
       side==="resistance" && bar.close>=level+buffer)
      return {outcome:"BROKEN",firstTouchCloseTime:touchedAt,outcomeCloseTime:bar.closeTime};
  }
  return empty(touchedAt===null?"NOT_TOUCHED":"UNRESOLVED",touchedAt);
}

/** Strict OHLCV contract: any duplicate, gap, unsorted/future/unclosed bar
 * withholds the entire experiment. Never silently rewrites source history. */
function checkedBars(raw: readonly Candle[], interval: AutoChartInterval): Candle[] | null {
  if(!Array.isArray(raw)||raw.length<MIN_AUTO_CHART_READY_BARS+2*LEVEL_BENCHMARK_HORIZON||
     raw.length>MAX_BARS) return null;
  const span=AUTO_CHART_INTERVALS[interval];
  const last=raw.at(-1);
  if(!span||!last||!Number.isSafeInteger(last.closeTime)||last.closeTime<1)return null;

  // AutoChart intentionally keeps only the most recent 240 candles. Benchmark
  // reconstruction may need up to MAX_BARS historical origins: validate ALL
  // provider bars before using the research history instead of comparing a
  // truncated 240-bar slice against the full 241+ input and withholding it.
  for(let i=0;i<raw.length;i++){
    const b=raw[i]!;
    if(!b||!Number.isSafeInteger(b.openTime)||b.openTime<1||
       !Number.isSafeInteger(b.closeTime)||b.closeTime!==b.openTime+span-1||
       ![b.open,b.high,b.low,b.close].every(x=>Number.isFinite(x)&&x>0)||
       b.low>Math.min(b.open,b.close)||b.high<Math.max(b.open,b.close)||
       b.low>b.high||!Number.isFinite(b.volume)||b.volume<0||
       !Number.isFinite(b.trades)||b.trades<0||
       (i>0&&b.openTime!==raw[i-1]!.closeTime+1))return null;
  }
  // Cross-check the final window against the canonical candle validator; the
  // earlier portion was already strictly checked above, without downsampling.
  const recent=raw.slice(-240);
  const validated=closedAutoChartCandles(recent,interval,last.closeTime+1);
  if(validated.length!==recent.length)return null;
  for(let i=0;i<recent.length;i++){
    const a=validated[i]!,b=recent[i]!;
    if(a.openTime!==b.openTime||a.closeTime!==b.closeTime||
       a.open!==b.open||a.high!==b.high||a.low!==b.low||
       a.close!==b.close||a.volume!==b.volume||a.trades!==b.trades)return null;
  }
  return [...raw];
}

/**
 * Pre-registered static design: every 4th closed-candle origin, 8 future bars,
 * 70% chronological train, 8-bar embargo at the boundary, 30% untouched
 * holdout, fixed 0.5×ATR closed-close barrier. All methods evaluated on the
 * SAME eligible VETO origin/side; no hindsight selection of winning signals.
 */
export function benchmarkClosedCandleLevels(
  raw: readonly Candle[], interval: AutoChartInterval,
): LevelBenchmarkReport {
  if(!Object.hasOwn(AUTO_CHART_INTERVALS,interval))return report(interval,"UNSUPPORTED_INTERVAL");
  const rows=checkedBars(raw,interval);
  if(!rows)return report(interval,"INVALID_OR_INSUFFICIENT_CONTIGUOUS_CANDLES");
  const trainCut=Math.floor(rows.length*0.7);
  const testRows: LevelBenchmarkObservation[]=[];
  let paired=0;
  for(let origin=MIN_AUTO_CHART_READY_BARS-1;
      origin+LEVEL_BENCHMARK_HORIZON<rows.length;
      origin+=LEVEL_BENCHMARK_STEP){
    const split:BenchmarkSplit|null =
      origin + LEVEL_BENCHMARK_HORIZON < trainCut ? "TRAIN"
      : origin>=trainCut ? "HOLDOUT" : null;
    if(!split)continue; // prevent training labels from consuming holdout candles
    const current=rows[origin]!;
    const prefix=rows.slice(0,origin+1);
    // Fresh point-in-time analysis on exact observed prefix; this call NEVER
    // sees future OHLCV, even though evaluation below necessarily does.
    const model=analyzeAutoChart(prefix,interval,current.closeTime+1);
    if(model.status!=="READY"||!model.atr14||model.atr14<=0)continue;
    const window=prefix.slice(-20);
    const next=rows.slice(origin+1,origin+1+LEVEL_BENCHMARK_HORIZON);
    for(const side of SIDES){
      const veto=nearest(side==="support"?model.supports:model.resistances,current.close,side);
      if(veto===null)continue;
      const rolling=side==="support"?Math.min(...window.map(c=>c.low)):
        Math.max(...window.map(c=>c.high));
      if(!(rolling>0) || (side==="support"?rolling>=current.close:rolling<=current.close))
        continue;
      const distance=Math.abs(current.close-veto);
      const placeboDistance=distance*(0.75+0.5*fnvUnit(
        current.closeTime+":"+side+":veto-benchmark-v1"));
      const placebo=current.close+(side==="support"?-1:1)*placeboDistance;
      if(!(placebo>0))continue;
      paired++;
      const candidates:readonly [BenchmarkMethod,number][]=[
        ["VETO",veto],["ROLLING20",rolling],["PLACEBO",placebo],
      ];
      for(const [method,level] of candidates) {
        const result=classifyLevelOutcome(next,side,level,model.atr14);
        testRows.push({
          method,side,split,originCloseTime:current.closeTime,
          observedAsOf:current.closeTime+1,level,closeAtOrigin:current.close,
          horizonBars:LEVEL_BENCHMARK_HORIZON,barrier:model.atr14*0.5,
          ...result,
        });
      }
    }
  }
  const train=section(testRows.filter(row=>row.split==="TRAIN"));
  const holdout=section(testRows.filter(row=>row.split==="HOLDOUT"));
  const resolved=holdout.VETO.reacted+holdout.VETO.broken;
  const status: LevelBenchmarkReport["status"] =
    paired===0?"EXPLORATORY":resolved>=LEVEL_BENCHMARK_MIN_HOLDOUT_TOUCHES
    ? "REPORTABLE":"INSUFFICIENT_HOLDOUT";
  return {
    version:LEVEL_BENCHMARK_VERSION,status,
    reason:paired===0?"NO_PAIRED_ORIGINS":
      status==="REPORTABLE"?"HOLDOUT_DENOMINATOR_REACHED":
      "HOLDOUT_RESOLVED_SAMPLE_BELOW_30",
    provenance:"RECONSTRUCTED_FROM_RECORDED_OHLCV",
    forwardPrediction:false,tradingAuthorized:false,interval,bars:rows.length,
    holdoutFrom:rows[trainCut]!.closeTime,pairedOriginSides:paired,
    train,holdout,observations:testRows,caveats:CAVEATS,
  };
}
