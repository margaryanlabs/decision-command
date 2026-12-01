import {useEffect,useMemo,useState} from "react";
import {AUTO_CHART_INTERVALS} from "@/domain/auto-chart-analysis";
import type {ChartContext} from "@/domain/chart-intelligence";
import type {CopilotProjection} from "@/domain/veto-copilot-chart-context.mjs";
import {computeDecisionDelta} from "@/domain/veto-charts-decision-delta";
import {createCopilotObserver,type ObserverObservation,type ObserverState} from "@/domain/veto-copilot-observer.mjs";

const stateLabels:Record<ObserverState,[string,string]>={
 IDLE:["Off","Выключен"],WATCHING:["Observing this open panel","Наблюдение в открытой панели"],
 EXPIRED:["Session expired","Сеанс завершён"],STOPPED:["Stopped","Остановлен"],
 DATA_UNAVAILABLE:["Data unavailable or overdue","Данные недоступны или устарели"],
 SCOPE_CHANGED:["Market context changed","Рыночный контекст изменился"],
 DATA_CORRECTED:["Closed candle revised","Закрытая свеча скорректирована"],DATA_GAP:["Data gap or changed previous candle","Пропуск данных или изменение предыдущей свечи"]
};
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
  setView(session.observe(observation,Date.now(),()=>computeDecisionDelta(context.result.rows,context.interval,context.asOf,1)));
 },[session,observation,context.result,context.interval,context.asOf]);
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
  {view.count>0&&<small>{tr("Detected direction changes: ","Изменений направления: ")}{view.count}</small>}
  {view.events.map(event=><div key={event.to}><strong>{event.before} → {event.after}</strong><small>{new Date(event.from).toISOString()} → {new Date(event.to).toISOString()}</small><small>{tr("Reconstructed structure direction; not a prediction, trade signal or confirmed BOS.","Реконструированное направление структуры; не прогноз, торговый сигнал или подтверждённый BOS.")}</small></div>)}
 </section>;
}
