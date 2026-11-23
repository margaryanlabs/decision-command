/** Single chart-facing strip: regime, conditional boundaries and limited OHLCV anomaly. */
import {ArrowDown,ArrowUp,BellRing,Compass,Info,ShieldAlert} from "lucide-react";
import type {ChartContext} from "@/domain/chart-intelligence";
import type {ChartScenario} from "@/domain/chart-scenarios";
import {buildV125DecisionSurface} from "@/domain/veto-charts-v125-decision-surface";
import {VetoChartsV125RiskLens} from "./veto-charts-v125-risk-lens";
import {formatVetoPrice} from "@/domain/veto-price-format";
import {useOptionalI18n} from "@/lib/i18n";
import {DECISION_SURFACE_COPY} from "@/lib/veto-decision-surface-copy";

export function VetoChartsV125DecisionSurface({context,ru,onScenario,onWatch}:{
 context:ChartContext;ru:boolean;onScenario:(scenario:ChartScenario)=>void;
 onWatch:(scenario:ChartScenario)=>void;
}){
 const locale=useOptionalI18n()?.locale??(ru?"ru":"en");
 const copy=DECISION_SURFACE_COPY[locale];
 const data=buildV125DecisionSurface(context);
 const regime=data.regime==="UP"?copy.up:
  data.regime==="DOWN"?copy.down:
  data.regime==="RANGE"?copy.range:"—";
 const volumeAnomaly=data.effort?.observedPair==="LOW_EXPANDED";
 const watchable=[data.above,data.below].filter((s):s is ChartScenario=>
   !!s&&Number.isFinite(s.trigger)&&s.trigger!==null&&s.state==="CONDITIONAL");
 const nearest=data.state==="READY"&&data.currentPrice!==null
   ?watchable.sort((a,b)=>Math.abs(a.trigger!-data.currentPrice!)-
     Math.abs(b.trigger!-data.currentPrice!))[0]??null:null;
 const details=data.reason==="HISTORICAL_PAN"?copy.historical:
   data.reason==="REPLAY"?copy.replay:copy.noBars;
 const renderBoundary=(scenario:ChartScenario|null,direction:"ABOVE"|"BELOW")=>{
   const price=scenario?.trigger;
   const valid=data.state==="READY"&&price!==null&&price!==undefined&&Number.isFinite(price);
   const delta=valid&&data.currentPrice!==null?
      ((price!/data.currentPrice)-1)*100:null;
   return <button type="button" className="v125-boundary" disabled={!valid}
     onClick={()=>{if(valid&&scenario)onScenario(scenario);}}
     data-v125-side={direction.toLowerCase()}>
     <span>{direction==="ABOVE"?<ArrowUp size={14}/>:<ArrowDown size={14}/>}
       {direction==="ABOVE"?copy.above:copy.below}</span>
     <strong>{valid?formatVetoPrice(price):"—"}</strong>
     <small>{delta===null?copy.noBoundary:
       (delta>=0?"+":"")+delta.toFixed(2)+"% "+
       copy.fromClose}</small>
     {valid&&scenario!==null&&scenario.invalidation!==null&&
       Number.isFinite(scenario.invalidation)&&scenario.invalidation>0&&
       <small className="v125-invalidation">{copy.invalidation}:
       {" "}{formatVetoPrice(scenario.invalidation)}</small>}
   </button>;
 };
 return <section className="v125-decision-surface" data-v125-decision-surface={data.state}
   aria-label={copy.surface}>
   <header className="v125-surface-title">
    <span><Compass size={14}/> VETO / DECISION SURFACE</span>
    <span className="v125-regime">{copy.regime} · {regime}</span>
   </header>
   {data.state==="WITHHELD"?<p role="status" className="v125-source-gate"><Info size={14}/>{details}</p>:
   <div className="v125-surface-grid">
    {renderBoundary(data.above,"ABOVE")}
    {renderBoundary(data.below,"BELOW")}
    <div className="v125-effort">
     <span><ShieldAlert size={14}/> {copy.volumeCheck}</span>
     <strong>{volumeAnomaly?copy.unusual:data.effort?copy.noFlag:"—"}</strong>
     <small>{volumeAnomaly?copy.wideLow:data.effort?copy.ohlcvOnly:copy.need21}</small>
    </div>
   </div>}
   {data.state==="READY"&&<VetoChartsV125RiskLens ru={ru}
     above={data.above} below={data.below}/>}
   {nearest&&<div className="v125-watch-action">
     <span>{copy.watchHint}</span>
     <button type="button" onClick={()=>onWatch(nearest)}>
       <BellRing size={14}/>{copy.watchButton}
     </button>
   </div>}
   <footer>{copy.disclaimer}</footer>
 </section>;
}
