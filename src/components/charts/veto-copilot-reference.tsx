import {useEffect,useRef,useState} from "react";
import type {CopilotProjection} from "@/domain/veto-copilot-chart-context.mjs";
import {copilotReferenceRequest} from "@/domain/veto-copilot-chart-context.mjs";
import {requestChartIntelligence} from "@/domain/veto-ai-chart-integration";

type Reply=Awaited<ReturnType<typeof requestChartIntelligence>>;
type State={kind:"idle"|"pending"|"unavailable"|"denied"|"cancelled"}|{kind:"received";reply:Reply};
/** Existing Ask panel extension, review only. No new dialogue, automatic request or execution. */
export function VetoCopilotReference({snapshot,ru}:{snapshot:CopilotProjection;ru:boolean}){
 const [state,setState]=useState<State>({kind:"idle"});
 const active=useRef<AbortController|null>(null);
 const owner=useRef<AbortController|null>(null);
 const unsubscribe=useRef<(()=>void)|null>(null);
 const tr=(en:string,local:string)=>ru?local:en;
 const dispose=()=>{owner.current=null;active.current?.abort();active.current=null;unsubscribe.current?.();unsubscribe.current=null;};
 useEffect(()=>()=>dispose(),[]);
 const scope=snapshot.status==="READY_LOCAL"?snapshot.scope:null;
 const allowed=scope!==null&&snapshot.status==="READY_LOCAL"&&snapshot.remote==="REFERENCE_ONLY";
 async function request(){
  const projected=copilotReferenceRequest(snapshot,true);
  if(!projected||active.current)return;
  dispose();
  const controller=new AbortController();active.current=controller;owner.current=controller;
  const current=()=>active.current===controller&&!controller.signal.aborted;
  setState({kind:"pending"});
  const timeout=window.setTimeout(()=>{if(current()){dispose();setState({kind:"unavailable"});}},15000);
  try{
   const {vetoChartsSupabase}=await import("@/lib/veto-charts-identity");
   if(!current())return;
   const client=vetoChartsSupabase();
   if(!client){setState({kind:"denied"});return;}
   const {data,error}=await client.auth.getSession();
   if(!current())return;
   if(error||!data.session){setState({kind:"denied"});return;}
   const session=data.session;
   const sub=client.auth.onAuthStateChange((_event,next)=>{
    if(owner.current===controller&&(next?.user.id!==session.user.id||next.access_token!==session.access_token)){
     dispose();setState({kind:"cancelled"});
    }
   });
   if(!current()){sub.data.subscription.unsubscribe();return;}
   unsubscribe.current=()=>sub.data.subscription.unsubscribe();
   const reply=await requestChartIntelligence(session.access_token,{...projected,version:"chart-intelligence-v1",request_id:crypto.randomUUID()},controller.signal);
   if(current())setState({kind:"received",reply});
  }catch{if(current())setState({kind:"unavailable"});}
  finally{window.clearTimeout(timeout);if(active.current===controller){active.current=null;}}
 }
 return <section className="v10-assistant-mode" data-veto-copilot-reference aria-label="VETO CoPilot">
   <div style={{minWidth:0,width:"100%",display:"grid",gap:8}}>
    <strong>VETO CoPilot · {tr("Context","Контекст")}</strong>
    {scope&&<small>{scope.instrument} · {scope.venue} · {scope.market_type} · {scope.timeframe.toUpperCase()} · {scope.replay?"REPLAY":"LIVE"}</small>}
    {snapshot.status==="READY_LOCAL"&&snapshot.focus?.kind==="OBJECT"&&<small>{tr("Selected object: ","Выбранный объект: ")}{snapshot.focus.objectKind} · {snapshot.focus.price}</small>}
    <small>{allowed?tr("Optional independent Binance.US spot 1H reference. Not analysis of this chart or selected object.","Дополнительный независимый обзор Binance.US Spot 1H. Не анализ текущего графика или выбранного объекта."):tr("Remote reference unavailable for this context. Native Ask remains available.","Удалённый обзор недоступен для этого контекста. Локальный Ask остаётся доступным.")}</small>
    {allowed&&<button type="button" disabled={state.kind==="pending"} onClick={()=>void request()}>{tr("Request reference (authorized access)","Запросить обзор (с авторизацией)")}</button>}
    {state.kind==="pending"&&<button type="button" onClick={()=>{dispose();setState({kind:"cancelled"});}}>{tr("Cancel","Отменить")}</button>}
    <div role="status" aria-live="polite">
     {state.kind==="pending"&&tr("Requesting reference…","Запрашиваю обзор…")}
     {state.kind==="denied"&&tr("Sign-in required.","Необходим вход.")}
     {state.kind==="unavailable"&&tr("Reference unavailable or access restricted.","Обзор недоступен или доступ ограничен.")}
     {state.kind==="cancelled"&&tr("Request cancelled.","Запрос отменён.")}
     {state.kind==="received"&&<><small>{tr("Server status: ","Статус сервера: ")}{state.reply.status}</small>{state.reply.status==="REFERENCE_ONLY"&&state.reply.evidence&&<small style={{display:"block",overflowWrap:"anywhere"}}>{tr("Reference observation: ","Наблюдение: ")}{new Date(state.reply.evidence.observed_ms).toISOString()} · {state.reply.evidence.id}</small>}</>}
    </div>
   </div>
 </section>;
}
