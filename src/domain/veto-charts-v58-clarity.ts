/**
 * VETO Charts V58: factual first-fold clarity from the SAME verified
 * closed-candle snapshot. No live mid as a last close, no target invention,
 * no future bar, and no cross-symbol or cross-timeframe fallback.
 */
import type { ChartIntelligenceObject } from "./chart-intelligence.ts";
import type { AutoChartInterval } from "./auto-chart-analysis.ts";
import type { VetoNowSnapshot } from "./veto-charts-now.ts";

export type V58Level={
  id:string;price:number;kind:"support"|"resistance";confirmedAt:number;
  anchors:number;state:"ACTIVE"|"CONFIRMED";
};
export type V58ChartClarity={
  state:"CURRENT_CLOSED_BAR"|"HISTORICAL_RECONSTRUCTION"|"WITHHELD";
  support:V58Level|null;resistance:V58Level|null;
  close:number|null;lastCloseTime:number|null;
  nextCondition:{
    id:string;direction:"ABOVE"|"BELOW";price:number;sourceObjectId:string;
    confirmation:"TWO_FUTURE_CONSECUTIVE_CLOSES";
  }|null;
};
const level=(o:ChartIntelligenceObject,kind:V58Level["kind"]):V58Level=>({
  id:o.id,price:o.price,kind,confirmedAt:o.confirmedAt,anchors:o.anchors.length,
  state:o.state==="CONFIRMED"?"CONFIRMED":"ACTIVE",
});
export function buildV58ChartClarity(
  now:VetoNowSnapshot,objects:readonly ChartIntelligenceObject[],
  symbol:string,interval:AutoChartInterval,
):V58ChartClarity{
  const state:V58ChartClarity["state"]=now.state==="WITHHELD"?"WITHHELD":
    now.state==="HISTORICAL"?"HISTORICAL_RECONSTRUCTION":"CURRENT_CLOSED_BAR";
  const close=now.latestClose,lastCloseTime=now.lastCloseTime;
  const empty:V58ChartClarity={state,support:null,resistance:null,
    close:typeof close==="number"&&Number.isFinite(close)&&close>0?close:null,
    lastCloseTime:Number.isSafeInteger(lastCloseTime)?lastCloseTime:null,
    nextCondition:null};
  if(state==="WITHHELD"||!empty.close||!empty.lastCloseTime||
    !Array.isArray(objects)||objects.length>10_000)return empty;
  const safe=objects.filter(o=>
    o.symbol===symbol&&o.interval===interval&&
    o.source==="Hyperliquid/candleSnapshot"&&
    o.asOf===empty.lastCloseTime!+1&&
    (o.kind==="support_zone"||o.kind==="resistance_zone")&&
    (o.state==="ACTIVE"||o.state==="CONFIRMED")&&
    Number.isFinite(o.price)&&o.price>0&&
    Number.isSafeInteger(o.confirmedAt)&&o.confirmedAt<=empty.lastCloseTime!+1&&
    o.anchors.length>0&&o.anchors.length<=500&&
    o.anchors.every(anchor=>Number.isSafeInteger(anchor.time)&&
      anchor.time<=empty.lastCloseTime!&&
      Number.isSafeInteger(anchor.confirmedAt)&&
      anchor.confirmedAt<=empty.lastCloseTime!+1)&&
    o.candleRefs.every(stamp=>Number.isSafeInteger(stamp)&&stamp<=empty.lastCloseTime!),
  );
  const supports=safe.filter(o=>o.kind==="support_zone"&&o.price<=empty.close!)
    .sort((a,b)=>b.price-a.price||b.priority.score-a.priority.score||a.id.localeCompare(b.id));
  const resistances=safe.filter(o=>o.kind==="resistance_zone"&&o.price>=empty.close!)
    .sort((a,b)=>a.price-b.price||b.priority.score-a.priority.score||a.id.localeCompare(b.id));
  const condition=now.nearest;
  const sameSource=condition&&safe.find(o=>o.id===condition.sourceObjectId);
  return {
    ...empty,
    support:supports[0]?level(supports[0],"support"):null,
    resistance:resistances[0]?level(resistances[0],"resistance"):null,
    nextCondition:condition&&sameSource&&condition.scenario.state==="CONDITIONAL"&&
      condition.scenario.confirmation==="TWO_FUTURE_CONSECUTIVE_CLOSES"&&
      condition.scenario.contextKey&&Number.isFinite(condition.trigger)&&condition.trigger>0?
      {id:condition.id,direction:condition.direction,price:condition.trigger,
        sourceObjectId:condition.sourceObjectId,
        confirmation:"TWO_FUTURE_CONSECUTIVE_CLOSES"}:null,
  };
}
