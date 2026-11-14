/**
 * V175 manual server-followup view. A browser can import the previously
 * saved server-signed anchor; the server independently checks HMAC + owner,
 * and fetches fresh future source candles. No user OHLCV can be submitted.
 */
import {useEffect,useRef,useState} from "react";
import {ChevronDown,FileCheck2,RefreshCw,ShieldAlert} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import type {
 V175ServerAnchor,V175FollowupReadout,
} from "@/domain/veto-charts-v175-server-price-path";
import "./veto-charts-v175-server-followup.css";

type FollowupState={
 status:"IDLE"|"VALIDATING"|"ANCHOR_READY"|"CHECKING"|
   "AWAITING"|"PARTIAL"|"COMPLETE"|"ERROR";
 anchor:V175ServerAnchor|null;
 view:V175FollowupReadout|null;
 error:string|null;
};
const EMPTY:FollowupState={status:"IDLE",anchor:null,view:null,error:null};
const messages:Record<string,{ru:string;en:string}>={
 AUTH_REQUIRED:{ru:"Для сверки войдите в аккаунт Charts.",
   en:"Sign in to your Charts account to verify this anchor."},
 PLAN_REQUIRED:{ru:"Сверка серверного якоря требует действующего Pro. Ранее сохранённый файл не удалён.",
   en:"Server anchor follow-up requires active Pro. Your saved anchor file is unchanged."},
 MEMBERSHIP_UNAVAILABLE:{ru:"Сейчас нельзя подтвердить подписку, поэтому новые данные не загружены.",
   en:"Subscription access cannot be verified; no new data was fetched."},
 INVALID_FILE:{ru:"Выберите JSON-файл серверного якоря V175 (до 2,4 КБ).",
   en:"Choose a saved V175 server-anchor JSON file (max 2.4 KB)."},
 WRONG_MARKET:{ru:"Якорь относится к другому активу или источнику.",
   en:"This anchor belongs to another instrument or venue."},
 INVALID_OR_EXPIRED_ANCHOR:{ru:"Сервер не подтвердил подпись, владельца или срок действия.",
   en:"The server could not verify the signature, owner or validity window."},
 RATE_LIMITED:{ru:"Повторная сверка временно ограничена.",
   en:"Source review is rate-limited."},
 FOLLOWUP_NOT_ENABLED:{ru:"Серверный Follow-Up не включён на этом стенде.",
   en:"Server Follow-Up is not enabled on this host."},
 SOURCE_UNAVAILABLE:{ru:"История Hyperliquid сейчас недоступна.",
   en:"Hyperliquid historical source is currently unavailable."},
 SOURCE_WITHHELD:{ru:"Сервер отклонил историю или не нашёл нужный участок.",
   en:"The server withheld invalid or unavailable source history."},
 SERVER_UNAVAILABLE:{ru:"Серверный маршрут недоступен на этом стенде.",
   en:"The server route is unavailable on this host."},
};
const utc=(ms:number)=>new Date(ms).toISOString().slice(0,16).replace("T"," ")+" UTC";
const num=(n:number)=>(n>0?"+":"")+n.toFixed(3)+"%";

export function VetoChartsV175ServerFollowup({instrumentId,ru}:{
 instrumentId:string;ru:boolean;
}){
 const [state,setState]=useState<FollowupState>(EMPTY);
 const generation=useRef(0);
 const controller=useRef<AbortController|null>(null);
 useEffect(()=>{
  generation.current++;
  controller.current?.abort();
  setState(EMPTY);
 },[instrumentId]);
 useEffect(()=>()=>{generation.current++;controller.current?.abort();},[]);
 useEffect(()=>{
   const client=vetoChartsSupabase();
   if(!client)return;
   const {data:{subscription}}=client.auth.onAuthStateChange(()=>{
     generation.current++;
     controller.current?.abort();
     setState(EMPTY);
   });
   return ()=>subscription.unsubscribe();
 },[]);
 const importAnchor=async(file:File|undefined)=>{
  const request=++generation.current;
  controller.current?.abort();
  setState({status:"VALIDATING",anchor:null,view:null,error:null});
  try{
   if(!file||!file.name.toLowerCase().endsWith(".json")||
       file.size<1||file.size>2400)throw new Error("INVALID_FILE");
   const text=await file.text();
   if(text.length>2400)throw new Error("INVALID_FILE");
   const parsed:unknown=JSON.parse(text);
   if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))
     throw new Error("INVALID_FILE");
   const raw=parsed as Partial<V175ServerAnchor>;
   if(raw.kind!=="VETO_CHARTS_SERVER_PROSPECTIVE_ANCHOR_V175"||
      raw.version!=="V175_ANCHOR_1"||
      raw.provenance!=="CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED"||
      typeof raw.anchorId!=="string"||!/^v175-[a-f0-9]{64}$/.test(raw.anchorId)||
      typeof raw.signature!=="string"||!/^[a-f0-9]{64}$/.test(raw.signature)||
      raw.storedInOwnerLedger!==false||raw.hasPaperLink!==false||
      raw.paperRunId!==null||raw.realizedPnlUsd!==null||
      raw.authorizesLiveOrder!==false||raw.authorizesPaperOrder!==false||
      !["NO_TRADE","RESEARCH_CANDIDATE"].includes(raw.adaptiveTrendStatus??"")||
      !["NO_TRADE","RESEARCH_CANDIDATE"].includes(raw.confirmedBreakoutStatus??"")||
      typeof raw.adaptiveTrendReason!=="string"||
      typeof raw.confirmedBreakoutReason!=="string")
     throw new Error("INVALID_FILE");
   if(raw.instrumentId!==instrumentId)throw new Error("WRONG_MARKET");
   if(request!==generation.current)return;
   // The client cannot verify HMAC. "Ready" only means the input is
   // structurally plausible; server verification is always mandatory.
   setState({status:"ANCHOR_READY",anchor:parsed as V175ServerAnchor,
     view:null,error:null});
  }catch(error){
   if(request!==generation.current)return;
   const code=error instanceof Error&&error.message==="WRONG_MARKET"?
     "WRONG_MARKET":"INVALID_FILE";
   setState({status:"ERROR",anchor:null,view:null,error:code});
  }
 };
 const review=async()=>{
  const anchor=state.anchor;
  if(!anchor||anchor.instrumentId!==instrumentId)return;
  const request=++generation.current;
  controller.current?.abort();
  const abort=new AbortController();
  controller.current=abort;
  setState({status:"CHECKING",anchor,view:null,error:null});
  const timeout=window.setTimeout(()=>abort.abort(),15_000);
  try{
   const client=vetoChartsSupabase();
   if(!client)throw new Error("AUTH_REQUIRED");
   const before=await client.auth.getUser();
   if(before.error||!before.data.user)throw new Error("AUTH_REQUIRED");
   const session=await client.auth.getSession();
   if(session.error||!session.data.session?.access_token)
     throw new Error("AUTH_REQUIRED");
   if(abort.signal.aborted)return;
   const response=await fetch("/api/charts-followup",{
     method:"POST",credentials:"same-origin",cache:"no-store",signal:abort.signal,
     headers:{"Content-Type":"application/json",
       "Authorization":"Bearer "+session.data.session.access_token},
     body:JSON.stringify({anchor}),
   });
   if(!(response.headers.get("content-type")??"")
     .toLowerCase().includes("application/json"))
     throw new Error("SERVER_UNAVAILABLE");
   const body:unknown=await response.json();
   const after=await client.auth.getUser();
   if(after.error||after.data.user?.id!==before.data.user.id)
     throw new Error("AUTH_REQUIRED");
   if(request!==generation.current||abort.signal.aborted)return;
   if(!body||typeof body!=="object"||Array.isArray(body))
     throw new Error("SERVER_UNAVAILABLE");
   const result=body as Record<string,unknown>;
   if(result["ok"]!==true||!response.ok){
     const code=typeof result["code"]==="string"&&
       Object.hasOwn(messages,result["code"])?
       result["code"]:"SERVER_UNAVAILABLE";
     throw new Error(code);
   }
   const view=result["view"] as Partial<V175FollowupReadout>|undefined;
   if(view?.kind!=="VETO_CHARTS_SERVER_PRICE_PATH_V175"||
      view.anchorId!==anchor.anchorId||
      view.instrumentId!==instrumentId||
      (view.status!=="AWAITING"&&view.status!=="PARTIAL"&&
       view.status!=="COMPLETE")||
      view.sourceTrust!=="CHARTS_SERVER_FETCH_STRUCTURAL_NOT_EXCHANGE_SIGNED"||
      view.collectionMode!=="USER_REQUESTED_NOT_CONTINUOUS"||
      view.storedInOwnerLedger!==false||view.hasPaperLink!==false||
      view.realizedPnlUsd!==null||view.netTradingReturnPct!==null||
      view.authorizesPaperOrder!==false||view.authorizesLiveOrder!==false||
      !Array.isArray(view.marks)||view.marks.length>3||
      !view.marks.every(x=>[1,6,24].includes(x.subsequentClosedBars)&&
        Number.isFinite(x.close)&&Number.isFinite(x.priceMovePct)&&
        Number.isSafeInteger(x.closedAtMs)))
     throw new Error("SOURCE_WITHHELD");
   setState({status:view.status,anchor,
     view:view as V175FollowupReadout,error:null});
  }catch(error){
   if(request!==generation.current)return;
   const code=error instanceof Error&&Object.hasOwn(messages,error.message)?
     error.message:"SERVER_UNAVAILABLE";
   setState({status:"ERROR",anchor,view:null,error:code});
  }finally{
   window.clearTimeout(timeout);
   if(controller.current===abort)controller.current=null;
  }
 };
 const busy=state.status==="VALIDATING"||state.status==="CHECKING";
 return <details className="v175-followup" data-v175-followup>
  <summary><span>VETO / SERVER FOLLOW-UP</span>
   <span>{ru?"Проверка будущих свечей":"Verify later closed bars"} <ChevronDown size={14}/></span>
  </summary>
  <div className="v175-followup-body">
   <p>{ru?
     "Импортируйте сохранённый серверный якорь V175. Подпись и владельца проверит сервер, затем сам получит последующие 4H-свечи. Это не торговый PnL.":
     "Import a saved V175 server anchor. The server verifies its signature and owner, then fetches subsequent 4h closes itself. This is not trading PnL."}</p>
   <label className="v175-followup-file">
    <FileCheck2 size={14} aria-hidden="true"/>
    {ru?"Выбрать серверный паспорт":"Choose server anchor JSON"}
    <input type="file" accept=".json,application/json"
     aria-label={ru?"Выбрать серверный якорь VETO":"Choose VETO server anchor"}
     onChange={event=>{
       const file=event.currentTarget.files?.[0];
       event.currentTarget.value="";
       void importAnchor(file);
     }}/>
   </label>
   {state.anchor&&<div className="v175-followup-meta">
    <small>{ru?"Якорь ещё не проверен сервером":"Anchor not yet server-verified"}</small>
    <code>{state.anchor.anchorId}</code>
    <small>{ru?"Источник":"Source"}: {state.anchor.instrumentId}</small>
    <div className="v175-followup-strategies">
      <span>Adaptive Trend <strong>{state.anchor.adaptiveTrendStatus}</strong>
        <small>{state.anchor.adaptiveTrendReason}</small></span>
      <span>Confirmed Breakout <strong>{state.anchor.confirmedBreakoutStatus}</strong>
        <small>{state.anchor.confirmedBreakoutReason}</small></span>
    </div>
   </div>}
   {state.anchor&&<button type="button" disabled={busy}
     className="v175-followup-trigger" onClick={()=>void review()}>
     <RefreshCw size={14} aria-hidden="true"/>
     {state.status==="CHECKING"?(ru?"Проверяем на сервере…":"Checking server evidence…"):
       (ru?"Проверить закрытые свечи на сервере":"Verify later bars on server")}
   </button>}
   {busy&&<p role="status">{ru?"Проверяем источник…":"Checking source…"}</p>}
   {state.error&&<p role="alert" className="v175-followup-error">
    <ShieldAlert size={14} aria-hidden="true"/>
    {messages[state.error]?.[ru?"ru":"en"]??"—"}
   </p>}
   {state.view&&<div className="v175-followup-result" role="status">
    <strong>{ru?"СЕРВЕРНЫЕ НАБЛЮДЕНИЯ":"SERVER SOURCE OBSERVATIONS"}</strong>
    <small>{state.view.status==="AWAITING"?
      (ru?"Следующая свеча ещё не закрылась.":"No subsequent candle closed yet."):
      state.view.status==="PARTIAL"?
      (ru?"Частичная история. Отсутствующие горизонты скрыты.":
       "Partial history. Missing horizons are withheld."):
       (ru?"24 последующие 4H-свечи проверены.":
        "24 subsequent 4h candles observed.")}</small>
    {([1,6,24] as const).map(n=>{
      const bar=state.view?.marks.find(m=>m.subsequentClosedBars===n);
      return <div className="v175-followup-mark" key={n}>
       <span>{n===1?(ru?"1 свеча":"1 closed bar"):
         n===6?(ru?"6 свечей":"6 closed bars"):
         (ru?"24 свечи":"24 closed bars")}</span>
       <div>
        <strong className={bar?.priceMovePct&&bar.priceMovePct>0?
         "v175-up":bar?.priceMovePct&&bar.priceMovePct<0?
         "v175-down":"v175-neutral"}>
         {bar?num(bar.priceMovePct):"—"}</strong>
        <small>{bar?utc(bar.closedAtMs):(ru?"Нет данных":"Not observed")}</small>
       </div>
      </div>;
    })}
   </div>}
   <p className="v175-followup-disclaimer">{ru?
     "Подписанный сервером источник ≠ подпись биржи. Это изменение цены, не исполнение и не прибыль. Якорь не хранится в серверной Decision Memory.":
     "Charts-server stamp ≠ exchange signature. Price movement, not fills or profits. This anchor is not stored in server Decision Memory."}</p>
  </div>
 </details>;
}
