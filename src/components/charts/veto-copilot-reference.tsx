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
 const allowed=scope!==null&&snapshot.status==="READY_LOCAL"&&snapshot.remote==="REFERENCE_ONLY"&&snapshot.focus?.kind!=="CANDLE";
 const candle=snapshot.status==="READY_LOCAL"&&snapshot.focus?.kind==="CANDLE"?snapshot.focus:null;
 const [explain,setExplain]=useState(false);
 async function request(review=false){
  const projected=copilotReferenceRequest(snapshot,true);
  if(!projected||active.current)return;
  dispose();
  const controller=new AbortController();active.current=controller;owner.current=controller;
  const current=()=>active.current===controller&&!controller.signal.aborted;
  setState({kind:"pending"});
  const timeout=window.setTimeout(()=>{if(current()){dispose();setState({kind:"unavailable"});}},review?35000:15000);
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
   const reply=await requestChartIntelligence(session.access_token,{...projected,version:"chart-intelligence-v1",request_id:crypto.randomUUID()},controller.signal,review);
   if(current())setState({kind:"received",reply});
  }catch{if(current())setState({kind:"unavailable"});}
  finally{window.clearTimeout(timeout);if(active.current===controller){active.current=null;}}
 }
 return <section className="v10-assistant-mode" data-veto-copilot-reference aria-label="VETO CoPilot">
   <div style={{minWidth:0,width:"100%",display:"grid",gap:8}}>
    <strong>VETO CoPilot · {tr("Context","Контекст")}</strong>
    {scope&&<small>{scope.instrument} · {scope.venue} · {scope.market_type} · {scope.timeframe.toUpperCase()} · {scope.replay?"REPLAY":"LIVE"}</small>}
    {snapshot.status==="READY_LOCAL"&&snapshot.focus?.kind==="OBJECT"&&<small>{tr("Selected object: ","Выбранный объект: ")}{snapshot.focus.objectKind} · {snapshot.focus.price}</small>}
    {candle&&<section data-veto-point-evidence aria-label={tr("Selected closed candle","Выбранная закрытая свеча")}>
     <small>{tr("Selected candle close","Закрытие выбранной свечи")} · {new Date(candle.closeTime).toISOString()}</small>
     <dl className="vcp-point-values">{(["open","high","low","close","volume"] as const).map(k=><div key={k}><dt>{k.toUpperCase()}</dt><dd>{candle[k].toLocaleString(ru?"ru":"en",{maximumSignificantDigits:12})}</dd></div>)}</dl>
     <button type="button" aria-expanded={explain} onClick={()=>setExplain(x=>!x)}>{tr("Explain this candle","Объяснить эту свечу")}</button>
     {explain&&<p role="status">{tr("Closed-candle calculation: ","Расчёт по закрытой свече: ")}{((candle.close/candle.open-1)*100).toFixed(3)}% · {tr("Range","Диапазон")}: {(candle.high-candle.low).toPrecision(8)} · {tr("Body / range","Тело / диапазон")}: {candle.high===candle.low?"—":(Math.abs(candle.close-candle.open)/(candle.high-candle.low)*100).toFixed(1)+"%"}.</p>}
     <small>{tr("Only this candle is used; no later bars, causal claim or forecast. Rule-based calculation, not LLM. Native Ask below uses the whole current chart.","Используется только эта свеча, без последующих свечей, причинных выводов или прогноза. Расчёт по правилам, не LLM. Локальный Ask ниже использует весь текущий график.")}</small>
    </section>}
    {snapshot.status==="INVALID_SELECTION"&&<p role="status">{tr("The selected evidence is no longer valid for the current chart. Select it again to continue.","Выбранное доказательство больше не соответствует текущему графику. Выберите его снова, чтобы продолжить.")}</p>}
    <small>{allowed?tr("Optional independent Binance.US spot 1H reference. Not analysis of this chart or selected object.","Дополнительный независимый обзор Binance.US Spot 1H. Не анализ текущего графика или выбранного объекта."):tr("Remote reference unavailable for this context. Native Ask remains available.","Удалённый обзор недоступен для этого контекста. Локальный Ask остаётся доступным.")}</small>
    {allowed&&<button type="button" disabled={state.kind==="pending"} onClick={()=>void request()}>{tr("Request reference (authorized access)","Запросить обзор (с авторизацией)")}</button>}
    {allowed&&<button type="button" disabled={state.kind==="pending"} onClick={()=>void request(true)}>{tr("Server evidence review (operator pilot)","Серверный обзор доказательств (пилот оператора)")}</button>}
    {state.kind==="pending"&&<button type="button" onClick={()=>{dispose();setState({kind:"cancelled"});}}>{tr("Cancel","Отменить")}</button>}
    <div role="status" aria-live="polite">
     {state.kind==="pending"&&tr("Requesting reference…","Запрашиваю обзор…")}
     {state.kind==="denied"&&tr("Sign-in required.","Необходим вход.")}
     {state.kind==="unavailable"&&tr("Reference unavailable or access restricted.","Обзор недоступен или доступ ограничен.")}
     {state.kind==="cancelled"&&tr("Request cancelled.","Запрос отменён.")}
     {state.kind==="received"&&<><small>{tr("Server status: ","Статус сервера: ")}{state.reply.status}</small>{state.reply.status==="REFERENCE_ONLY"&&state.reply.evidence&&<small style={{display:"block",overflowWrap:"anywhere"}}>{tr("Reference observation: ","Наблюдение: ")}{new Date(state.reply.evidence.observed_ms).toISOString()} · {state.reply.evidence.id}</small>}</>}
     {state.kind==="received"&&state.reply.serverReview&&<section data-server-context-review>
       <strong>{tr("Server evidence review","Серверный обзор доказательств")} · {state.reply.serverReview.status}</strong>
       <small>{tr("Independent Binance.US spot reference. Local AC/AA objects were not transmitted.","Независимый обзор Binance.US Spot. Локальные объекты AC/AA не передавались.")}</small>
       <small>{tr("Official EYE publications in current reference: ","Официальные публикации EYE в текущем обзоре: ")}{state.reply.serverReview.officialEyeCount??"—"}</small>
       <small>{tr("Rule-based review; no historical join, causality, LLM or trade permission.","Обзор по правилам; без исторического объединения, причинности, LLM или допуска сделки.")}</small>
     </section>}
    </div>
   </div>
 </section>;
}
