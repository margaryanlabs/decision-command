import {useEffect,useState} from "react";
import {VetoChartsV138RiskBudget} from "./veto-charts-v138-risk-budget";
import "./veto-charts-v125-decision-surface.css";
import {challengeConditionalHypothesis,challengeStructureLabel} from "@/domain/chart-conditional-challenge";
import {buildV196DecisionReadout,type DecisionCheckInput} from "@/domain/veto-charts-v196-decision-readout";
import "./veto-charts-v196-decision-checks.css";
import {startResearchWatch,evaluateResearchWatch,advanceResearchWatch,appendResearchWatchReceipts,researchWatchExcursion,type ResearchWatch,type ResearchWatchReceipt} from "@/domain/chart-research-watch";
import {VetoResearchMtf} from "./veto-research-mtf";
import {chartResearchCockpit,researchConditionalCases,type RendererEvidenceContext} from "@/domain/chart-renderer-evidence";
import {chartObjectLabel,type ChartIntelligenceObject} from "@/domain/chart-intelligence";
import type {ChartCandleVenue} from "@/domain/chart-native-intervals";
import type {WorkspaceInterval} from "@/domain/chart-workspace";
import type {AutoChartResult} from "@/domain/auto-chart-analysis";
import {formatVetoPrice} from "@/domain/veto-price-format";
import "./veto-decision-cockpit.css";

export function VetoResearchCockpit<I extends WorkspaceInterval>({result,context,registry,visibleClose,trusted,replaying,ru,onEvidence,venue,riskMarketKind}:{
 result:AutoChartResult;context:RendererEvidenceContext<I>;registry:readonly ChartIntelligenceObject<I>[];
 visibleClose:number|null;trusted:boolean;replaying:boolean;ru:boolean;onEvidence:(id:string)=>void;venue:ChartCandleVenue;riskMarketKind:"spot"|"perp"|null;
}){
 const [open,setOpen]=useState(false);
 const [session,setSession]=useState<{watch:ResearchWatch<I>;receipts:readonly ResearchWatchReceipt[]}|null>(null);
 const watch=session?.watch??null;
 const input={result,context,registry,visibleClose,trusted,replaying};
 const evaluation=watch&&!replaying&&visibleClose===result.lastCloseTime?evaluateResearchWatch(watch,input,venue):null;
 const excursion=watch&&!replaying?researchWatchExcursion(watch,input,venue):null;
 useEffect(()=>{
   if(replaying||visibleClose!==result.lastCloseTime)return;
   const observedAt=Date.now();
   setSession(old=>{
     if(!old)return old;
     const evaluation=evaluateResearchWatch(old.watch,input,venue);
     if(evaluation.state==="UNAVAILABLE")return old;
     const watch=advanceResearchWatch(old.watch,input,venue);
     const receipts=appendResearchWatchReceipts(old.receipts,evaluation.events,observedAt);
     return watch===old.watch&&receipts===old.receipts?old:{watch,receipts};
   });
 },[result,context,registry,visibleClose,trusted,replaying,venue]);
 const model=chartResearchCockpit({result,context,registry,visibleClose,trusted,replaying});
 const observation=model.observation;
 const cases=researchConditionalCases({result,context,registry,visibleClose,trusted,replaying});
 const direction=observation?.direction;
 const ready=model.state==="OBSERVATION";
 const boundary=(direction:"ABOVE"|"BELOW"):DecisionCheckInput["above"]=>{
   const item=ready?cases.find(c=>c.direction===direction):null;
   return item?{state:"CONDITIONAL",trigger:item.trigger,confirmation:item.confirmation}:null;
 };
 const decision=buildV196DecisionReadout({state:ready?"READY":"WITHHELD",
   reason:replaying?"REPLAY":model.state==="HISTORICAL_VIEW"?"HISTORICAL_PAN":ready?"CURRENT_CLOSED_CANDLES":"SOURCE_NOT_READY",
   above:boundary("ABOVE"),below:boundary("BELOW")},ru);
 return <section className="vdc" data-research-cockpit data-market-state={model.state} data-trade-authorized="false" aria-label="Decision Cockpit · Research">
  <details onToggle={e=>{if(e.target===e.currentTarget)setOpen(e.currentTarget.open);}}>
   <summary>
    <span className="vdc-heading"><b>Decision Cockpit</b><small>{context.symbol} · {context.interval.toUpperCase()} · {ru?"Исследование":"Research"}</small></span>
    <strong className="vdc-state" data-side="neutral" data-phase="wait">WAIT</strong>
   </summary>
   <div className="vdc-body">
    <div className="vdc-authority-note" role="note">
     <strong>{ru?"Наблюдение, не торговый сценарий":"Observation, not a trade setup"}</strong>
     <span>{ru?"Торговый допуск не запрошен.":"Trade authorization not requested."}</span>
    </div>
    <details data-research-decision-checks>
      <summary>{ru?"Почему WAIT":"Why WAIT"}</summary>
      <p>{decision.explanation}</p>
      <div className="v196-decision-checks" role="list">{decision.checks.map(check=><div key={check.id} role="listitem" className="v196-decision-check" data-v196-check={check.id} data-v196-status={check.status}>
        <span className="v196-check-dot" aria-hidden="true"/><div><strong>{check.label}</strong><small>{check.detail}</small></div>
      </div>)}</div>
      <small>{decision.headline}</small>
    </details>
    {observation?<div className="vdc-summary" data-research-observation>
      <small>{replaying?"Replay":ru?"Последняя закрытая свеча":"Last closed bar"} · {new Date(observation.closeTime).toISOString()}</small>
      <p>{ru?"Закрытие":"Close"} · {formatVetoPrice(observation.close)}</p>
      <p>{ru?"Структура":"Structure"} · {direction==="UP"?(ru?"Восходящая":"Uptrend"):direction==="DOWN"?(ru?"Нисходящая":"Downtrend"):direction==="RANGE"?(ru?"Диапазон":"Range"):"—"}</p>
      <small>RSI 14 · {observation.rsi?.toFixed(1)??"—"} · ATR 14 · {formatVetoPrice(observation.atr)}</small>
      <div className="vdc-cases">{([["support",observation.support],["resistance",observation.resistance]] as const).map(([side,object])=>
       <article key={side}><b>{side==="support"?(ru?"Поддержка":"Support"):(ru?"Сопротивление":"Resistance")}</b>
       {object?<><p>{formatVetoPrice(object.price)} · {chartObjectLabel(object,ru)}</p><button type="button" data-research-cockpit-evidence={object.id} onClick={()=>onEvidence(object.id)}>{ru?"Основание":"Evidence"}</button></>:<p>{ru?"Нет проверенного уровня":"No verified level"}</p>}</article>)}</div>
    </div>:<p role="status">{model.state==="HISTORICAL_VIEW"?(ru?"Историческое окно. Используйте Replay для расчёта на этом срезе.":"Historical viewport. Use Replay to calculate at this observation."):(ru?"Ожидаем проверенные закрытые свечи.":"Waiting for verified closed bars.")}</p>}
    {observation&&<section className="vdc-cases" data-research-conditional-cases data-trade-authorized="false">
      <b>{ru?"Условные гипотезы":"Conditional hypotheses"}</b>
      {cases.length?cases.map(item=><article key={item.direction} data-research-case={item.direction}>
        <b>{item.direction==="ABOVE"?(ru?"Пробой вверх":"Upside break"):(ru?"Пробой вниз":"Downside break")}</b>
        <p>{ru?"Два будущих последовательных закрытия":"Two future consecutive closes"} {item.direction==="ABOVE"?">":"<"} {formatVetoPrice(item.trigger)}</p>
        <p>{ru?"Условие отмены":"Invalidation"} · {formatVetoPrice(item.invalidation)}</p>
        {!replaying&&(()=>{const challenge=challengeConditionalHypothesis({trusted:ready,replaying,direction:observation.direction,hypothesis:item.direction,trigger:item.trigger,invalidation:item.invalidation,close:observation.close});
          return <div data-research-challenge={challenge.state} data-challenge-structure={challenge.structure}>
            <strong>{ru?"Контраргументы":"Challenge"}</strong>
            <p>{challengeStructureLabel(challenge.structure,ru)}</p>
            <small>{challenge.opposingBoundary?(ru?"Противоположная граница подтверждена; её пересечение отменяет гипотезу.":"Opposing boundary observed; crossing it invalidates the hypothesis."):(ru?"Противоположная граница не установлена.":"Opposing boundary unavailable.")}</small>
          </div>;})()}
        <small>{ru?"Горизонт наблюдения":"Observation horizon"} · {item.horizonBars} {ru?"свечей":"bars"} · WAIT</small>
        <div className="vdc-actions"><button type="button" onClick={()=>onEvidence(item.evidenceId)}>{ru?"Основание":"Evidence"}</button><button type="button" onClick={()=>onEvidence(item.opposingEvidenceId)}>{ru?"Основание отмены":"Invalidation evidence"}</button>{!replaying&&!watch&&<button type="button" data-research-watch-start={item.direction} onClick={()=>{const next=startResearchWatch(input,venue,item.direction);if(next)setSession({watch:next,receipts:appendResearchWatchReceipts([],evaluateResearchWatch(next,input,venue).events,Date.now())});}}>{ru?"Наблюдать":"Watch"}</button>}</div>
      </article>):<p>{ru?"Нет двух проверенных противоположных границ. WAIT.":"Two verified opposing boundaries are unavailable. WAIT."}</p>}
      <small>{ru?"Гипотезы пересчитываются на текущем срезе. Это не сохранённое наблюдение и не прогноз.":"Hypotheses are reconstructed at this slice. Not a saved watch or prediction."}</small>
    </section>}
    {!replaying&&riskMarketKind&&<VetoChartsV138RiskBudget ru={ru} sourceReady={ready&&cases.length===2} marketKind={riskMarketKind} above={cases.find(item=>item.direction==="ABOVE")??null} below={cases.find(item=>item.direction==="BELOW")??null}/>}
    {watch&&!replaying&&<section className="vdc-track" data-research-watch data-research-watch-state={evaluation?.state??"PAUSED"} data-trade-authorized="false">
      <div className="vdc-row"><b>{ru?"Зафиксированное наблюдение":"Frozen observation"}</b><button type="button" onClick={()=>setSession(null)}>{ru?"Снять":"Clear"}</button></div>
      <p>{watch.hypothesis.direction==="ABOVE"?"↑":"↓"} {formatVetoPrice(watch.hypothesis.trigger)} · {ru?"Отмена":"Invalidation"} {formatVetoPrice(watch.hypothesis.invalidation)}</p>
      <small>{new Date(watch.hypothesis.origin).toISOString()} · {evaluation?.observed??"—"}/{watch.hypothesis.horizonBars} {ru?"свечей":"bars"}</small>
      <p role="status">{evaluation?.state??"PAUSED"}{evaluation?.reason?" · "+evaluation.reason:""}</p>
      {evaluation?.confirmedAt!=null&&<small>{ru?"Подтверждение условия":"Condition confirmed"} · {new Date(evaluation.confirmedAt).toISOString()}</small>}
      {excursion&&<div data-research-price-excursion data-trade-authorized="false">
        <b>{ru?"Движение после подтверждения":"Price excursion after confirmation"}</b>
        <p>MFE +{excursion.favorable.toFixed(2)}% / MAE −{excursion.adverse.toFixed(2)}% · {excursion.bars} {ru?"закр. свечей":"closed bars"}</p>
        <small>{ru?"От цены закрытия подтверждения; не PnL, не исполненная сделка и не результат Paper Bot.":"Relative to the confirmation close; not PnL, a fill or a Paper Bot result."} · {excursion.terminal?(ru?"Окно завершено":"Window complete"):(ru?"Окно открыто":"Window open")}</small>
      </div>}
      <details data-research-decision-memory>
        <summary>{ru?"Decision Memory · журнал наблюдения":"Decision Memory · observation log"} · {session?.receipts.length??0}</summary>
        <ol>{session?.receipts.map(event=><li key={event.closeTime+":"+event.reason} data-research-memory-event={event.reason}>
          <b>{event.state}</b> · {event.reason}<br/>
          <small>{ru?"Закрытие свечи":"Candle close"}: {new Date(event.closeTime).toISOString()}</small><br/>
          <small>{ru?"Впервые замечено":"First observed"}: {new Date(event.observedAt).toISOString()}</small>
        </li>)}</ol>
        <small>{ru?"Время закрытия и время регистрации в этой вкладке могут отличаться. Журнал не является серверным архивом.":"Candle close and first client observation can differ. This is not a server archive."}</small>
      </details>
      <small>{ru?"Только в этой открытой вкладке и на этом рынке. Без уведомлений и ордеров.":"Only in this open tab and market. No notifications or orders."}</small>
    </section>}
    {open&&observation&&!replaying&&<VetoResearchMtf symbol={context.symbol} venue={venue} interval={context.interval} direction={observation.direction} ru={ru}/>}
   </div>
  </details>
 </section>;
}
