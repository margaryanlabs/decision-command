/** Single chart-facing strip: regime, conditional boundaries and limited OHLCV anomaly. */
import {ArrowDown,ArrowUp,BellRing,Compass,Info,ShieldAlert} from "lucide-react";
import type {ChartContext} from "@/domain/chart-intelligence";
import type {ChartScenario} from "@/domain/chart-scenarios";
import {buildV125DecisionSurface} from "@/domain/veto-charts-v125-decision-surface";
import {VetoChartsV125RiskLens} from "./veto-charts-v125-risk-lens";
import {formatVetoPrice} from "@/domain/veto-price-format";

export function VetoChartsV125DecisionSurface({context,ru,onScenario,onWatch}:{
 context:ChartContext;ru:boolean;onScenario:(scenario:ChartScenario)=>void;
 onWatch:(scenario:ChartScenario)=>void;
}){
 const data=buildV125DecisionSurface(context);
 const regime=data.regime==="UP"?(ru?"ВОСХОДЯЩАЯ":"UP"):
  data.regime==="DOWN"?(ru?"НИСХОДЯЩАЯ":"DOWN"):
  data.regime==="RANGE"?(ru?"ДИАПАЗОН":"RANGE"):"—";
 const volumeAnomaly=data.effort?.observedPair==="LOW_EXPANDED";
 const watchable=[data.above,data.below].filter((s):s is ChartScenario=>
   !!s&&Number.isFinite(s.trigger)&&s.trigger!==null&&s.state==="CONDITIONAL");
 const nearest=data.state==="READY"&&data.currentPrice!==null
   ?watchable.sort((a,b)=>Math.abs(a.trigger!-data.currentPrice!)-
     Math.abs(b.trigger!-data.currentPrice!))[0]??null:null;
 const alternative=watchable.find(s=>s!==nearest)??null;
 const evidenceReady=data.state==="READY";
 const reason=evidenceReady
   ? (nearest
     ? (ru?"Есть условная гипотеза, но допуска к сделке нет.":"Conditional hypothesis exists; trade admission is not verified.")
     : (ru?"Нет проверенного условия для входа.":"No verified entry condition."))
   : (ru?"Проверка рынка не пройдена. Сигнал и риск не подтверждены.":"Market validation failed. Signal and risk unverified.");
 const checks=[
   {id:"source",ok:evidenceReady,label:ru?"Проверенные закрытые свечи":"Verified closed candles",
     detail:ru?"Без свечей решение блокируется":"No decision without verified bars"},
   {id:"viewport",ok:data.reason!=="REPLAY"&&data.reason!=="HISTORICAL_PAN",
     label:ru?"Текущий график, не Replay":"Current chart, not Replay",
     detail:ru?"История не даёт текущий сигнал":"Historical observations are not live signals"},
   {id:"scenario",ok:!!nearest,label:ru?"Проверенная условная граница":"Verified conditional boundary",
     detail:ru?"Условие — не исполненная сделка":"A condition is not an execution"},
 ];
 const details=data.reason==="HISTORICAL_PAN"?
   (ru?"Вы просматриваете историю. Вернитесь к последней свече для текущих условий.":"Historical viewport. Return to the latest candle for current conditions."):
   data.reason==="REPLAY"?(ru?"Replay: текущие условия скрыты.":"Replay: current conditions withheld."):
   (ru?"Нет проверенных закрытых свечей для текущей карты.":"No verified closed bars for the current map.");
 const renderBoundary=(scenario:ChartScenario|null,direction:"ABOVE"|"BELOW")=>{
   const price=scenario?.trigger;
   const valid=data.state==="READY"&&price!==null&&price!==undefined&&Number.isFinite(price);
   const delta=valid&&data.currentPrice!==null?
      ((price!/data.currentPrice)-1)*100:null;
   return <button type="button" className="v125-boundary" disabled={!valid}
     onClick={()=>{if(valid&&scenario)onScenario(scenario);}}
     data-v125-side={direction.toLowerCase()}>
     <span>{direction==="ABOVE"?<ArrowUp size={14}/>:<ArrowDown size={14}/>}
       {ru?(direction==="ABOVE"?"УСЛОВИЕ ВЫШЕ":"УСЛОВИЕ НИЖЕ"):
         (direction==="ABOVE"?"ABOVE CONDITION":"BELOW CONDITION")}</span>
     <strong>{valid?formatVetoPrice(price):"—"}</strong>
     <small>{delta===null?(ru?"Нет проверенной границы":"Boundary unavailable"):
       (delta>=0?"+":"")+delta.toFixed(2)+"% "+
       (ru?"от закрытия":"from close")}</small>
     {valid&&scenario!==null&&scenario.invalidation!==null&&
       Number.isFinite(scenario.invalidation)&&scenario.invalidation>0&&
       <small className="v125-invalidation">{ru?"Отмена":"Invalidation"}:
       {" "}{formatVetoPrice(scenario.invalidation)}</small>}
   </button>;
 };
 return <section className="v125-decision-surface" data-v125-decision-surface={data.state}
   aria-label={ru?"Карта условий VETO":"VETO conditional decision surface"}>
   <header className="v125-surface-title">
    <span><Compass size={14}/> VETO / DECISION SURFACE</span>
    <span className="v125-regime">{ru?"РЕЖИМ":"REGIME"} · {regime}</span>
   </header>
   <section className="v136-decision-card" data-v136-decision-card
     aria-label={ru?"Карточка решения VETO":"VETO decision card"}>
     <div className="v136-decision-head">
       <div><small>VETO / DECISION CARD</small>
         <strong>WAIT <span>· NO TRADE</span></strong></div>
       <span className="v136-decision-reason">{reason}</span>
     </div>
     <div className="v136-hypothesis-grid">
       <div><small>{ru?"Основная гипотеза":"Primary hypothesis"}</small>
         <strong>{nearest?
           (nearest.direction==="ABOVE"?(ru?"Если выше ":"If above "):(ru?"Если ниже ":"If below "))+
           formatVetoPrice(nearest.trigger):
           (ru?"Данных недостаточно":"Evidence unavailable")}</strong>
         <p>{nearest?(ru?"Нужны два следующих закрытия; не прогноз.":"Two future closed bars required; not a forecast."):
           (ru?"Нет проверенного текущего сценария.":"No verified current-slice scenario.")}</p>
       </div>
       <div><small>{ru?"Альтернативная гипотеза":"Alternative hypothesis"}</small>
         <strong>{alternative?
           (alternative.direction==="ABOVE"?(ru?"Если выше ":"If above "):(ru?"Если ниже ":"If below "))+
           formatVetoPrice(alternative.trigger):
           (ru?"Не подтверждена":"Not established")}</strong>
         <p>{ru?"Уровни могут быть отменены новыми данными.":"Boundaries may be invalidated by new evidence."}</p>
       </div>
     </div>
     <details className="v136-challenge">
       <summary>{ru?"Challenge Engine · почему VETO не торгует":"Challenge Engine · why VETO does not trade"}
         <span>{checks.filter(c=>c.ok).length}/{checks.length} {ru?"проверок данных":"data checks"}</span></summary>
       <ul>{checks.map(c=><li key={c.id} data-verified={c.ok}>
         <b>{c.ok?"OBSERVED":"BLOCKED"}</b><div><strong>{c.label}</strong><small>{c.detail}</small></div>
       </li>)}</ul>
       <p>{ru?"Риск, комиссии, ликвидность и исполнение здесь не сертифицированы. Никаких автоматических ордеров.":
         "Risk, fees, liquidity and execution are not certified here. No automatic orders."}</p>
     </details>
   </section>
   {data.state==="WITHHELD"?<p role="status" className="v125-source-gate"><Info size={14}/>{details}</p>:
   <div className="v125-surface-grid">
    {renderBoundary(data.above,"ABOVE")}
    {renderBoundary(data.below,"BELOW")}
    <div className="v125-effort">
     <span><ShieldAlert size={14}/> {ru?"ПРОВЕРКА ОБЪЁМА":"VOLUME CHECK"}</span>
     <strong>{volumeAnomaly?(ru?"НЕОБЫЧНАЯ СВЕЧА":"UNUSUAL CANDLE"):
        data.effort?(ru?"БЕЗ ФЛАГА":"NO FLAG"):"—"}</strong>
     <small>{volumeAnomaly?(ru?"Широкий диапазон при низком относительном объёме":
           "Wide range with low relative volume"):
       data.effort?(ru?"OHLCV: только объём и диапазон, не CVD":
         "OHLCV effort/range only, not CVD"):
       (ru?"Нужно 21 закрытая свеча":"Requires 21 closed candles")}</small>
    </div>
   </div>}
   {data.state==="READY"&&<VetoChartsV125RiskLens ru={ru}
     above={data.above} below={data.below}/>}
   {nearest&&<div className="v125-watch-action">
     <span>{ru?"Локальное наблюдение работает, только пока открыт терминал":
       "Local monitoring operates only while the terminal is open"}</span>
     <button type="button" onClick={()=>onWatch(nearest)}>
       <BellRing size={14}/>{ru?"Настроить наблюдение":"Set up a watch"}
     </button>
   </div>}
   <footer>{ru?"Условия требуют двух последующих закрытий. Не ордер и не прогноз прибыли.":
     "Conditions require two subsequent closed bars. Not an order or profit forecast."}</footer>
 </section>;
}
