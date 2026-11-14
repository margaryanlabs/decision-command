/**
 * V172 optional manual check in the existing Charts SSR app, not a trade CTA.
 * Sends ONLY canonical instrumentId + an existing Charts bearer token.
 * Never uploads chart candles, a local V170 JSON, equity or private portfolio.
 */
import {lazy,Suspense,useEffect,useRef,useState} from "react";
import {RefreshCw,ShieldAlert,ShieldCheck} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {
 isV172SupportedInstrument,
 type V172ServerResearchView,
} from "@/domain/veto-charts-v172-server-research";
import type {V175ServerAnchor} from "@/domain/veto-charts-v175-server-price-path";
import type {V176MemoryAck} from "@/domain/veto-charts-v176-memory-contract";
import "./veto-charts-v172-server-crosscheck.css";
const VetoV175ServerFollowup=lazy(()=>
 import("./veto-charts-v175-server-followup").then(m=>({default:m.VetoChartsV175ServerFollowup})));
const VetoV176DecisionMemory=lazy(()=>
 import("./veto-charts-v176-decision-memory").then(m=>({default:m.VetoChartsV176DecisionMemory})));


type UiServerStamp={
 kind:"VETO_CHARTS_OWNER_SERVER_SOURCE_STAMP_V173";
 version:"V173_SOURCE_REVIEW_1";
 keyId:"V173_QA_1";
 instrumentId:string;
 proofId:string;
 signature:string;
 issuedAtMs:number;
 expiresAtMs:number;
 provenance:"CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED";
 persistedToOwnerLedger:false;
 linkedPaperRunId:null;
 authorizesPaperOrder:false;
 authorizesLiveOrder:false;
};
type State={
 status:"IDLE"|"CHECKING"|"READ_ONLY"|"WITHHELD"|"ERROR";
 code:string;
 view:V172ServerResearchView|null;
 stamp:UiServerStamp|null;
 anchor:V175ServerAnchor|null;
 memory:V176MemoryAck|null;
};
const empty:State={status:"IDLE",code:"",view:null,stamp:null,anchor:null,memory:null};
const labels:Record<string,{ru:string;en:string}>={
 AUTH_REQUIRED:{ru:"Войдите в аккаунт Charts для серверной проверки.",en:"Sign in to Charts for a server-side check."},
 PLAN_REQUIRED:{ru:"Серверная углублённая проверка доступна в Pro. Бесплатный контекст и причины WAIT остаются открытыми.",en:"This deeper server review requires Pro. Basic market context and WAIT reasons stay free."},
 MEMBERSHIP_UNAVAILABLE:{ru:"Не удалось проверить права подписки. Исследование не выполнялось.",en:"Could not verify subscription access. No server research was performed."},
 RESEARCH_NOT_ENABLED:{ru:"Серверная проверка пока не включена на этом стенде.",en:"Server-side verification is not enabled on this host."},
 RATE_LIMITED:{ru:"Слишком частые запросы. Обновите позднее.",en:"Requests are rate-limited. Try again later."},
 RESEARCH_WITHHELD:{ru:"Сервер не подтвердил достаточность данных. Выводы скрыты.",en:"Server withheld insufficient source evidence."},
 SOURCE_UNAVAILABLE:{ru:"Источник временно недоступен. Сделки не разрешены.",en:"Market data unavailable. No trade permissions."},
 SERVER_UNAVAILABLE:{ru:"Этот стенд не поддерживает серверную проверку или соединение недоступно.",en:"Server verification is unavailable on this host."},
};
const name=(id:string)=>id==="ADAPTIVE_TREND"?"Adaptive Trend":"Confirmed Breakout";

export function VetoChartsV172ServerCrosscheck({instrumentId,ru}:{
 instrumentId:string;ru:boolean;
}){
 const [state,setState]=useState<State>(empty);
 const request=useRef(0);
 const activeController=useRef<AbortController|null>(null);
 useEffect(()=>()=>{request.current++;activeController.current?.abort();},[]);
 useEffect(()=>{
   const client=vetoChartsSupabase();
   if(!client)return;
   const {data:{subscription}}=client.auth.onAuthStateChange(()=>{
     request.current++;
     activeController.current?.abort();
     setState(empty);
   });
   return ()=>subscription.unsubscribe();
 },[]);
 useEffect(()=>{
   request.current++;
   activeController.current?.abort();
   setState(empty);
 },[instrumentId]);
 // A short-lived proof must disappear at its real expiry, including after
 // Android background/foreground transitions or throttled tab timers.
 useEffect(()=>{
  const stamp=state.stamp;
  if(!stamp)return;
  const expire=()=>{
   if(Date.now()>=stamp.expiresAtMs)
    setState(prev=>prev.stamp?.proofId===stamp.proofId?
      {...prev,stamp:null}:prev);
  };
  const ms=Math.max(0,stamp.expiresAtMs-Date.now());
  const timeout=window.setTimeout(expire,ms+1);
  window.addEventListener("focus",expire);
  document.addEventListener("visibilitychange",expire);
  return ()=>{
   window.clearTimeout(timeout);
   window.removeEventListener("focus",expire);
   document.removeEventListener("visibilitychange",expire);
  };
 },[state.stamp]);
 const exportAnchor=(anchor:V175ServerAnchor)=>{
  const blob=new Blob([JSON.stringify(anchor,null,2)],{type:"application/json"});
  const href=URL.createObjectURL(blob);
  const element=document.createElement("a");
  element.href=href;
  element.download="veto-server-anchor-"+anchor.instrumentId.replaceAll(":","-").toLowerCase()+
    "-"+anchor.issuedAtMs+".json";
  document.body.appendChild(element);element.click();element.remove();
  window.setTimeout(()=>URL.revokeObjectURL(href),1500);
 };
 const check=async()=>{
  const sequence=++request.current;
  activeController.current?.abort();
  const controller=new AbortController();
  activeController.current=controller;
  setState({status:"CHECKING",code:"",view:null,stamp:null,anchor:null,memory:null});
  const timeout=window.setTimeout(()=>controller.abort(),14_000);
  try{
   if(!isV172SupportedInstrument(instrumentId))
    throw new Error("SOURCE_UNAVAILABLE");
   const client=vetoChartsSupabase();
   if(!client)throw new Error("AUTH_REQUIRED");
   // This client check protects UI state across account switches; the SSR
   // route independently verifies the bearer against Charts Auth.
   const ownerBefore=await client.auth.getUser();
   if(ownerBefore.error||!ownerBefore.data.user)
    throw new Error("AUTH_REQUIRED");
   const {data,error}=await client.auth.getSession();
   if(error||!data.session?.access_token)
    throw new Error("AUTH_REQUIRED");
   if(controller.signal.aborted)return;
   const response=await fetch("/api/charts-research",{
    method:"POST",
    cache:"no-store",
    credentials:"same-origin",
    signal:controller.signal,
    headers:{"Content-Type":"application/json",
      "Authorization":"Bearer "+data.session.access_token},
    body:JSON.stringify({instrumentId}),
   });
   const contentType=response.headers.get("content-type")??"";
   if(!contentType.toLowerCase().includes("application/json"))
    throw new Error("SERVER_UNAVAILABLE");
   const dataRaw:unknown=await response.json();
   if(!dataRaw||typeof dataRaw!=="object"||Array.isArray(dataRaw))
    throw new Error("SERVER_UNAVAILABLE");
   const payload=dataRaw as Record<string,unknown>;
   const ownerAfter=await client.auth.getUser();
   if(ownerAfter.error||ownerAfter.data.user?.id!==ownerBefore.data.user.id)
    throw new Error("AUTH_REQUIRED");
   if(sequence!==request.current||controller.signal.aborted)return;
   const view=payload["view"] as V172ServerResearchView|undefined;
   if(payload["ok"]===true&&response.ok&&view?.kind==="VETO_CHARTS_SERVER_RESEARCH_READOUT_V172"&&
      view.status==="READ_ONLY"&&view.instrumentId===instrumentId&&
      view.sourceTrust==="SERVER_FETCH_STRUCTURAL_NOT_EXCHANGE_SIGNED"&&
      view.ownerAuthenticatedByChartsServer===true&&
      view.authorizesPaperOrder===false&&view.authorizesLiveOrder===false&&
      view.persistedToOwnerLedger===false&&view.linkedPaperRunId===null&&
      view.attributablePaperPnlUsd===null&&
      Array.isArray(view.protocols)&&view.protocols.length===2&&
      view.protocols.every(p=>p.authorizesPaperOrder===false&&p.authorizesLiveOrder===false)){
    const p=payload["sourceProof"] as Partial<UiServerStamp>|null|undefined;
    // Browser checks presentation shape only. The HMAC can only be VERIFIED
    // by a server holding the dedicated key; do not call this exchange proof.
    const stamp=p?.kind==="VETO_CHARTS_OWNER_SERVER_SOURCE_STAMP_V173"&&
      p.version==="V173_SOURCE_REVIEW_1"&&p.keyId==="V173_QA_1"&&
      p.instrumentId===instrumentId&&
      p.provenance==="CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED"&&
      p.persistedToOwnerLedger===false&&p.linkedPaperRunId===null&&
      p.authorizesPaperOrder===false&&p.authorizesLiveOrder===false&&
      typeof p.proofId==="string"&&/^v173-[a-f0-9]{64}$/.test(p.proofId)&&
      typeof p.signature==="string"&&/^[a-f0-9]{64}$/.test(p.signature)&&
      typeof p.issuedAtMs==="number"&&Number.isSafeInteger(p.issuedAtMs)&&
      typeof p.expiresAtMs==="number"&&p.expiresAtMs===p.issuedAtMs+90_000&&
      p.issuedAtMs<=Date.now()+5_000&&p.expiresAtMs>Date.now()
      ?p as UiServerStamp:null;
    const rawAnchor=payload["prospectiveAnchor"] as Partial<V175ServerAnchor>|null|undefined;
    // Presentation check only; actual HMAC and owner binding are verified
    // by the V175 SSR follow-up route before any source fetch.
    const anchor=rawAnchor?.kind==="VETO_CHARTS_SERVER_PROSPECTIVE_ANCHOR_V175"&&
      rawAnchor.version==="V175_ANCHOR_1"&&
      rawAnchor.keyId==="V175_QA_1"&&rawAnchor.instrumentId===instrumentId&&
      rawAnchor.provenance==="CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED"&&
      rawAnchor.storedInOwnerLedger===false&&rawAnchor.hasPaperLink===false&&
      rawAnchor.paperRunId===null&&rawAnchor.realizedPnlUsd===null&&
      rawAnchor.authorizesPaperOrder===false&&rawAnchor.authorizesLiveOrder===false&&
      ["NO_TRADE","RESEARCH_CANDIDATE"].includes(rawAnchor.adaptiveTrendStatus??"")&&
      ["NO_TRADE","RESEARCH_CANDIDATE"].includes(rawAnchor.confirmedBreakoutStatus??"")&&
      typeof rawAnchor.adaptiveTrendReason==="string"&&
      typeof rawAnchor.confirmedBreakoutReason==="string"&&
      typeof rawAnchor.signature==="string"&&/^[0-9a-f]{64}$/.test(rawAnchor.signature)&&
      typeof rawAnchor.anchorId==="string"&&/^v175-[0-9a-f]{64}$/.test(rawAnchor.anchorId)&&
      typeof rawAnchor.issuedAtMs==="number"&&Number.isSafeInteger(rawAnchor.issuedAtMs)&&
      typeof rawAnchor.expiresAtMs==="number"&&Number.isSafeInteger(rawAnchor.expiresAtMs)&&
      rawAnchor.expiresAtMs-rawAnchor.issuedAtMs===14*86_400_000&&
      rawAnchor.expiresAtMs>Date.now()
      ?rawAnchor as V175ServerAnchor:null;
    const m=payload["memoryRegistration"] as Partial<V176MemoryAck>|null|undefined;
    const memory=m?.kind==="VETO_CHARTS_SERVER_DECISION_MEMORY_V176"&&
      m.version==="V176_APPEND_ONLY_RESEARCH_1"&&
      m.anchorId===anchor?.anchorId&&
      (m.status==="RECORDED"||m.status==="ALREADY_RECORDED")&&
      m.persistedDecision===true&&
      m.authorizesOrder===false&&m.paperRunId===null&&
      m.realizedPnlUsd===null
      ?m as V176MemoryAck:null;
    setState({status:"READ_ONLY",code:"",view,stamp,anchor,memory});
   }else if(payload["code"]==="RESEARCH_WITHHELD"){
    setState({status:"WITHHELD",code:"RESEARCH_WITHHELD",view:null,stamp:null,anchor:null,memory:null});
   }else{
    const code=typeof payload["code"]==="string"&&
      Object.hasOwn(labels,payload["code"])?payload["code"]:"SERVER_UNAVAILABLE";
    setState({status:"ERROR",code,view:null,stamp:null,anchor:null,memory:null});
   }
  }catch(error){
   if(sequence!==request.current)return;
   const code=error instanceof Error&&Object.hasOwn(labels,error.message)
    ?error.message:"SERVER_UNAVAILABLE";
   setState({status:"ERROR",code,view:null,stamp:null,anchor:null,memory:null});
  }finally{
   window.clearTimeout(timeout);
   if(activeController.current===controller)activeController.current=null;
  }
 };
 return <section className="v172-source-check" data-v172-source-check>
  <div className="v172-source-head">
   <strong><ShieldCheck size={14} aria-hidden="true"/>
    VETO / SERVER SOURCE CHECK</strong>
   <small>{ru?"Проверка сервера · без сделок":"Server review · no trades"}</small>
  </div>
  <p>{ru?
   "Перепроверить BTC/ETH по 1D и 4H свечам непосредственно на сервере Charts. Локальные свечи и паспорт не отправляются.":
   "Re-check BTC/ETH 1D and 4H closed bars independently in the Charts server process. No local candles or receipts are uploaded."}</p>
  <button type="button" disabled={state.status==="CHECKING"}
   onClick={()=>void check()}>
   <RefreshCw size={14} aria-hidden="true"/>
   {state.status==="CHECKING"?(ru?"Проверяем источник…":"Checking source…"):
    (ru?"Проверить на сервере":"Run server-side check")}
  </button>
  {state.status==="READ_ONLY"&&state.view&&<div className="v172-source-result" role="status">
   <span>{ru?"СЕРВЕР ПРОВЕРИЛ СВЕЧИ":"SOURCE RECHECKED ON SERVER"}</span>
   <small>{state.view.instrumentId} · 1D {state.view.observations?.dailyClosedBars??0} /
      4H {state.view.observations?.fourHourClosedBars??0}</small>
   {state.view.protocols.map(p=><div className="v172-source-line" key={p.protocol}>
    <strong>{name(p.protocol)}</strong><span>{p.status==="RESEARCH_CANDIDATE"?
     (ru?"Кандидат исследования":"Research candidate"):p.status==="NO_TRADE"?
      (ru?"НЕТ СДЕЛКИ":"NO TRADE"):"WITHHELD"}</span>
   </div>)}
   {state.stamp&&<div className="v173-source-stamp" data-v173-source-stamp>
    <strong>{ru?"SERVER STAMP · HMAC SHA-256":"SERVER STAMP · HMAC SHA-256"}</strong>
    <code title={state.stamp.proofId}>{state.stamp.proofId}</code>
    <small>{ru?"Подписано сервером Charts. Не подпись биржи и не сохранённый Decision ID. Истекает":
      "Signed by the Charts server, NOT the exchange or a saved Decision ID. Expires"}:
      {" "}{new Date(state.stamp.expiresAtMs).toISOString().slice(11,19)} UTC
    </small>
   </div>}
   {state.memory&&<small className="v176-memory-registered" role="status">
     {ru?"DECISION MEMORY · сервер подтвердил запись":
       "DECISION MEMORY · server record confirmed"}
   </small>}
   {state.anchor&&<div className="v175-server-anchor" data-v175-server-anchor>
     <strong>{ru?"СЕРВЕРНЫЙ ЯКОРЬ РЕШЕНИЯ":"SERVER DECISION ANCHOR"}</strong>
     <code>{state.anchor.anchorId}</code>
     <small>{ru?"Привязан к аккаунту · действует 14 дней · не записан в базу":
       "Owner-bound · 14-day validity · not saved to a database"}</small>
     <button type="button" onClick={()=>exportAnchor(state.anchor!)}>
       {ru?"Сохранить якорь JSON":"Save anchor JSON"}
     </button>
   </div>}
   <small>{ru?"Не подписано биржей · не сохранено в Decision Ledger · PnL отсутствует.":
    "Not exchange-signed · not a persisted decision · no attributable PnL."}</small>
  </div>}
  <Suspense fallback={null}>
    <VetoV175ServerFollowup instrumentId={instrumentId} ru={ru}/>
  </Suspense>
  <Suspense fallback={null}>
    <VetoV176DecisionMemory instrumentId={instrumentId} ru={ru}/>
  </Suspense>
  {(state.status==="ERROR"||state.status==="WITHHELD")&&<p className="v172-source-unavailable" role="status">
   <ShieldAlert size={14} aria-hidden="true"/>{labels[state.code]?.[ru?"ru":"en"]??"—"}
  </p>}
 </section>;
}
