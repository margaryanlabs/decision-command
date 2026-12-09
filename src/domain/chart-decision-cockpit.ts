import type { Candle } from "../data/market/market-intelligence.ts";
import { AUTO_CHART_INTERVALS, analyzeNativeFixedChart, type AutoChartInterval, type AutoChartVolatility, type AutoChartVolumeActivity } from "./auto-chart-analysis.ts";
import { type ChartContext, type ChartCandleSource } from "./chart-intelligence.ts";
import { chartCandleSourceForSymbol } from "./chart-venue-capabilities.ts";
import { type ChartScenario } from "./chart-scenarios.ts";
import { analyzeChartStructure } from "./veto-charts-structure.ts";
import type {ChartCandleVenue} from "./chart-native-intervals.ts";

export type SetupState = "WATCHING" | "CONFIRMING" | "CONFIRMED" | "INVALIDATED" | "EXPIRED" | "DATA_UNAVAILABLE";
type SetupEvent = { at: number; state: SetupState; reason: "ORIGIN" | "FIRST_CLOSE" | "BREAK_FAILED" | "TWO_CLOSES" | "OPPOSITE_LEVEL" | "HORIZON" };
const barKey = (bar: Candle) =>
  [bar.openTime, bar.open, bar.high, bar.low, bar.close, bar.volume, bar.trades].join("|");

export type TrackedChartSetup = {
  scenario: ChartScenario;
  symbol: string;
  interval: AutoChartInterval;
  source: ChartCandleSource;
  origin: number;
  frozen: ReadonlyMap<number, string>;
  targets: { price: number; evidenceId: string }[];
};

export function trackChartSetup(context: ChartContext, scenario: ChartScenario, sliceKey: string): TrackedChartSetup | null {
  if (context.replaying || context.result.status !== "READY" || scenario.state !== "CONDITIONAL" ||
      scenario.contextKey !== sliceKey || scenario.createdAt !== context.asOf || scenario.trigger == null ||
      scenario.direction == null || context.result.lastCloseTime == null) return null;
  const source = chartCandleSourceForSymbol(context.symbol);
  const origin = context.result.lastCloseTime;
  if (context.result.rows.at(-1)?.closeTime !== origin || context.asOf !== origin + 1 ||
      !Number.isFinite(scenario.trigger) || scenario.trigger <= 0 ||
      (scenario.direction !== "ABOVE" && scenario.direction !== "BELOW") ||
      scenario.source !== "RECONSTRUCTED_CANDLE_SLICE" ||
      scenario.confirmation !== "TWO_FUTURE_CONSECUTIVE_CLOSES" || scenario.horizonBars !== 12) return null;
  const kind = scenario.direction === "ABOVE" ? "resistance_zone" : "support_zone";
  const eligible = (item:ChartContext["objects"][number]) =>
    item.source === source && item.symbol === context.symbol && item.interval === context.interval &&
    (item.state === "ACTIVE" || item.state === "CONFIRMED") &&
    Number.isFinite(item.price) && item.price > 0 &&
    Number.isSafeInteger(item.confirmedAt) && item.confirmedAt <= origin &&
    item.anchors.length > 0 &&
    item.anchors.every(anchor => Number.isSafeInteger(anchor.time) &&
      Number.isSafeInteger(anchor.confirmedAt) && anchor.time <= anchor.confirmedAt && anchor.confirmedAt <= origin) &&
    item.candleRefs.every(time => Number.isSafeInteger(time) && time <= origin);
  const triggers = context.objects.filter(item => item.id === scenario.evidenceObjectId);
  if (triggers.length !== 1 || !eligible(triggers[0]!) ||
      triggers[0]!.kind !== kind || triggers[0]!.price !== scenario.trigger) return null;
  const opposing = context.objects.filter(item => item.id === scenario.opposingEvidenceObjectId);
  if (scenario.invalidation !== null ?
      opposing.length !== 1 || !eligible(opposing[0]!) || opposing[0]!.kind === kind ||
      opposing[0]!.kind !== (kind === "resistance_zone" ? "support_zone" : "resistance_zone") ||
      opposing[0]!.price !== scenario.invalidation ||
      (scenario.direction === "ABOVE" ? scenario.invalidation >= scenario.trigger : scenario.invalidation <= scenario.trigger)
      : scenario.opposingEvidenceObjectId !== null) return null;
  const objects = [...triggers, ...opposing];
  const targetObjects = context.objects.filter(item =>
    item.kind === kind && eligible(item));
  const refs = new Set([origin, ...[...objects, ...targetObjects].flatMap(item => [...item.candleRefs, ...item.anchors.flatMap(a => [a.time, a.confirmedAt])])]);
  const frozen = new Map(context.result.rows.filter(bar => refs.has(bar.closeTime)).map(bar => [bar.closeTime, barKey(bar)]));
  if (frozen.size !== refs.size) return null;
  return { scenario: { ...scenario }, symbol: context.symbol, interval: context.interval, source, origin, frozen,
    targets: targetObjects.map(item => ({ price: item.price, evidenceId: item.id })) };
}

type Evaluation = {
  state: SetupState;
  events: SetupEvent[];
  confirmed: Candle | null;
  evidenceIssue: "REVISED" | "GAP" | "SOURCE" | "INVALID_BAR" | null;
};

/** Evaluate against the original hypothesis and a closed prefix for the exact market. */
export function evaluateChartSetup(track: TrackedChartSetup, context: ChartContext, ready: boolean): Evaluation {
  const events: SetupEvent[] = [{ at: track.origin + 1, state: "WATCHING", reason: "ORIGIN" }];
  const unavailable = (issue: NonNullable<Evaluation["evidenceIssue"]>): Evaluation =>
    ({ state: "DATA_UNAVAILABLE", events, confirmed: null, evidenceIssue: issue });
  if (!ready || context.replaying || context.symbol !== track.symbol || context.interval !== track.interval ||
      context.result.status !== "READY" || chartCandleSourceForSymbol(context.symbol) !== track.source)
    return unavailable("SOURCE");
  const span = AUTO_CHART_INTERVALS[track.interval];
  const last = context.result.lastCloseTime;
  if(!Number.isSafeInteger(span)||span<=0||!Number.isSafeInteger(track.origin)||
    !Number.isSafeInteger(context.asOf)||last===null||!Number.isSafeInteger(last)||
    context.asOf!==last+1||last<track.origin||(last-track.origin)%span!==0||
    (track.origin+1)%span!==0)return unavailable("SOURCE");
  const validBar=(b:Candle)=>Number.isSafeInteger(b.openTime)&&b.openTime>0&&
    Number.isSafeInteger(b.closeTime)&&b.closeTime===b.openTime+span-1&&b.openTime%span===0&&
    [b.open,b.high,b.low,b.close].every(v=>Number.isFinite(v)&&v>0)&&
    b.high>=Math.max(b.open,b.close)&&b.low<=Math.min(b.open,b.close)&&
    Number.isFinite(b.volume)&&b.volume>=0&&Number.isSafeInteger(b.trades)&&b.trades>=0;
  const candles = new Map<number, Candle>();
  for (const bar of context.result.rows) {
    if(!bar||!Number.isSafeInteger(bar.closeTime))return unavailable("INVALID_BAR");
    if (bar.closeTime >= context.asOf) continue;
    if(!validBar(bar))return unavailable("INVALID_BAR");
    const prior = candles.get(bar.closeTime);
    if (prior && barKey(prior) !== barKey(bar)) return unavailable("REVISED");
    candles.set(bar.closeTime, bar);
  }
  for (const [time, original] of track.frozen) {
    const bar = candles.get(time);
    if (!bar) return unavailable("GAP");
    if (barKey(bar) !== original) return unavailable("REVISED");
  }
  if(!candles.has(last))return unavailable("GAP");
  const long = track.scenario.direction === "ABOVE";
  const trigger = track.scenario.trigger!;
  const invalidation = track.scenario.invalidation;
  let state: SetupState = "WATCHING";
  let confirmed: Candle | null = null;
  const transition = (bar: Candle, next: SetupState, reason: SetupEvent["reason"]) => {
    events.push({ at: bar.closeTime + 1, state: next, reason });
    return next;
  };
  for (let i = 1; i <= track.scenario.horizonBars && track.origin + span * i <= last; i++) {
    const bar = candles.get(track.origin + span * i);
    if (!bar) return unavailable("GAP");
    const beyond = long ? bar.close > trigger : bar.close < trigger;
    if (invalidation != null && (long ? bar.close <= invalidation : bar.close >= invalidation)) {
      state = transition(bar, "INVALIDATED", "OPPOSITE_LEVEL");
      break;
    }
    if (!confirmed && i < track.scenario.horizonBars) {
      if (state === "CONFIRMING" && beyond) {
        confirmed = bar;
        state = transition(bar, "CONFIRMED", "TWO_CLOSES");
      } else if (beyond) {
        state = transition(bar, "CONFIRMING", "FIRST_CLOSE");
      } else if (state === "CONFIRMING") {
        state = transition(bar, "WATCHING", "BREAK_FAILED");
      }
    }
    if (i === track.scenario.horizonBars) state = transition(bar, "EXPIRED", "HORIZON");
  }
  return { state, events, confirmed, evidenceIssue: null };
}

/** Read-only lifecycle projection from re-evaluated events, not a stored outcome.
 * A failed first break is a challenge, not terminal invalidation. */
export function summarizeHypothesisLifecycle(track:TrackedChartSetup,evaluation:Evaluation){
  const unavailable=evaluation.evidenceIssue!==null||evaluation.state==="DATA_UNAVAILABLE";
  const failedBreaks=unavailable?null:evaluation.events.filter(e=>e.reason==="BREAK_FAILED").length;
  const firstConfirmation=unavailable?null:evaluation.events.find(e=>e.reason==="TWO_CLOSES")?.at??null;
  const lastEvent=unavailable?null:evaluation.events.at(-1)??null;
  const state:"INSUFFICIENT"|"INVALIDATED"|"EXPIRED"|"CONFIRMED"|"ACTIVE"|"CHALLENGED"|"WAITING"=unavailable?"INSUFFICIENT":evaluation.state==="INVALIDATED"?"INVALIDATED":
    evaluation.state==="EXPIRED"?"EXPIRED":evaluation.state==="CONFIRMED"?"CONFIRMED":
    evaluation.state==="CONFIRMING"?"ACTIVE":failedBreaks!==null&&failedBreaks>0?"CHALLENGED":"WAITING";
  return {state,failedBreaks,firstConfirmation,lastEvent,origin:track.origin+1,
    evidenceIssue:evaluation.evidenceIssue,authorizesTrade:false as const,historicalPerformanceVerified:false as const};
}

/** Terminal observation review. Recompute from the original frozen hypothesis
 * and current closed prefix; never trust a saved outcome or infer causation. */
export function chartSetupAutopsy(track:TrackedChartSetup,context:ChartContext,ready:boolean){
  const evaluation=evaluateChartSetup(track,context,ready);
  const base={symbol:track.symbol,interval:track.interval,origin:track.origin+1,
    authorizesTrade:false as const,causalAttribution:false as const,realizedPnl:null};
  if(evaluation.evidenceIssue!==null||evaluation.state==="DATA_UNAVAILABLE")
    return {...base,status:"INSUFFICIENT" as const,evidenceIssue:evaluation.evidenceIssue,review:null};
  if(evaluation.state!=="INVALIDATED"&&evaluation.state!=="EXPIRED")
    return {...base,status:"OPEN" as const,evidenceIssue:null,review:null};
  const terminal=evaluation.events.at(-1);
  const first=evaluation.events.find(e=>e.reason==="TWO_CLOSES");
  const span=AUTO_CHART_INTERVALS[track.interval];
  const terminalBar=terminal?context.result.rows.find(b=>b.closeTime===terminal.at-1):undefined;
  const original=context.result.rows.find(b=>b.closeTime===track.origin);
  if(!terminal||!terminalBar||!original)
    return {...base,status:"INSUFFICIENT" as const,evidenceIssue:"GAP" as const,review:null};
  const change=(terminalBar.close-original.close)/original.close*100;
  const outcome:"INVALIDATED_AFTER_CONFIRMATION"|"INVALIDATED_BEFORE_CONFIRMATION"|"EXPIRED_AFTER_CONFIRMATION"|"EXPIRED_UNCONFIRMED"=evaluation.state==="INVALIDATED"?(first?"INVALIDATED_AFTER_CONFIRMATION":"INVALIDATED_BEFORE_CONFIRMATION"):
    first?"EXPIRED_AFTER_CONFIRMATION":"EXPIRED_UNCONFIRMED";
  return {...base,status:"RECONSTRUCTED" as const,evidenceIssue:null,review:{
    outcome,terminalAt:terminal.at,terminalClose:terminalBar.close,
    terminalReason:terminal.reason,observedBars:(terminalBar.closeTime-track.origin)/span,
    trigger:track.scenario.trigger,invalidation:track.scenario.invalidation,
    firstConfirmationAt:first?.at??null,
    failedBreaks:evaluation.events.filter(e=>e.reason==="BREAK_FAILED").length,
    originToTerminalPricePct:Number.isFinite(change)?change:null,
  }};
}

/** Session-only memory receipt. Capture the actually evaluated candle prefix,
 * not a claimed previous outcome. A revision is not a new market event. */
export function captureHypothesisRevision(track:TrackedChartSetup,context:ChartContext,ready:boolean){
  const evaluation=evaluateChartSetup(track,context,ready);
  const identity=JSON.stringify([track.symbol,track.interval,track.source,track.origin,
    track.scenario.id,track.scenario.contextKey,track.scenario.direction,track.scenario.trigger,
    track.scenario.invalidation,track.scenario.horizonBars,track.scenario.algorithmVersion,
    track.scenario.evidenceObjectId,track.scenario.opposingEvidenceObjectId,
    [...track.frozen].sort((a,b)=>a[0]-b[0]),track.targets.map(t=>[t.evidenceId,t.price]).sort()]);
  const lifecycle=summarizeHypothesisLifecycle(track,evaluation);
  const end=evaluation.state==="INVALIDATED"||evaluation.state==="EXPIRED"
    ?evaluation.events.at(-1)!.at-1:context.asOf-1;
  const evidence=evaluation.evidenceIssue===null
    ?[...new Map(context.result.rows.filter(b=>b.closeTime>track.origin&&b.closeTime<=end)
      .map(b=>[b.closeTime,barKey(b)])).entries()].sort((a,b)=>a[0]-b[0]):[];
  return {identity,cutoff:context.asOf,state:lifecycle.state,evidenceIssue:evaluation.evidenceIssue,
    evidence,authorizesTrade:false as const};
}
export type HypothesisRevisionReceipt=ReturnType<typeof captureHypothesisRevision>;
export function compareHypothesisRevisions(previous:HypothesisRevisionReceipt,current:HypothesisRevisionReceipt){
  const base={previousState:previous.state,currentState:current.state,previousCutoff:previous.cutoff,
    currentCutoff:current.cutoff,authorizesTrade:false as const,persisted:false as const};
  if(previous.identity!==current.identity)return {...base,kind:"DIFFERENT_HYPOTHESIS" as const,changedBars:[] as number[]};
  if(!Number.isSafeInteger(previous.cutoff)||!Number.isSafeInteger(current.cutoff)||current.cutoff<previous.cutoff)
    return {...base,kind:"CLOCK_REGRESSION" as const,changedBars:[] as number[]};
  if(current.evidenceIssue!==null)return {...base,kind:current.evidenceIssue==="REVISED"?"EVIDENCE_CONFLICT" as const:"INSUFFICIENT" as const,changedBars:[] as number[]};
  if(previous.evidenceIssue!==null)return {...base,kind:"RECOVERED" as const,changedBars:[] as number[]};
  const currentBars=new Map(current.evidence);
  const changedBars=previous.evidence.filter(([t,key])=>currentBars.has(t)&&currentBars.get(t)!==key).map(([t])=>t);
  // Check common evidence first. If a correction changes the terminal point,
  // do not count the omitted tail as a new market event.
  if(changedBars.length)return {...base,kind:"EVIDENCE_REVISED" as const,changedBars};
  if(previous.evidence.some(([t])=>!currentBars.has(t)))return {...base,kind:"INSUFFICIENT" as const,changedBars:[] as number[]};
  const kind=previous.state!==current.state?"STATE_CHANGED" as const:
    current.evidence.length>previous.evidence.length?"EVIDENCE_EXTENDED" as const:"UNCHANGED" as const;
  return {...base,kind,changedBars:[] as number[]};
}

export function chartSetupPlan(track: TrackedChartSetup, evaluation: Evaluation) {
  if (evaluation.state !== "CONFIRMED" || evaluation.evidenceIssue !== null || !evaluation.confirmed || track.scenario.invalidation == null) return null;
  if(track.scenario.direction!=="ABOVE"&&track.scenario.direction!=="BELOW")return null;
  if(![track.scenario.trigger,evaluation.confirmed.close,track.scenario.invalidation].every(price=>typeof price==="number"&&Number.isFinite(price)&&price>0))return null;
  const closed = evaluation.confirmed;
  const trigger = track.scenario.trigger!;
  const long = track.scenario.direction === "ABOVE";
  const entry = [Math.min(trigger, closed.close), Math.max(trigger, closed.close)] as const;
  const worst = entry[long ? 1 : 0];
  const stop = track.scenario.invalidation;
  const risk = Math.abs(worst - stop);
  const stopPct=risk/worst*100;
  if (!(Number.isFinite(risk)&&risk > 0 && Number.isFinite(stopPct) && stopPct>0 && (long ? stop < entry[0] : stop > entry[1]))) return null;
  const targets = [...new Map(track.targets.filter(target => Number.isFinite(target.price)&&target.price>0&&typeof target.evidenceId==="string"&&target.evidenceId.length>0&&(long ? target.price > worst : target.price < worst)&&Number.isFinite(Math.abs(target.price-worst)/risk))
    .sort((a, b) => Math.abs(a.price - worst) - Math.abs(b.price - worst))
    .map(target => [target.price, target.evidenceId] as const)).entries()].slice(0, 3)
    .map(([price, evidenceId]) => ({ price, evidenceId, rewardRisk: Math.abs(price - worst) / risk }));
  return { entry, worst, stop, risk, stopPct, targets };
}

/** Compare only a current, settled native interval. Close is the exclusive
 * boundary used in the existing MTF receipt, not the exchange's inclusive T. */
export function cockpitTimeframeCurrent(close:number,interval:AutoChartInterval,now:number):boolean{
  const span=AUTO_CHART_INTERVALS[interval];
  if(!Number.isSafeInteger(span)||span<=0||!Number.isSafeInteger(close)||close<=0||
    !Number.isSafeInteger(now)||now<close||close%span!==0)return false;
  return close>=Math.floor((now-2000)/span)*span;
}
/** A receipt is valid only against an actual observation clock, never a future timestamp. */
export function cockpitMtfReceiptCurrent(observedAt:number,now:number):boolean{
  return Number.isSafeInteger(observedAt)&&observedAt>0&&Number.isSafeInteger(now)&&now>=observedAt&&now-observedAt<120_000;
}
export function cockpitMtfScope(symbol:string,interval:AutoChartInterval,sliceKey:string,spot:boolean,owner:string|null):string{
  return JSON.stringify([symbol,interval,sliceKey,spot,owner]);
}
export function cockpitTimeframe(rows: readonly Candle[], interval: AutoChartInterval, asOf: number, venue:ChartCandleVenue="hyperliquid") {
  if(!Array.isArray(rows)||!Number.isSafeInteger(asOf)||asOf<=0)return null;
  // Use the same strict fixed-duration geometry and OHLCV admission as the
  // native chart. A forming or later candle cannot influence a closed prefix.
  // Malformed timestamps are not silently discarded as future observations.
  const prefix=rows.filter(row=>!row||!Number.isSafeInteger(row.closeTime)||row.closeTime<asOf);
  const result = analyzeNativeFixedChart(prefix,venue,interval,asOf);
  if (result.status !== "READY" || result.lastCloseTime == null ||
      !cockpitTimeframeCurrent(result.lastCloseTime+1,interval,asOf)) return null;
  const structure = analyzeChartStructure(result);
  const latestEvent = structure.events.at(-1);
  const latestFailure = structure.failedBreaks?.at(-1);
  return { direction: result.direction, close: result.lastCloseTime + 1,
    support: result.supports[0]?.price ?? null, resistance: result.resistances[0]?.price ?? null,
    atr: result.atr14, rsi: result.rsi14,
    volatility: result.volatility ?? null, volumeActivity: result.volumeActivity ?? null,
    swingState: structure.latestSwingState === "UNAVAILABLE" ? null : structure.latestSwingState,
    latestEvent: latestEvent ? { kind: latestEvent.kind, time: latestEvent.time } : null,
    latestFailure: latestFailure ? { direction: latestFailure.direction, time: latestFailure.time } : null,
  };
}

export const COCKPIT_MTF_INTERVALS = ["5m", "15m", "1h", "4h", "1d"] as const;
type MtfDirection = "UP" | "DOWN" | "RANGE";
export function summarizeCockpitTimeframes(frames: readonly {
  interval: AutoChartInterval;
  view: { direction: MtfDirection | null } | null;
}[]) {
  const counts = { UP: 0, DOWN: 0, RANGE: 0 };
  for (const interval of COCKPIT_MTF_INTERVALS) {
    const matches = frames.filter(frame => frame.interval === interval);
    // Duplicate receipts are ambiguous, not additional votes.
    const direction = matches.length === 1 ? matches[0]?.view?.direction : null;
    if (direction === "UP" || direction === "DOWN" || direction === "RANGE") counts[direction]++;
  }
  const total = COCKPIT_MTF_INTERVALS.length;
  const covered = counts.UP + counts.DOWN + counts.RANGE;
  const state: "CONFLICT"|"INCOMPLETE"|"ALIGNED_UP"|"ALIGNED_DOWN"|"RANGE"|"MIXED" = counts.UP && counts.DOWN ? "CONFLICT"
    : covered !== total ? "INCOMPLETE"
    : counts.UP === total ? "ALIGNED_UP"
    : counts.DOWN === total ? "ALIGNED_DOWN"
    : counts.RANGE === total ? "RANGE"
    : "MIXED";
  return { state, covered, total, counts };
}

/** Descriptive breadth, never an independent vote or a comparison of absolute RV
 * across unequal horizons. Each regime compares only its own timeframe baseline. */
export function summarizeCockpitActivity(frames: readonly {
  interval: AutoChartInterval;
  view: { close: number; volatility?: AutoChartVolatility | null; volumeActivity?: AutoChartVolumeActivity | null } | null;
}[], now:number) {
  const volatility = { EXPANDING:0, COMPRESSING:0, STABLE:0, FLAT:0, FROM_FLAT:0 };
  const volume = { ELEVATED:0, LOW:0, TYPICAL:0, NO_ACTIVITY:0, FROM_ZERO:0 };
  const finite = (v:unknown): v is number => typeof v==="number"&&Number.isFinite(v)&&v>=0;
  for (const interval of COCKPIT_MTF_INTERVALS) {
    const matches=frames.filter(f=>f.interval===interval);
    const view=matches.length===1?matches[0]?.view:null;
    if(!view||!cockpitTimeframeCurrent(view.close,interval,now))continue;
    const span=AUTO_CHART_INTERVALS[interval],v=view.volatility,a=view.volumeActivity;
    const same=(x:{intervalMs:number;lastCloseTime:number})=>x.intervalMs===span&&x.lastCloseTime===view.close-1;
    if(v&&same(v)&&v.windowBars===20&&finite(v.realized20Pct)&&finite(v.previousRealized20Pct)&&finite(v.normalizedAtr14Pct)){
      const raw=v.previousRealized20Pct>0?v.realized20Pct/v.previousRealized20Pct:null;
      const ratio=raw!==null&&Number.isFinite(raw)?raw:null;
      const expected=v.previousRealized20Pct===0?(v.realized20Pct===0?"FLAT":"FROM_FLAT"):raw!>=1.5?"EXPANDING":raw!<=2/3?"COMPRESSING":"STABLE";
      if(v.regime===expected&&v.ratio===ratio)volatility[expected]++;
    }
    if(a&&same(a)&&a.baselineBars===20&&finite(a.lastBaseVolume)&&finite(a.priorMeanBaseVolume)){
      const raw=a.priorMeanBaseVolume>0?a.lastBaseVolume/a.priorMeanBaseVolume:null;
      const ratio=raw!==null&&Number.isFinite(raw)?raw:null;
      const expected=a.lastBaseVolume===0?"NO_ACTIVITY":a.priorMeanBaseVolume===0?"FROM_ZERO":raw!>=2?"ELEVATED":raw!<=0.5?"LOW":"TYPICAL";
      if(a.activity===expected&&a.relativeVolume===ratio)volume[expected]++;
    }
  }
  const volatilityCovered=Object.values(volatility).reduce((a,b)=>a+b,0);
  const volumeCovered=Object.values(volume).reduce((a,b)=>a+b,0);
  return {total:COCKPIT_MTF_INTERVALS.length,volatilityCovered,volumeCovered,volatility,volume,
    volatilityState:volatility.EXPANDING&&volatility.COMPRESSING?"MIXED":volatilityCovered!==COCKPIT_MTF_INTERVALS.length?"INCOMPLETE":
      volatility.EXPANDING===COCKPIT_MTF_INTERVALS.length?"ALL_EXPANDING":volatility.COMPRESSING===COCKPIT_MTF_INTERVALS.length?"ALL_COMPRESSING":"DIVERSE_OR_STABLE",
    independentConfirmation:false as const,authorizesTrade:false as const};
}

/** Observed price excursion from the confirmation close, on subsequent settled bars. */
export function chartSetupExcursion(track: TrackedChartSetup, evaluation: Evaluation, context: ChartContext) {
  const confirmation = evaluation.confirmed;
  if (!confirmation || evaluation.evidenceIssue || context.symbol !== track.symbol ||
      context.interval !== track.interval || context.replaying) return null;
  const span = AUTO_CHART_INTERVALS[track.interval];
  const finalEvent = evaluation.events.at(-1);
  const terminal = finalEvent?.state === "INVALIDATED" || finalEvent?.state === "EXPIRED";
  const end = Math.min(context.asOf - 1, context.result.lastCloseTime ?? 0,
    terminal ? finalEvent.at - 1 : track.origin + track.scenario.horizonBars * span);
  const bars = new Map(context.result.rows.map(bar => [bar.closeTime, bar]));
  let favorable = 0;
  let adverse = 0;
  let count = 0;
  const long = track.scenario.direction === "ABOVE";
  const base = confirmation.close;
  if (!(base > 0 && Number.isFinite(base))) return null;
  for (let closeTime = confirmation.closeTime + span; closeTime <= end; closeTime += span) {
    const bar = bars.get(closeTime);
    if (!bar || !Number.isFinite(bar.high) || !Number.isFinite(bar.low)) return null;
    favorable = Math.max(favorable, 100 * (long ? bar.high - base : base - bar.low) / base);
    adverse = Math.max(adverse, 100 * (long ? base - bar.low : bar.high - base) / base);
    count++;
  }
  return count ? { bars: count, favorable, adverse, terminal } : null;
}
