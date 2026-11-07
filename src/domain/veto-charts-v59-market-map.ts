/**
 * V59: Read-only causal market map; nothing here creates levels or forecasts.
 * All evidence is tied to exactly the same closed-candle snapshot and
 * chartSliceKey already used by the parent workspace.
 */
import type { AutoChartInterval } from "./auto-chart-analysis.ts";
import type { ChartIntelligenceObject } from "./chart-intelligence.ts";
import type { ChartScenario } from "./chart-scenarios.ts";
import type { ChartStructure, SwingLabel } from "./veto-charts-structure.ts";
import type { V58ChartClarity } from "./veto-charts-v58-clarity.ts";

export type V59MarketPivot = {
  label: SwingLabel; price: number; time: number; confirmedTime: number;
};
export type V59MarketEvent = {
  label: "BOS" | "SHIFT?"; direction: "UP" | "DOWN";
  time: number; price: number; evidenceId: string;
};
export type V59MarketCondition = {
  id: string; direction: "ABOVE" | "BELOW"; price: number;
  opposingPrice: number | null; sourceObjectId: string;
};
export type V59MarketMap = {
  state: "WITHHELD" | "CURRENT_CLOSED_BAR" | "HISTORICAL_RECONSTRUCTION";
  high: V59MarketPivot | null; low: V59MarketPivot | null;
  event: V59MarketEvent | null;
  above: V59MarketCondition | null; below: V59MarketCondition | null;
  /** Product is a deterministic market research aid, never an entry/exit order. */
  reason: "READY" | "SOURCE_UNVERIFIED" | "INSUFFICIENT_STRUCTURE";
};
type Bar = {closeTime: number};
const finitePositive = (n: number): boolean => Number.isFinite(n) && n > 0;
export function buildV59MarketMap(input: {
  clarity: V58ChartClarity; structure: ChartStructure;
  scenarios: readonly ChartScenario[];
  objects: readonly ChartIntelligenceObject[];
  rows: readonly Bar[];
  symbol: string; interval: AutoChartInterval;
  sliceKey: string;
}): V59MarketMap {
  const {clarity,structure,scenarios,objects,rows,symbol,interval,sliceKey}=input;
  const empty: V59MarketMap = {
    state: clarity.state, high: null, low: null, event: null,
    above: null, below: null, reason: "SOURCE_UNVERIFIED",
  };
  if (clarity.state === "WITHHELD" || structure.status !== "READY" ||
    !clarity.lastCloseTime || !finitePositive(clarity.close ?? NaN) ||
    rows.length < 60 || rows.at(-1)?.closeTime !== clarity.lastCloseTime ||
    !sliceKey || !symbol || objects.length > 10_000 || scenarios.length > 1_000)
    return empty;

  // A pivot becomes known only after its 3-right-bars confirmation. Do not
  // label the final 3 unconfirmed bars as confirmed market structure.
  const pivots=structure.swings.filter(p =>
    p.kind === "high" || p.kind === "low").filter(p =>
    Number.isSafeInteger(p.index) && p.index >= 0 && p.index < rows.length &&
    Number.isSafeInteger(p.confirmedAtIndex) &&
    p.confirmedAtIndex > p.index && p.confirmedAtIndex < rows.length &&
    rows[p.index]?.closeTime === p.time &&
    finitePositive(p.price) &&
    rows[p.confirmedAtIndex]!.closeTime <= clarity.lastCloseTime!);
  const latest=(kind:"high"|"low"):V59MarketPivot|null=>{
    const p=[...pivots].reverse().find(x=>x.kind===kind);
    return p?{
      label:p.label,price:p.price,time:p.time,
      confirmedTime:rows[p.confirmedAtIndex]!.closeTime,
    }:null;
  };
  const closeTimes=new Set(rows.map(r=>r.closeTime));
  const consistent=(o:ChartIntelligenceObject,allowCandidate=false):boolean =>
    o.symbol===symbol && o.interval===interval &&
    o.source==="Hyperliquid/candleSnapshot" &&
    o.asOf===clarity.lastCloseTime!+1 &&
    (o.state==="ACTIVE"||o.state==="CONFIRMED"||
      (allowCandidate&&o.state==="CANDIDATE")) &&
    Number.isSafeInteger(o.confirmedAt) &&
    o.confirmedAt<=clarity.lastCloseTime!+1 &&
    finitePositive(o.price) &&
    o.anchors.length>0 &&
    o.anchors.every(a=>closeTimes.has(a.time)&&
      a.confirmedAt<=clarity.lastCloseTime!+1) &&
    o.candleRefs.every(t=>closeTimes.has(t));

  const observedEvents=[...structure.events].reverse().flatMap(event=>{
    if (!Number.isSafeInteger(event.index)||event.index<0||
      event.index>=rows.length||rows[event.index]?.closeTime!==event.time||
      !finitePositive(event.close) || event.time>clarity.lastCloseTime!)return [];
    const object=objects.find(o=>o.kind==="structure_event"&&
      o.confirmedAt===event.time&&o.price===event.close&&
      consistent(o,event.kind.startsWith("SHIFT_CANDIDATE_")));
    if(!object)return [];
    const direction=event.kind.endsWith("_UP")?"UP":"DOWN";
    return [{
      label:event.kind.startsWith("BOS_")?"BOS" as const:"SHIFT?" as const,
      direction:direction as "UP"|"DOWN",
      time:event.time,price:event.close,evidenceId:object.id,
    }];
  });

  const scenarioFor=(direction:"ABOVE"|"BELOW"):V59MarketCondition|null=>{
    const kind=direction==="ABOVE"?"resistance_zone":"support_zone";
    const candidates=scenarios.filter(s=>
      s.state==="CONDITIONAL"&&s.direction===direction&&
      s.confirmation==="TWO_FUTURE_CONSECUTIVE_CLOSES"&&
      s.source==="RECONSTRUCTED_CANDLE_SLICE"&&
      s.contextKey===sliceKey&&s.historicalOutcome===null&&
      Number.isFinite(s.trigger)&&finitePositive(s.trigger ?? NaN)&&
      Number.isSafeInteger(s.createdAt)&&s.createdAt===clarity.lastCloseTime!+1&&
      typeof s.evidenceObjectId==="string").flatMap(s=>{
        const source=objects.find(o=>o.id===s.evidenceObjectId &&
          o.kind===kind&&consistent(o)&&o.price===s.trigger);
        return source?[s]:[];
      });
    const s=candidates[0];
    if(!s||s.trigger==null||!s.evidenceObjectId)return null;
    const other=s.opposingEvidenceObjectId
      ?objects.find(o=>o.id===s.opposingEvidenceObjectId&&
        o.kind===(direction==="ABOVE"?"support_zone":"resistance_zone") &&
        consistent(o)&&o.price===s.invalidation):null;
    return {
      id:s.id,direction,price:s.trigger,sourceObjectId:s.evidenceObjectId,
      opposingPrice:other?.price??null,
    };
  };
  const high=latest("high"),low=latest("low"),event=observedEvents[0]??null;
  return {
    state:clarity.state,high,low,event,
    above:scenarioFor("ABOVE"),below:scenarioFor("BELOW"),
    reason:high||low||event?"READY":"INSUFFICIENT_STRUCTURE",
  };
}
