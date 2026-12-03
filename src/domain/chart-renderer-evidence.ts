import type { Candle } from "../data/market/market-intelligence.ts";
import {buildChartIntelligence,type ChartCandleSource,type ChartIntelligenceObject} from "./chart-intelligence.ts";
import {analyzeNativeFixedChart,type AutoChartInterval,type AutoChartResult} from "./auto-chart-analysis.ts";
import { chartStructureBreakVisual } from "./chart-structure-visual.ts";
import {nativeCandleSpan,type NativeChartInterval,type ChartCandleVenue} from "./chart-native-intervals.ts";
import {analyzeChartStructure} from "./veto-charts-structure.ts";
import {isChartMarketCoin} from "./veto-market-catalog.ts";

export type RendererEvidence<I extends NativeChartInterval=AutoChartInterval> = ChartIntelligenceObject<I> & {
  line: { from: number; to: number; startPrice: number; endPrice: number } | null;
};
export type RendererEvidenceContext<I extends NativeChartInterval=AutoChartInterval> = {
  symbol: string;
  interval: I;
  source: ChartCandleSource;
  asOf: number;
};

/** Geometry only: no reanalysis, generated prices, identity changes or future bars.
 * Unsupported objects are explicit so a partial Canvas renderer cannot silently
 * replace a complete terminal. Use the same registry for selection and evidence. */
export function projectRendererEvidence<I extends NativeChartInterval>(
  rows: readonly Candle[],
  objects: readonly ChartIntelligenceObject<I>[],
  context: RendererEvidenceContext<I>,
  includeExtended = false,
) {
  const observedRows = new Map(rows.filter(row => row.closeTime < context.asOf)
    .map(row => [row.closeTime, row]));
  const observed = new Map([...observedRows].map(([time,row])=>[time,row.openTime]));
  const projected: RendererEvidence<I>[] = [];
  const unsupportedIds: string[] = [];
  const withheldIds: string[] = [];
  const validPrice = (price: number) => Number.isFinite(price) && price > 0;
  for (const object of objects) {
    if (object.symbol !== context.symbol || object.interval !== context.interval ||
        object.source !== context.source || object.asOf !== context.asOf ||
        !Number.isSafeInteger(context.asOf) || !Number.isSafeInteger(object.confirmedAt) ||
        object.confirmedAt >= context.asOf ||
        !observed.has(object.confirmedAt) || !validPrice(object.price) ||
        !object.anchors.length ||
        !object.anchors.every(anchor => {
          const row=observedRows.get(anchor.time);
          return !!row && observed.has(anchor.confirmedAt) &&
            anchor.time<=anchor.confirmedAt && anchor.confirmedAt<=object.confirmedAt &&
            validPrice(anchor.price) && [row.high,row.low,row.close].includes(anchor.price) &&
            object.candleRefs.includes(anchor.time) && object.candleRefs.includes(anchor.confirmedAt);
        }) ||
        !object.candleRefs.length || !object.candleRefs.every(time => observed.has(time))) {
      withheldIds.push(object.id);
      continue;
    }
    if (object.kind === "support_zone" || object.kind === "resistance_zone") {
      projected.push({ ...object, line: null });
      continue;
    }
    if (object.kind !== "trendline") {
      if (includeExtended) projected.push({ ...object, line: null });
      else unsupportedIds.push(object.id);
      continue;
    }
    const first = object.anchors[0]!;
    const from = observed.get(first.time);
    const to = observed.get(object.endTime);
    if (from == null || to == null || from >= to || !validPrice(object.endPrice)) {
      withheldIds.push(object.id);
      continue;
    }
    projected.push({ ...object, line: { from, to, startPrice: first.price, endPrice: object.endPrice } });
  }
  return { projected, unsupportedIds, withheldIds };
}

/** A renderer-neutral, timestamp-based representation of the existing layers.
 * Fibonacci prices are supplied by the verified analyzer, never recomputed
 * by a renderer. This contract does not imply that a renderer paints all layers. */
export type RendererLayer =
  | { kind: "zone"; id: string; price: number; band: [number, number] | null; confirmedAt: number }
  | { kind: "segment"; id: string; line: NonNullable<RendererEvidence["line"]>; confirmedAt: number }
  | { kind: "swing"; id: string; at: number; price: number; label: string; confirmedAt: number }
  | { kind: "structure"; id: string; from: number; to: number; boundaryPrice: number; closePrice: number; label: string; candidate: boolean; confirmedAt: number }
  | { kind: "fibonacci"; id: string; from: number; levels: {ratio: number; price: number}[]; confirmedAt: number };

export function projectRendererLayers<I extends NativeChartInterval>(
  result: AutoChartResult,
  objects: readonly ChartIntelligenceObject<I>[],
  context: RendererEvidenceContext<I>,
  visibleLastCloseTime: number | null,
) {
  const layers: RendererLayer[] = [];
  if (result.status !== "READY" || visibleLastCloseTime == null ||
      !Number.isFinite(visibleLastCloseTime) || visibleLastCloseTime >= context.asOf)
    return { layers, withheldIds: objects.map(o => o.id) };
  const rows = result.rows;
  const observed = new Map(rows.map(row => [row.closeTime,row.openTime]));
  if (!observed.has(visibleLastCloseTime))
    return { layers, withheldIds: objects.map(o => o.id) };
  const base = projectRendererEvidence(rows, objects, context, true);
  const withheldIds = [...base.withheldIds];
  for (const o of base.projected) {
    // A confirmed object may still carry later evidence or a later breach.
    // An ordinary historical pan is not a point-in-time recomputation.
    if (o.confirmedAt > visibleLastCloseTime ||
        o.candleRefs.some(time=>time>visibleLastCloseTime) ||
        (o.kind==="trendline"&&o.state==="BROKEN"&&o.endTime>visibleLastCloseTime)) {
      withheldIds.push(o.id); continue;
    }
    const common = { id: o.id, confirmedAt: o.confirmedAt };
    if (o.kind.endsWith("zone")) {
      const band = o.band && o.band.every(p => Number.isFinite(p) && p > 0) &&
        o.band[0] < o.band[1] ? o.band : null;
      layers.push({ ...common, kind:"zone",price:o.price,band });
    } else if (o.kind === "trendline" && o.line) {
      layers.push({ ...common, kind:"segment",line:o.line });
    } else if (o.kind === "swing" && o.anchors.length === 1) {
      const a=o.anchors[0]!;
      layers.push({ ...common,kind:"swing",at:observed.get(a.time)!,price:a.price,label:o.label });
    } else if (o.kind === "structure_event") {
      const end = rows.findIndex(row => row.closeTime === visibleLastCloseTime);
      const e = chartStructureBreakVisual(o, rows, 0, end);
      if (e) layers.push({ ...common,kind:"structure",from:observed.get(e.pivotTime)!,
        to:observed.get(e.eventTime)!,boundaryPrice:e.boundaryPrice,closePrice:e.closePrice,
        label:e.label,candidate:e.candidate });
      else withheldIds.push(o.id);
    } else if (o.kind === "fibonacci") {
      const swing=result.swing;
      const [a,b]=o.anchors;
      const levels=result.fibonacci;
      if (o.anchors.length !== 2 || !a || !b || !swing ||
          a.time !== swing.startTime || b.time !== swing.endTime ||
          a.price !== swing.startPrice || b.price !== swing.endPrice ||
          !levels.length || !levels.every(f=>Number.isFinite(f.ratio)&&Number.isFinite(f.price)&&f.price>0)) {
        withheldIds.push(o.id); continue;
      }
      layers.push({...common,kind:"fibonacci",from:observed.get(a.time)!,
        levels:levels.map(f=>({ratio:f.ratio,price:f.price}))});
    } else withheldIds.push(o.id);
  }
  return {layers,withheldIds};
}

/** Read-only native evidence adapter. Never grants strategy/scenario admission.
 * Source identity belongs to the supplied exact provider snapshot. */
export function buildNativeChartEvidence<I extends NativeChartInterval>(rows:readonly Candle[],symbol:string,
  venue:ChartCandleVenue,interval:I,observedAt:number){
  if(!isChartMarketCoin(symbol)||nativeCandleSpan(venue,interval)===null||
    (venue==="hyperliquid"?symbol.startsWith("BINANCE:"):
      !(venue==="binance-spot"?/^BINANCE:SPOT:[A-Z0-9]{3,32}$/:/^BINANCE:USDM:[A-Z0-9]{3,32}$/).test(symbol)))return null;
  const result=analyzeNativeFixedChart(rows,venue,interval,observedAt);
  if(result.status!=="READY"||result.lastCloseTime===null)return null;
  const source:ChartCandleSource=venue==="hyperliquid"?"Hyperliquid/candleSnapshot":"Binance/klines";
  const context:RendererEvidenceContext<I>={symbol,interval,source,asOf:result.lastCloseTime+1};
  const objects=buildChartIntelligence(result,analyzeChartStructure(result),symbol,interval,context.asOf,source);
  const projection=projectRendererLayers(result,objects,context,result.lastCloseTime);
  return {result,context,objects,projection};
}


/** A research cursor identifies an exact observed close, not merely the
 * last surviving row of an analyzer that discarded invalid input. */
export function nativeEvidenceMatchesClose(
  result:Pick<AutoChartResult,"status"|"lastCloseTime"|"rows">,
  expectedClose:number|null|undefined,asOf:number,replaying:boolean,
):boolean{
  return result.status==="READY"&&typeof expectedClose==="number"&&
    Number.isSafeInteger(expectedClose)&&expectedClose>0&&Number.isSafeInteger(asOf)&&
    expectedClose<asOf&&result.lastCloseTime===expectedClose&&
    result.rows.at(-1)?.closeTime===expectedClose&&(!replaying||asOf===expectedClose+1);
}


/** Shared read-only evidence receipt for all native intervals. The visible
 * right edge is a disclosure cutoff, not a new analyzer input or trade gate. */
export function chartTechnicalEvidenceReceipt<I extends NativeChartInterval>(input:{
  result:AutoChartResult;context:RendererEvidenceContext<I>;registry:readonly ChartIntelligenceObject<I>[];
  selectedId:string|null;visibleClose:number|null;trusted:boolean;
}){
  const {result,context,registry,selectedId,visibleClose,trusted}=input;
  if(!trusted||!selectedId||result.status!=="READY"||result.lastCloseTime===null||
    result.lastCloseTime+1!==context.asOf||result.rows.at(-1)?.closeTime!==result.lastCloseTime||
    visibleClose===null||!result.rows.some(row=>row.closeTime===visibleClose))return null;
  const matches=registry.filter(o=>o.id===selectedId);
  if(matches.length!==1)return null;
  const o=matches[0]!;
  if(o.asOf!==context.asOf||o.state==="BROKEN"||o.confirmedAt>visibleClose||
    o.endTime>visibleClose||o.algorithmVersion!=="veto-chart-objects/10.1"||
    !o.anchors.every(a=>{
      const row=result.rows[a.index];
      return !!row&&row.closeTime===a.time&&a.confirmedAt<=visibleClose&&
        [row.high,row.low,row.close].includes(a.price);
    })||o.candleRefs.some(t=>t>visibleClose))return null;
  const verified=projectRendererLayers(result,[o],context,visibleClose);
  if(verified.layers.length!==1||verified.withheldIds.length)return null;
  const refs=new Set(o.candleRefs);
  return {object:o,layer:verified.layers[0]!,bars:result.rows.filter(row=>refs.has(row.closeTime)),
    state:o.state==="CANDIDATE"?"CANDIDATE" as const:"VERIFIED" as const,
    tradeAuthorized:false as const};
}


/** Research-only Cockpit projection. Do not run the legacy scenario/plan
 * engine for unsupported intervals. A historical pan is not a Replay. */
export function chartResearchCockpit<I extends NativeChartInterval>(input:{
  result:AutoChartResult;context:RendererEvidenceContext<I>;registry:readonly ChartIntelligenceObject<I>[];
  visibleClose:number|null;trusted:boolean;replaying:boolean;
}){
  const {result,context,registry,visibleClose,trusted,replaying}=input;
  const base={decision:"WAIT" as const,tradeAuthorized:false as const};
  if(!trusted||result.status!=="READY"||result.lastCloseTime===null||
    result.lastCloseTime+1!==context.asOf||result.rows.at(-1)?.closeTime!==result.lastCloseTime||
    !Number.isFinite(result.latestPrice)||result.latestPrice===null||result.latestPrice<=0)
    return {...base,state:"UNVERIFIED" as const,observation:null};
  if(visibleClose!==result.lastCloseTime)
    return {...base,state:"HISTORICAL_VIEW" as const,observation:null};
  const close=result.latestPrice;
  const boundaries=registry.filter(o=>(o.kind==="support_zone"||o.kind==="resistance_zone")&&
    (o.state==="ACTIVE"||o.state==="CONFIRMED"))
    .flatMap(o=>chartTechnicalEvidenceReceipt({...input,selectedId:o.id})?[o]:[]);
  const support=boundaries.filter(o=>o.kind==="support_zone"&&o.price<close)
    .sort((a,b)=>b.price-a.price||a.id.localeCompare(b.id))[0]??null;
  const resistance=boundaries.filter(o=>o.kind==="resistance_zone"&&o.price>close)
    .sort((a,b)=>a.price-b.price||a.id.localeCompare(b.id))[0]??null;
  return {...base,state:replaying?"REPLAY" as const:"OBSERVATION" as const,
    observation:{close,closeTime:result.lastCloseTime,direction:result.direction,rsi:result.rsi14,
      atr:result.atr14,support,resistance}};
}


/** Two verified structural observations may agree or conflict. A range
 * or missing observation is never a directional confirmation. */
export function researchTimeframeRelation(
  a:{direction:AutoChartResult["direction"]}|null,b:{direction:AutoChartResult["direction"]}|null,
):"ALIGNED"|"CONFLICT"|"MIXED"|"UNAVAILABLE"{
  if(!a?.direction||!b?.direction)return "UNAVAILABLE";
  if(a.direction==="RANGE"||b.direction==="RANGE")return "MIXED";
  return a.direction===b.direction?"ALIGNED":"CONFLICT";
}


/** Research hypotheses are not executable scenarios. Both boundaries must
 * exist around the observed close, and each comes from the verified registry. */
export function researchConditionalCases<I extends NativeChartInterval>(
  input:Parameters<typeof chartResearchCockpit<I>>[0],
){
  const model=chartResearchCockpit(input),o=model.observation;
  if(!o||!o.support||!o.resistance)return [];
  const base={symbol:input.context.symbol,interval:input.context.interval,source:input.context.source,
    origin:o.closeTime,confirmation:"TWO_FUTURE_CONSECUTIVE_CLOSES" as const,
    horizonBars:12 as const,tradeAuthorized:false as const};
  return [
    {...base,direction:"ABOVE" as const,trigger:o.resistance.price,invalidation:o.support.price,
      evidenceId:o.resistance.id,opposingEvidenceId:o.support.id},
    {...base,direction:"BELOW" as const,trigger:o.support.price,invalidation:o.resistance.price,
      evidenceId:o.support.id,opposingEvidenceId:o.resistance.id},
  ];
}
