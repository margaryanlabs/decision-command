import {lazy,Suspense,useEffect,useLayoutEffect,useState} from "react";
const VetoCopilotDecisionReport=lazy(()=>import("./veto-copilot-decision-report").then(m=>({default:m.VetoCopilotDecisionReport})));
import type {ChartContext} from "@/domain/chart-intelligence";
import type {CopilotProjection} from "@/domain/veto-copilot-chart-context.mjs";
import {inspectBlindSpots,type BlindAssumption} from "@/domain/veto-copilot-blind-spots.mjs";
import {createResearchSession,type ResearchDecision,type ResearchSession} from "@/domain/veto-copilot-research-session.mjs";
export function VetoCopilotResearchSession({context,projection,ru,onMemory}:{context:ChartContext;projection:CopilotProjection;ru:boolean;onMemory:()=>void}){
 const [controller]=useState(createResearchSession);
 const [session,setSession]=useState<ResearchSession|null>(null);
 const [assumption,setAssumption]=useState<BlindAssumption>("NEUTRAL");
 const [decision,setDecision]=useState<ResearchDecision>("WAIT");
 const [rejected,setRejected]=useState(false);
 const tr=(en:string,r:string)=>ru?r:en;
 const active=session?.state==="ACTIVE";
 useLayoutEffect(()=>{const previous=controller.snapshot();const next=controller.reconcile(projection,Date.now());if(next!==previous)setSession(next);},[controller,projection]);
 useEffect(()=>{
  if(!active)return;
  const timer=window.setInterval(()=>{const previous=controller.snapshot();const next=controller.reconcile(projection,Date.now());if(next!==previous)setSession(next);},1000);
  return()=>window.clearInterval(timer);
 },[active,controller,projection]);
 function start(){
  const ok=controller.start(projection,context,Date.now(),crypto.randomUUID());
  setRejected(!ok);if(ok){setAssumption("NEUTRAL");setDecision("WAIT");setSession(controller.snapshot());}
 }
 function capture(){
  const ok=controller.capture(projection,context,Date.now(),decision,inspectBlindSpots(context,projection,assumption));
  setRejected(!ok);setSession(controller.snapshot());
 }
 const labels:Record<ResearchSession["state"],[string,string]>={ACTIVE:["Active","Активна"],EXPIRED:["Expired","Истекла"],CONTEXT_CHANGED:["Context changed","Контекст изменился"],FINISHED:["Finished","Завершена"],CAPACITY:["Checkpoint limit reached","Достигнут лимит записей"]};
 return <section className="vcp-action-preview" data-veto-research-session>
  <strong>{tr("Research session","Исследовательская сессия")}</strong>
  <small>{tr("Explicit local checkpoints only. Up to 12 records in 60 minutes, same market and timeframe. Closing Ask or changing account discards the session; nothing is saved on the server.","Только явные локальные записи. До 12 записей за 60 минут, один рынок и интервал. Закрытие Ask или смена аккаунта удаляет сессию; серверного сохранения нет.")}</small>
  {!session&&<button type="button" disabled={projection.status!=="READY_LOCAL"||context.replaying} onClick={start}>{tr("Start research session","Начать исследование")}</button>}
  {session&&<>
   <p role="status">{labels[session.state][ru?1:0]} · {session.checkpoints.length}/12 · {new Date(session.startedAt).toISOString()}</p>
   <small>{session.scope}</small>
   {active&&<>
    <label>{tr("Assumption","Гипотеза")}<select value={assumption} onChange={e=>setAssumption(e.target.value as BlindAssumption)}><option value="NEUTRAL">{tr("No direction","Без направления")}</option><option value="UP">{tr("Upside","Рост")}</option><option value="DOWN">{tr("Downside","Снижение")}</option></select></label>
    <label>{tr("Your research decision","Ваше исследовательское решение")}<select value={decision} onChange={e=>setDecision(e.target.value as ResearchDecision)}><option value="WAIT">WAIT</option><option value="CONTINUE_RESEARCH">{tr("Continue research","Продолжить исследование")}</option><option value="NO_TRADE">{tr("No trade","Без сделки")}</option></select></label>
    <button type="button" onClick={capture}>{tr("Capture current evidence","Зафиксировать текущий срез")}</button>
    <button type="button" onClick={()=>{setSession(controller.finish());setRejected(false);}}>{tr("Finish session","Завершить сессию")}</button>
   </>}
   {session.checkpoints.slice().reverse().map((c,i)=><div key={session.checkpoints.length-i} data-research-checkpoint>
    <strong>{c.decision} · {c.symbol} · {c.interval}</strong><small>{new Date(c.asOf).toISOString()} · {c.source} · {c.price}</small>
    <small>{tr("Assumption","Гипотеза")}: {c.assumption} · {tr("Native direction","Расчётное направление")}: {c.direction}</small>
    <small>{tr("Captured","Зафиксировано")}: {new Date(c.capturedAt).toISOString()} · {c.revisionNote}</small>
    <details><summary>{tr("Local references and findings","Локальные ссылки и замечания")}</summary><small>{c.focusObjectId??"—"}</small><small>{c.sliceKey}</small><small>{c.blindCodes.join(", ")||tr("No finding under limited checks","Нет замечаний в рамках ограниченных проверок")}</small></details>
   </div>)}
   {!active&&session.checkpoints.length>0&&<Suspense fallback={null}><VetoCopilotDecisionReport key={session.id} session={session} ru={ru}/></Suspense>}
   <button type="button" onClick={()=>{controller.clear();setSession(null);setRejected(false);}}>{tr("Discard local session","Удалить локальную сессию")}</button>
  </>}
  {rejected&&<small role="status">{tr("Checkpoint or session not admitted. Check freshness, context, duplication and limits.","Запись или сессия не принята. Проверьте актуальность, контекст, повтор и лимиты.")}</small>}
  {!session&&!context.replaying&&<button type="button" onClick={onMemory}>{tr("Open existing Decision Memory","Открыть существующую Decision Memory")}</button>}
  <small>{tr("These are local reconstructions, not signed prospective receipts, scenario outcomes or trade approval.","Это локальные реконструкции, а не подписанные проспективные квитанции, исходы сценариев или допуск сделки.")}</small>
 </section>;
}
