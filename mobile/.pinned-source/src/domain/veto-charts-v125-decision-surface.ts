/** VETO V125 Decision Surface: current, closed-bar-only conditional map.
 * Never outputs entry, stop-loss, probability or authorized trading advice.
 */
import {chartSliceKey,type ChartContext} from "./chart-intelligence.ts";
import {buildChartScenarios,type ChartScenario} from "./chart-scenarios.ts";
import {readV62EffortResult,type V62EffortResult} from "./veto-charts-v62-effort-result.ts";

export type V125DecisionSurface={
  state:"READY"|"WITHHELD";
  reason:"CURRENT_CLOSED_CANDLES"|"SOURCE_NOT_READY"|"HISTORICAL_PAN"|"REPLAY";
  regime:"UP"|"DOWN"|"RANGE"|null;
  above:ChartScenario|null;
  below:ChartScenario|null;
  effort:V62EffortResult|null;
  lastClose:number|null;
  currentPrice:number|null;
};
const empty=(reason:V125DecisionSurface["reason"]):V125DecisionSurface=>({
 state:"WITHHELD",reason,regime:null,above:null,below:null,effort:null,
 lastClose:null,currentPrice:null,
});
export function buildV125DecisionSurface(context:ChartContext):V125DecisionSurface{
 if(context.replaying)return empty("REPLAY");
 const {result}=context;
 if(result.status!=="READY"||result.rows.length===0||
    result.lastCloseTime===null||!Number.isFinite(result.lastCloseTime)||
    !Number.isFinite(context.asOf)||context.asOf<result.lastCloseTime||
    result.latestPrice===null||!Number.isFinite(result.latestPrice)||result.latestPrice<=0||
    result.direction===null)return empty("SOURCE_NOT_READY");
 // The current-snapshot scenario must never be drawn on an older visible history window.
 const lastVisible=context.visibleWindow?.lastCloseTime;
 if(lastVisible!==null&&lastVisible!==undefined&&lastVisible<result.lastCloseTime)
   return empty("HISTORICAL_PAN");
 const key=chartSliceKey(context);
 const valid=buildChartScenarios(context).filter((s)=>
   s.state==="CONDITIONAL"&&s.contextKey===key&&
   s.source==="RECONSTRUCTED_CANDLE_SLICE"&&
   s.confirmation==="TWO_FUTURE_CONSECUTIVE_CLOSES"&&
   s.historicalOutcome===null&&s.evidenceObjectId!==null&&
   s.trigger!==null&&Number.isFinite(s.trigger)&&s.trigger>0&&
   s.createdAt<=context.asOf);
 const above=valid.find((s)=>s.direction==="ABOVE")??null;
 const below=valid.find((s)=>s.direction==="BELOW")??null;
 // V62 checks 21 contiguous, closed OHLCV candles before emitting any volume evidence.
 const effort=readV62EffortResult(result.rows,result.lastCloseTime,context.interval);
 return {state:"READY",reason:"CURRENT_CLOSED_CANDLES",
   regime:result.direction,above,below,effort,
   lastClose:result.lastCloseTime,currentPrice:result.latestPrice};
}
