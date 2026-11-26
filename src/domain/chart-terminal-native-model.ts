import {DRAWING_TOOLS,type DrawingTool,type DrawingPoint} from "./chart-drawings.ts";
import {chartWindow} from "./chart-viewport.ts";
import {projectRendererEvidence,projectRendererLayers,type RendererEvidenceContext} from "./chart-renderer-evidence.ts";
import type {AutoChartResult} from "./auto-chart-analysis.ts";
import type {ChartIntelligenceObject} from "./chart-intelligence.ts";
import type {NativeChartInterval} from "./chart-native-intervals.ts";
import {isTerminalTimeframe} from "./chart-timeframe-preferences.ts";

/** Native terminal comparison consumes the current canonical closed slice.
 * No BTC defaults, extra requests, reanalysis, or comparison-only object cap. */
export function buildTerminalNativeModel<I extends NativeChartInterval>(result:AutoChartResult,objects:readonly ChartIntelligenceObject<I>[],context:RendererEvidenceContext<I>){
  const ready=result.status==="READY"&&result.lastCloseTime!=null&&
    result.rows.at(-1)?.closeTime===result.lastCloseTime&&result.lastCloseTime<context.asOf;
  const eligible=ready?objects:[];
  const base=projectRendererEvidence(result.rows,eligible,context);
  const extended=projectRendererLayers(result,eligible.filter(o=>o.kind==="swing"||o.kind==="structure_event"||o.kind==="fibonacci"),context,result.lastCloseTime);
  return {result,plot:result,objects:base.projected,extendedLayers:extended.layers,
    withheldIds:ready?[...new Set([...base.withheldIds,...extended.withheldIds])]:objects.map(o=>o.id)};
}

/** Read-only scenario overlay is valid only for the same closed slice and
 * verified source-backed boundary. No confirmation, execution or risk claim. */
export function nativeScenarioOverlay(
  scenario:import("./chart-scenarios.ts").ChartScenario|null,
  result:AutoChartResult,registry:readonly ChartIntelligenceObject<NativeChartInterval>[],
  context:RendererEvidenceContext<NativeChartInterval>,sliceKey:string,replaying:boolean,
  viewport:import("./chart-viewport.ts").ChartViewport,
){
  if(!isTerminalTimeframe(context.interval)||!scenario||replaying||result.status!=="READY"||result.lastCloseTime==null||
    scenario.contextKey!==sliceKey||scenario.state!=="CONDITIONAL"||
    scenario.confirmation!=="TWO_FUTURE_CONSECUTIVE_CLOSES"||
    (viewport.endTime!=null&&viewport.endTime!==result.lastCloseTime))return null;
  const {projected}=projectRendererEvidence(result.rows,registry,context);
  const trigger=projected.find(o=>o.id===scenario.evidenceObjectId&&
    o.price===scenario.trigger&&(o.state==="ACTIVE"||o.state==="CONFIRMED")&&
    (scenario.direction==="ABOVE"?o.kind==="resistance_zone":scenario.direction==="BELOW"&&o.kind==="support_zone"));
  if(!trigger)return null;
  const opposing=projected.find(o=>o.id===scenario.opposingEvidenceObjectId&&
    o.price===scenario.invalidation&&(o.state==="ACTIVE"||o.state==="CONFIRMED")&&
    (scenario.direction==="ABOVE"?o.kind==="support_zone"&&o.price<trigger.price:o.kind==="resistance_zone"&&o.price>trigger.price));
  if(scenario.invalidation!=null&&!opposing)return null;
  return {id:scenario.id,trigger:trigger.price,invalidation:opposing?.price??null,
    triggerEvidenceId:trigger.id,invalidationEvidenceId:opposing?.id??null,
    direction:scenario.direction as "ABOVE"|"BELOW",tradeAuthorized:false as const};
}

/** Forming candles are display-only. Never append to AutoChartResult or use
 * them as registry receipts, study inputs or historical anchor candidates. */
export function nativeFormingCandle(
  result:AutoChartResult,
  forming:{row:import("../data/market/market-intelligence.ts").Candle;source:"stream"|"snapshot"}|null,
  step:number,replaying:boolean,viewport:import("./chart-viewport.ts").ChartViewport,
){
  const last=result.rows.at(-1), row=forming?.row;
  if(!row||!last||result.status!=="READY"||replaying||viewport.endTime!=null||
    !Number.isSafeInteger(step)||step<=0||row.openTime!==last.openTime+step||
    row.closeTime!==row.openTime+step-1||!Number.isSafeInteger(row.openTime)||
    ![row.open,row.high,row.low,row.close].every(p=>Number.isFinite(p)&&p>0)||
    row.high<Math.max(row.open,row.close,row.low)||row.low>Math.min(row.open,row.close)||
    !Number.isFinite(row.volume)||row.volume<0)return null;
  return forming;
}

/** Resolve a native pointer to the same closed candle anchors used by SVG.
 * A draft is tied to the current slice and tool, never stored as a drawing. */
export function nativeDrawingTap(
  result:AutoChartResult,viewport:import("./chart-viewport.ts").ChartViewport,
  tool:DrawingTool,point:DrawingPoint|null,draft:DrawingPoint|null,magnet:boolean,
):{draft:DrawingPoint|null;commit:DrawingPoint[]|null}{
  const unchanged={draft,commit:null};
  if(tool==="cursor"||result.status!=="READY"||!point||!Number.isFinite(point.price)||point.price<=0)return unchanged;
  const row=chartWindow(result.rows,viewport).rows.find(r=>r.closeTime===point.time);
  if(!row)return unchanged;
  const price=magnet?[row.open,row.high,row.low,row.close].reduce((closest,p)=>Math.abs(p-point.price)<Math.abs(closest-point.price)?p:closest,row.close):point.price;
  if(!Number.isFinite(price)||price<=0)return unchanged;
  const next={time:row.closeTime,price};
  if(DRAWING_TOOLS[tool].anchors===1)return {draft:null,commit:[next]};
  if(!draft)return {draft:next,commit:null};
  if(draft.time===next.time||!result.rows.some(r=>r.closeTime===draft.time)||!Number.isFinite(draft.price)||draft.price<=0)return unchanged;
  return {draft:null,commit:[draft,next]};
}

export type NativePlanLevel = "entry"|"stop"|"target";
export type NativePlanLine = {level:NativePlanLevel;price:number};
export type NativeHelixMark = {time:number;action:"WAIT"|"OPEN"|"CLOSE"|"RISK_HALT"};

/** Display only: the existing planner remains the sole risk calculator. */
export function nativePlanLines(
  result:AutoChartResult,prices:Record<NativePlanLevel,string>|null,
  replaying:boolean,tool:DrawingTool,
):NativePlanLine[]{
  if(!prices||result.status!=="READY"||replaying||tool!=="cursor")return [];
  return (["entry","stop","target"] as const).flatMap(level=>{
    const raw=prices[level];
    const price=typeof raw==="string"&&raw.trim()?Number(raw):NaN;
    return Number.isFinite(price)&&price>0?[{level,price}]:[];
  });
}

/** Accept only the already verified PAPER receipt on its actual loaded candle.
 * Never construct a marker from the latest price or a foreign market. */
export function nativeHelixMark(
  result:AutoChartResult,marker:import("./chart-helix-marker.ts").ChartHelixMarker|null,
  context:RendererEvidenceContext<NativeChartInterval>,replaying:boolean,viewport:import("./chart-viewport.ts").ChartViewport,
):NativeHelixMark|null{
  if(!isTerminalTimeframe(context.interval)||!marker||replaying||result.status!=="READY"||context.source!=="Binance/klines"||
    !/^BINANCE:USDM:(BTC|ETH|SOL)USDT$/.test(context.symbol)||marker.market!==context.symbol||
    !Number.isSafeInteger(marker.time)||!Number.isSafeInteger(marker.capturedAt)||marker.time>marker.capturedAt||
    !["WAIT","OPEN","CLOSE","RISK_HALT"].includes(marker.action))return null;
  const row=chartWindow(result.rows,viewport).rows.find(r=>r.openTime<=marker.time&&marker.time<=r.closeTime);
  return row?{time:row.openTime,action:marker.action as NativeHelixMark["action"]}:null;
}

/** Linked cursor resolves to a real closed candle inside the visible window. */
export function nativeLinkedCandle(result:AutoChartResult,viewport:import("./chart-viewport.ts").ChartViewport,stamp:number|null){
  if(stamp===null||!Number.isSafeInteger(stamp)||result.status!=="READY")return null;
  return chartWindow(result.rows,viewport).rows.find(row=>row.openTime<=stamp&&stamp<=row.closeTime)??null;
}

/** No replay entry from a forming candle, unloaded time or unsupported prefix. */
export function nativeReplayClose(result:AutoChartResult,viewport:import("./chart-viewport.ts").ChartViewport,stamp:number|null){
  if(stamp===null||!Number.isSafeInteger(stamp)||result.status!=="READY")return null;
  const row=chartWindow(result.rows,viewport).rows.find(r=>r.closeTime===stamp);
  return row?.closeTime??null;
}

/** Anchored studies belong to one exact market/source/interval/replay context.
 * Panning does not invalidate an anchor; loss of confirmed history does. */
export function nativeStudyAnchorScope(context:RendererEvidenceContext<NativeChartInterval>,replaying:boolean):string{
  return JSON.stringify([context.symbol,context.interval,context.source,replaying]);
}
export function nativeStudyAnchor(result:AutoChartResult,scope:string,anchor:{scope:string;time:number}|null):number|null{
  if(!anchor||anchor.scope!==scope||result.status!=="READY"||!Number.isSafeInteger(anchor.time))return null;
  return result.rows.some(row=>row.closeTime===anchor.time)?anchor.time:null;
}

export type NativeScenarioOverlay=NonNullable<ReturnType<typeof nativeScenarioOverlay>>;

/** Resolve a plotted conditional boundary to the exact evidence registry ID.
 * Coincident or equally close boundaries are ambiguous; do not guess. */
export function nativeScenarioEvidenceAt(overlay:NativeScenarioOverlay|null,y:number,
  project:(price:number)=>number|null,tolerance=8):string|null{
  if(!overlay||overlay.tradeAuthorized!==false||!Number.isFinite(y)||!Number.isFinite(tolerance)||tolerance<=0)return null;
  const candidates=[{price:overlay.trigger,id:overlay.triggerEvidenceId},
    {price:overlay.invalidation,id:overlay.invalidationEvidenceId}]
    .flatMap(({price,id})=>{
      if(price===null||!id||!Number.isFinite(price)||price<=0)return [];
      const pixel=project(price);
      if(pixel===null||!Number.isFinite(pixel))return [];
      const distance=Math.abs(y-pixel);
      return distance<=tolerance?[{id,distance}]:[];
    }).sort((a,b)=>a.distance-b.distance);
  if(!candidates.length||candidates.length>1&&Math.abs(candidates[0]!.distance-candidates[1]!.distance)<0.5)return null;
  return candidates[0]!.id;
}


/** Scenario focus is secondary to an explicitly selected analytical object.
 * Only a currently admitted scenario may highlight its counterpart. */
export function nativeEvidenceSelection(overlay:NativeScenarioOverlay|null,selectedId:string|null){
  if(!overlay)return {selected:selectedId,opposing:null};
  if(selectedId===null||selectedId===overlay.triggerEvidenceId)
    return {selected:overlay.triggerEvidenceId,opposing:overlay.invalidationEvidenceId};
  if(selectedId===overlay.invalidationEvidenceId)
    return {selected:selectedId,opposing:overlay.triggerEvidenceId};
  return {selected:selectedId,opposing:null};
}
