/**
 * VETO Paper Strategy Arena / read-only owner-scoped comparisons.
 *
 * Observed server marks are the only performance source. We do not backfill,
 * interpolate, annualize, or label a hypothetical execution as real trading.
 * Changes to modeled fees are one-off sensitivities, NOT a re-run of trading.
 */
export type PaperArenaMark = {
  slot: string;
  equity_usd: number;
  price: number;
  decision: string;
  reason: string;
};
export type PaperArenaFill = {
  id: string;
  created_at: string;
  side: string;
  notional_usd: number;
  modeled_price: number;
  qty: number;
  fee_usd: number;
  realized_pnl_delta: number;
  reason: string;
};
export type PaperArenaRun = {
  id: string;
  symbol: string;
  strategy: string;
  status: "RUNNING" | "PAUSED" | "HALTED";
  initial: number;
  equity: number | null;
  high_water: number;
  last_tick: string | null;
  marks: PaperArenaMark[];
  fills: PaperArenaFill[];
};
type CleanMark = { time: number; equity: number };
const num = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const equityMark = (mark: PaperArenaMark): CleanMark | null => {
  const time = Date.parse(mark.slot);
  return num(time) && time > 0 && num(mark.equity_usd) && mark.equity_usd > 0
    ? {time, equity: mark.equity_usd} : null;
};
function cleanMarks(run: PaperArenaRun): CleanMark[] {
  const byTime = new Map<number, number>();
  for (const mark of run.marks) {
    const parsed = equityMark(mark);
    // Any malformed, off-minute, or contradictory duplicate source observation
    // invalidates this *comparison*. Never silently keep the better-looking mark.
    if (!parsed || parsed.time % 60_000 !== 0) return [];
    const old = byTime.get(parsed.time);
    if (old !== undefined && old !== parsed.equity) return [];
    byTime.set(parsed.time, parsed.equity);
  }
  return Array.from(byTime, ([time,equity])=>({time,equity})).sort((a,b)=>a.time-b.time);
}
export function runMarkFresh(run: PaperArenaRun, now: number, maxAgeMs = 180_000): boolean {
  const at = Date.parse(run.last_tick ?? "");
  return num(now) && num(at) && at > 0 && at <= now + 5000
    && now - at >= -5000 && now - at < maxAgeMs;
}
export function paperArenaStats(run: PaperArenaRun, now: number) {
  const observations = cleanMarks(run);
  let peak = observations[0]?.equity ?? null;
  let drawdownPct: number | null = null;
  for (const mark of observations) {
    peak = peak === null ? mark.equity : Math.max(peak,mark.equity);
    const drop = peak > 0 ? (peak-mark.equity)/peak*100 : 0;
    drawdownPct = drawdownPct === null ? drop : Math.max(drawdownPct,drop);
  }
  const closes = run.fills.filter(f=>(f.side==="CLOSE"||f.side==="BUY_TO_COVER")
    && num(f.realized_pnl_delta));
  const positive = closes.filter(f=>f.realized_pnl_delta>0).length;
  const fresh = runMarkFresh(run,now);
  const initial = Number(run.initial);
  const equity = fresh && num(run.equity) && run.equity >= 0 ? run.equity : null;
  const returnPct = equity !== null && num(initial) && initial>0
    ? (equity/initial-1)*100 : null;
  return {fresh,equity,returnPct,drawdownPct,
    closed:closes.length,winning:positive,
    winRate:closes.length ? positive/closes.length*100 : null,
    samples:observations.length,
    firstAt:observations[0]?.time ?? null,
    lastAt:observations.at(-1)?.time ?? null};
}

/**
 * Only runs on the same instrument with >=3 identical observed UTC timestamps.
 * Normalizes both returns to the first SHARED sample, never their own launch
 * date, so late starts do not create misleading overlapping equity curves.
 */
export function sharedPaperEquitySeries(runs: readonly PaperArenaRun[]): Array<Record<string, number>> {
  if(runs.length < 2 || runs.length > 3 || new Set(runs.map(r=>r.symbol)).size!==1 ||
     new Set(runs.map(r=>r.id)).size!==runs.length)
    return [];
  const sorted = runs.map(run=>cleanMarks(run));
  const lookup = sorted.map(marks => new Map(marks.map(mark=>[mark.time,mark.equity])));
  const shared = sorted[0]!.map(m=>m.time).filter(time=>lookup.every(m=>m.has(time)));
  // Never bridge unobserved minute slots with a visually misleading line.
  let contiguous: number[] = [];
  for(const time of shared) {
    if(contiguous.length && time-contiguous[contiguous.length-1]! !== 60_000)
      contiguous=[];
    contiguous.push(time);
  }
  if(contiguous.length<3) return [];
  // Baselines MUST come from the first displayed point, not a truncated
  // earlier mark. This also preserves 0% at the left edge after retention.
  const window=contiguous.slice(-240);
  const baseline = lookup.map(m=>m.get(window[0]!)!);
  if(baseline.some(v=>v<=0))return [];
  return window.map(time=>{
    const record: Record<string,number>={at:time};
    for(let i=0;i<runs.length;i++) {
      const mark=lookup[i]!.get(time)!;
      record[runs[i]!.id]=(mark / baseline[i]! - 1)*100;
    }
    return record;
  });
}
/**
 * Additional adverse execution costs *on top* of the already-modeled
 * baseline 10 bps fees and 5 bps slippage.
 *
 * Keeps every original decision, fill size and mark unchanged. This is a
 * static sensitivity check, not a replay with changed execution decisions.
 */
export function incrementalPaperCostStress(
  run: PaperArenaRun, now: number, extraBps: number,
): {base: number; extra: number; stressed: number} | null {
  if(!num(extraBps) || extraBps<0 || extraBps>100 || !runMarkFresh(run,now)
      || !num(run.equity) || run.equity<0) return null;
  let extra = 0;
  for(const fill of run.fills) {
    if (!["BUY","CLOSE","SELL_SHORT","BUY_TO_COVER"].includes(fill.side) || !num(fill.notional_usd)
      || fill.notional_usd<0) return null;
    extra+=fill.notional_usd*extraBps/10_000;
  }
  if (!num(extra))return null;
  return {base:run.equity,extra,stressed:run.equity-extra};
}

/**
 * Exactly the overlapping, contiguous source-observed minute samples shown in
 * the existing Arena chart. No per-account prehistory, interpolation or
 * profitable-strategy ranking is permitted in this comparison.
 */
export function matchedPaperWindow(runs:readonly PaperArenaRun[]):{
 eligible:boolean;reason:"NEED_MULTIPLE_RUNS"|"NEED_SHARED_MARKS"|
   "NEED_30_SHARED_MINUTES"|"DESCRIPTIVE_ONLY";
 firstAt:number|null;lastAt:number|null;commonMinutes:number;
 readouts:Array<{id:string;strategy:string;initial:number;
   commonReturnPct:number;commonMaxDrawdownPct:number}>;
}{
 const empty=(reason:"NEED_MULTIPLE_RUNS"|"NEED_SHARED_MARKS"|
   "NEED_30_SHARED_MINUTES")=>({
   eligible:false,reason,firstAt:null,lastAt:null,commonMinutes:0,readouts:[],
 });
 if(runs.length<2)return empty("NEED_MULTIPLE_RUNS");
 if(runs.length>3||new Set(runs.map(r=>r.id)).size!==runs.length||
    new Set(runs.map(r=>r.symbol)).size!==1)return empty("NEED_SHARED_MARKS");
 const series=sharedPaperEquitySeries(runs);
 if(series.length<3)return empty("NEED_SHARED_MARKS");
 if(series.length<30){
   return {eligible:false,reason:"NEED_30_SHARED_MINUTES" as const,
     firstAt:series[0]!["at"]!,lastAt:series.at(-1)!["at"]!,commonMinutes:series.length,
     readouts:[]};
 }
 const readouts=runs.map(run=>{
   let peak=1,maxDrawdown=0;
   for(const point of series){
     const value=1+point[run.id]!/100;
     peak=Math.max(peak,value);
     if(peak>0)maxDrawdown=Math.max(maxDrawdown,(peak-value)/peak*100);
   }
   return {id:run.id,strategy:run.strategy,initial:run.initial,
     commonReturnPct:series.at(-1)![run.id]!,
     commonMaxDrawdownPct:maxDrawdown};
 });
 return {eligible:true,reason:"DESCRIPTIVE_ONLY" as const,
   firstAt:series[0]!["at"]!,lastAt:series.at(-1)!["at"]!,
   commonMinutes:series.length,readouts};
}
