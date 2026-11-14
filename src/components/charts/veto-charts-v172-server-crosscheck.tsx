/**
 * V172 optional manual check in the existing Charts SSR app, not a trade CTA.
 * Sends ONLY canonical instrumentId + an existing Charts bearer token.
 * Never uploads chart candles, a local V170 JSON, equity or private portfolio.
 */
import {useEffect,useRef,useState} from "react";
import {RefreshCw,ShieldAlert,ShieldCheck} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {
 isV172SupportedInstrument,
 type V172ServerResearchView,
} from "@/domain/veto-charts-v172-server-research";
import "./veto-charts-v172-server-crosscheck.css";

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
};
const empty:State={status:"IDLE",code:"",view:null,stamp:null};
const labels:Record<string,{ru:string;en:string}>={
 AUTH_REQUIRED:{ru:"Войдите в аккаунт Charts для серверной проверки.",en:"Sign in to Charts for a server-side check."},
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
 const check=async()=>{
  const sequence=++request.current;
  activeController.current?.abort();
  const controller=new AbortController();
  activeController.current=controller;
  setState({status:"CHECKING",code:"",view:null,stamp:null});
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
    setState({status:"READ_ONLY",code:"",view,stamp});
   }else if(payload["code"]==="RESEARCH_WITHHELD"){
    setState({status:"WITHHELD",code:"RESEARCH_WITHHELD",view:null,stamp:null});
   }else{
    const code=typeof payload["code"]==="string"&&
      Object.hasOwn(labels,payload["code"])?payload["code"]:"SERVER_UNAVAILABLE";
    setState({status:"ERROR",code,view:null,stamp:null});
   }
  }catch(error){
   if(sequence!==request.current||controller.signal.aborted)return;
   const code=error instanceof Error&&Object.hasOwn(labels,error.message)
    ?error.message:"SERVER_UNAVAILABLE";
   setState({status:"ERROR",code,view:null});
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
   <small>{ru?"Не подписано биржей · не сохранено в Decision Ledger · PnL отсутствует.":
    "Not exchange-signed · not a persisted decision · no attributable PnL."}</small>
  </div>}
  {(state.status==="ERROR"||state.status==="WITHHELD")&&<p className="v172-source-unavailable" role="status">
   <ShieldAlert size={14} aria-hidden="true"/>{labels[state.code]?.[ru?"ru":"en"]??"—"}
  </p>}
 </section>;
}
