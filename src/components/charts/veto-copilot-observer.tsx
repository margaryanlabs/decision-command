import {useEffect,useMemo,useState} from "react";
import {AUTO_CHART_INTERVALS} from "@/domain/auto-chart-analysis";
import type {ChartContext} from "@/domain/chart-intelligence";
import type {CopilotProjection} from "@/domain/veto-copilot-chart-context.mjs";
import {computeDecisionDelta} from "@/domain/veto-charts-decision-delta";
import {collectObserverEvents} from "@/domain/veto-copilot-market-events.mjs";
import {createCopilotObserver,type ObserverEvent,type ObserverObservation,type ObserverState} from "@/domain/veto-copilot-observer.mjs";

const stateLabels:Record<ObserverState,[string,string]>={
 IDLE:["Off","Выключен"],WATCHING:["Observing this open panel","Наблюдение в открытой панели"],
 EXPIRED:["Session expired","Сеанс завершён"],STOPPED:["Stopped","Остановлен"],
 DATA_UNAVAILABLE:["Data unavailable or overdue","Данные недоступны или устарели"],
 SCOPE_CHANGED:["Market context changed","Рыночный контекст изменился"],
 DATA_CORRECTED:["Closed candle revised","Закрытая свеча скорректирована"],DATA_GAP:["Data gap or changed previous candle","Пропуск данных или изменение предыдущей свечи"]
};
function eventText(event:ObserverEvent,ru:boolean):string{
 const tr=(en:string,r:string)=>ru?r:en;
 switch(event.kind){
  case "STRUCTURE_DIRECTION_CHANGED":return tr("Structure direction","Направление структуры")+" · "+event.before+" → "+event.after;
  case "BOS_CONFIRMED":return tr("Confirmed BOS","Подтверждённый BOS")+" · "+event.side+" · "+event.price;
  case "SHIFT_CANDIDATE":return tr("Structure shift candidate (not confirmed)","Кандидат смены структуры (не подтверждён)")+" · "+event.side+" · "+event.price;
  case "DIRECTION_DISAGREEMENT":return tr("BOS disagrees with reconstructed direction","BOS расходится с расчётным направлением")+" · "+event.side+" / "+event.direction;
  case "ATR_CHANGE":return "ATR 14 · "+event.before.toPrecision(5)+" → "+event.after.toPrecision(5)+" · "+event.changePct.toFixed(1)+"%";
  case "LEVEL_ADDED":case "LEVEL_UPDATED":case "LEVEL_NO_LONGER_DETECTED":{
   const label=event.kind==="LEVEL_ADDED"?tr("Level detected","Уровень выявлен"):event.kind==="LEVEL_UPDATED"?tr("Level recalculated","Уровень пересчитан"):tr("Level no longer detected (not a breach)","Уровень больше не определяется (не пробой)");
   return label+" · "+(event.side==="support"?tr("Support","Поддержка"):tr("Resistance","Сопротивление"))+" · "+(event.before??"—")+" → "+(event.after??"—");
  }
 }
}
export function VetoCopilotObserver({context,projection,ru}:{context:ChartContext;projection:CopilotProjection;ru:boolean}){
 const [session]=useState(createCopilotObserver);
 const [view,setView]=useState(()=>session.snapshot());
 const [rejected,setRejected]=useState(false);
 const tr=(en:string,r:string)=>ru?r:en;
 const scope=projection.status==="READY_LOCAL"?JSON.stringify([projection.scope.venue,projection.scope.market_type,projection.scope.instrument,projection.scope.timeframe,projection.source]):null;
 const observation=useMemo<ObserverObservation|null>(()=>{
  if(!scope||context.replaying||context.result.status!=="READY")return null;
  const rows=context.result.rows,last=rows.at(-1),previous=rows.at(-2);
  if(!last||last.closeTime!==context.result.lastCloseTime||context.asOf!==last.closeTime+1)return null;
  const fingerprint=(r:NonNullable<typeof last>)=>JSON.stringify([r.openTime,r.closeTime,r.open,r.high,r.low,r.close,r.volume]);
  return {scope,close:last.closeTime,step:AUTO_CHART_INTERVALS[context.interval],fingerprint:fingerprint(last),...(previous?{previousFingerprint:fingerprint(previous)}:{}),replay:false};
 },[scope,context.replaying,context.result,context.interval,context.asOf]);
 useEffect(()=>{
  if(session.snapshot().state!=="WATCHING")return;
  const prior=session.snapshot();
  const next=session.observe(observation,Date.now(),()=>computeDecisionDelta(context.result.rows,context.interval,context.asOf,1),delta=>projection.status==="READY_LOCAL"&&scope?collectObserverEvents(delta,context,scope,projection.source):[]);
  if(next.state!==prior.state||next.count!==prior.count||next.anchor?.close!==prior.anchor?.close)setView(next);
 },[session,observation,context,projection,scope]);
 useEffect(()=>{
  if(view.state!=="WATCHING")return;
  const visibility=()=>{if(document.visibilityState!=="visible")setView(session.stop());};
  document.addEventListener("visibilitychange",visibility);visibility();
  const timer=window.setInterval(()=>{const next=session.tick(Date.now());if(next.state!=="WATCHING")setView(next);},1000);
  return()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",visibility);};
 },[session,view.state]);
 return <section className="vcp-action-preview" data-veto-copilot-observer data-observer-state={view.state}>
  <strong>VETO Observer</strong>
  <small>{tr("Foreground only · closed candles · no orders or background alerts. Closing Ask or hiding the page stops observation.","Только открытая панель · закрытые свечи · без ордеров и фоновых уведомлений. Закрытие Ask или скрытие страницы прекращает наблюдение.")}</small>
  <p role="status">{stateLabels[view.state][ru?1:0]}</p>
  {view.state==="WATCHING"?<><small>{tr("Expires at ","До ")}{new Date(view.expires).toISOString()}</small><button type="button" onClick={()=>setView(session.stop())}>{tr("Stop observer","Остановить Observer")}</button></>:<button type="button" disabled={!observation} onClick={()=>{const started=document.visibilityState==="visible"&&session.start(observation,Date.now(),3600000);setRejected(!started);setView(session.snapshot());}}>{tr("Observe for 60 minutes","Наблюдать 60 минут")}</button>}
  {rejected&&view.state!=="WATCHING"&&<small role="status">{tr("Cannot start without a fresh closed-candle anchor.","Запуск невозможен без свежей закрытой свечи.")}</small>}
  {view.anchor&&<small>{tr("Last observed close: ","Последнее наблюдаемое закрытие: ")}{new Date(view.anchor.close).toISOString()}</small>}
  {view.count>0&&<small>{tr("Detected events: ","Обнаружено событий: ")}{view.count}</small>}
  {view.events.length>0&&<small>{tr("Local session events · original chart scope · not server watch results.","Локальные события сеанса · исходный контекст графика · не серверные наблюдения.")}</small>}
  {view.events.slice().reverse().map(event=><div key={event.id} data-observer-event={event.kind} data-inbox-priority={event.kind==="DIRECTION_DISAGREEMENT"?"ATTENTION":"INFO"}><small>{event.scope}</small><strong>{eventText(event,ru)}</strong><small>{new Date(event.from).toISOString()} → {new Date(event.to).toISOString()}</small>{"objectId" in event&&<small>{tr("Native evidence: ","Исходное доказательство: ")}{event.objectId} · {event.source}</small>}<small>{tr("Closed-candle observation, not a forecast or order.","Наблюдение по закрытым свечам, не прогноз и не ордер.")}</small></div>)}
 </section>;
}
