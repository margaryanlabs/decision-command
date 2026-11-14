/**
 * VETO Charts V176 — one owner-scoped Decision Memory drawer.
 *
 * Extends the EXISTING /api/charts-memory endpoint (V120 preserved).
 * Does not invent a second memory backend or show unverified local V170
 * claims as persisted observations. User must explicitly request read.
 * No browser Supabase service role, direct table edits, Paper PnL or orders.
 */
import {useEffect,useRef,useState} from "react";
import {BookOpen,ChevronDown,RefreshCw,ShieldAlert} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import "./veto-charts-v176-memory.css";

type V176Decision={
 anchor_id:string;instrument_id:string;reference_closed_at_ms:number;
 reference_close:number;issuer_at_ms:number;recorded_at:string;
 adaptive_trend_status:"NO_TRADE"|"RESEARCH_CANDIDATE";
 adaptive_trend_reason:string;
 confirmed_breakout_status:"NO_TRADE"|"RESEARCH_CANDIDATE";
 confirmed_breakout_reason:string;
};
type V176Mark={
 anchor_id:string;subsequent_closed_bars:1|6|24;
 source_closed_at_ms:number;source_close:number;price_move_pct:number;
 observed_at:string;
};
type V176Memory={
 kind:"VETO_CHARTS_OWNER_DECISION_HISTORY_V176";
 ownerScoped:true;
 sourceTrust:"SERVER_FETCH_NOT_EXCHANGE_ATTESTED";
 paperLinkEstablished:false;tradePnlAvailable:false;
 decisions:V176Decision[];
 marks:V176Mark[];
};
type State={
 status:"IDLE"|"LOADING"|"READY"|"DISABLED"|"PLAN_REQUIRED"|"ERROR";
 evidence:V176Memory|null;
};
const EMPTY:State={status:"IDLE",evidence:null};
const date=(ms:number)=>new Date(ms).toISOString().slice(0,16).replace("T"," ")+" UTC";
const pct=(n:number)=>(n>0?"+":"")+n.toFixed(3)+"%";
const status=(code:V176Decision["adaptive_trend_status"],ru:boolean)=>
 code==="NO_TRADE"?(ru?"НЕТ СДЕЛКИ":"NO TRADE"):
  (ru?"КАНДИДАТ":"CANDIDATE");
const validDecision=(d:V176Decision)=>!!d&&
 typeof d.anchor_id==="string"&&/^v175-[a-f0-9]{64}$/.test(d.anchor_id)&&
 ["HYPERLIQUID:PERP:BTC","HYPERLIQUID:PERP:ETH"].includes(d.instrument_id)&&
 Number.isSafeInteger(d.reference_closed_at_ms)&&
 Number.isFinite(d.reference_close)&&d.reference_close>0&&
 Number.isSafeInteger(d.issuer_at_ms)&&
 ["NO_TRADE","RESEARCH_CANDIDATE"].includes(d.adaptive_trend_status)&&
 ["NO_TRADE","RESEARCH_CANDIDATE"].includes(d.confirmed_breakout_status)&&
 typeof d.adaptive_trend_reason==="string"&&
 typeof d.confirmed_breakout_reason==="string"&&
 typeof d.recorded_at==="string";
const validMark=(m:V176Mark)=>!!m&&
 typeof m.anchor_id==="string"&&/^v175-[a-f0-9]{64}$/.test(m.anchor_id)&&
 [1,6,24].includes(m.subsequent_closed_bars)&&
 Number.isSafeInteger(m.source_closed_at_ms)&&
 Number.isFinite(m.source_close)&&m.source_close>0&&
 Number.isFinite(m.price_move_pct)&&typeof m.observed_at==="string";
const validView=(v:V176Memory)=>!!v&&
 v.kind==="VETO_CHARTS_OWNER_DECISION_HISTORY_V176"&&
 v.ownerScoped===true&&
 v.sourceTrust==="SERVER_FETCH_NOT_EXCHANGE_ATTESTED"&&
 v.paperLinkEstablished===false&&v.tradePnlAvailable===false&&
 Array.isArray(v.decisions)&&v.decisions.length<=20&&
 Array.isArray(v.marks)&&v.marks.length<=60&&
 v.decisions.every(validDecision)&&v.marks.every(validMark)&&
 v.marks.every(m=>v.decisions.some(d=>d.anchor_id===m.anchor_id &&
    m.source_closed_at_ms===d.reference_closed_at_ms+
      m.subsequent_closed_bars*14_400_000));

export function VetoChartsV176DecisionMemory({instrumentId,ru}:{
 instrumentId:string;ru:boolean;
}){
 const [state,setState]=useState<State>(EMPTY);
 const request=useRef(0);
 const ctrl=useRef<AbortController|null>(null);
 useEffect(()=>{
   request.current++;ctrl.current?.abort();
   setState(EMPTY);
 },[instrumentId]);
 useEffect(()=>()=>{request.current++;ctrl.current?.abort();},[]);
 useEffect(()=>{
   const client=vetoChartsSupabase();
   if(!client)return;
   // Owner evidence may outlive the HTTP call: clear immediately on ANY
   // auth transition, not only when a new request/market is selected.
   const {data:{subscription}}=client.auth.onAuthStateChange(()=>{
     request.current++;
     ctrl.current?.abort();
     setState(EMPTY);
   });
   return ()=>subscription.unsubscribe();
 },[]);
 const load=async()=>{
  const generation=++request.current;
  ctrl.current?.abort();
  const abort=new AbortController();
  ctrl.current=abort;
  setState({status:"LOADING",evidence:null});
  const timer=window.setTimeout(()=>abort.abort(),14_000);
  try{
   const client=vetoChartsSupabase();
   if(!client)throw Error("AUTH_REQUIRED");
   const before=await client.auth.getUser();
   if(before.error||!before.data.user)throw Error("AUTH_REQUIRED");
   const session=await client.auth.getSession();
   if(session.error||!session.data.session?.access_token)
    throw Error("AUTH_REQUIRED");
   const response=await fetch("/api/charts-memory",{
    method:"GET",cache:"no-store",credentials:"same-origin",
    signal:abort.signal,headers:{
     Authorization:"Bearer "+session.data.session.access_token,
    },
   });
   const ct=response.headers.get("content-type")??"";
   if(!ct.toLowerCase().includes("application/json"))
    throw Error("SERVER_UNAVAILABLE");
   const raw:unknown=await response.json();
   const after=await client.auth.getUser();
   if(after.error||after.data.user?.id!==before.data.user.id)
    throw Error("AUTH_REQUIRED");
   if(generation!==request.current||abort.signal.aborted)return;
   if(!raw||typeof raw!=="object"||Array.isArray(raw))
    throw Error("SERVER_UNAVAILABLE");
   const data=raw as Record<string,unknown>;
   if(!response.ok||data["ok"]!==true)throw Error("SERVER_UNAVAILABLE");
   if(data["v176State"]==="DISABLED"){
    setState({status:"DISABLED",evidence:null});return;
   }
   if(data["v176State"]==="PLAN_REQUIRED"){
    setState({status:"PLAN_REQUIRED",evidence:null});return;
   }
   if(data["v176State"]!=="READY")throw Error("SERVER_UNAVAILABLE");
   const evidence=data["v176Research"] as V176Memory|null;
   if(!evidence||!validView(evidence))throw Error("SERVER_UNAVAILABLE");
   setState({status:"READY",evidence});
  }catch{
   if(generation===request.current)
    setState({status:"ERROR",evidence:null});
  }finally{
   window.clearTimeout(timer);
   if(ctrl.current===abort)ctrl.current=null;
  }
 };
 const matches=state.evidence?.decisions.filter(
   item=>item.instrument_id===instrumentId)??[];
 return <details className="v176-memory" data-v176-memory>
   <summary><span><BookOpen size={14} aria-hidden="true"/> VETO / DECISION MEMORY</span>
     <span>{ru?"Серверные решения":"Server decision history"}<ChevronDown size={14}/></span>
   </summary>
   <div className="v176-memory-body">
    <p>{ru?
      "Серверная история отдельно от Paper Bot. Здесь только зарегистрированные решения и закрытые рыночные отметки, если запись разрешена на этом стенде.":
      "Server-owned research history, separate from Paper Bot. Only recorded decisions and closed market observations appear when this host has enabled storage."}</p>
    <button type="button" disabled={state.status==="LOADING"} onClick={()=>void load()}>
      <RefreshCw size={14} aria-hidden="true"/>
      {state.status==="LOADING"?(ru?"Загружаем…":"Loading…"):
        (ru?"Показать историю":"Load my decision history")}
    </button>
    {state.status==="DISABLED"&&<p role="status">{ru?
       "Защищённая запись памяти на этом стенде не включена.":
       "Protected Decision Memory is not enabled on this host."}</p>}
    {state.status==="PLAN_REQUIRED"&&<p role="status">
      {ru?"Углублённая Decision Memory требует Pro. Базовые решения не скрываются этим тарифом.":
        "Advanced Decision Memory requires Pro. Basic decision history remains available."}
    </p>}
    {state.status==="ERROR"&&<p role="alert" className="v176-memory-error">
      <ShieldAlert size={14} aria-hidden="true"/>
      {ru?"История не подтверждена. Данные скрыты.":
        "History could not be validated. Records withheld."}
    </p>}
    {state.status==="READY"&&matches.length===0&&<p role="status">{ru?
      "По выбранному рынку зарегистрированных решений пока нет.":
      "No server-recorded research decisions for this market yet."}</p>}
    {state.status==="READY"&&matches.map(d=><article key={d.anchor_id}>
      <div className="v176-memory-row">
       <strong>{date(d.issuer_at_ms)}</strong>
       <small>SERVER-REGISTERED · NO TRADE AUTHORITY</small>
      </div>
      <code>{d.anchor_id}</code>
      <div className="v176-memory-strategies">
        <div><span>Adaptive Trend</span>
          <b>{status(d.adaptive_trend_status,ru)}</b>
          <small>{d.adaptive_trend_reason}</small></div>
        <div><span>Confirmed Breakout</span>
          <b>{status(d.confirmed_breakout_status,ru)}</b>
          <small>{d.confirmed_breakout_reason}</small></div>
      </div>
      <div className="v176-memory-marks">
       {([1,6,24] as const).map(n=>{
         const mark=state.evidence?.marks.find(m=>m.anchor_id===d.anchor_id &&
           m.subsequent_closed_bars===n);
         return <span key={n}>
           <small>{n} × 4H</small>
           <strong className={mark?.price_move_pct&&mark.price_move_pct>0?
             "v176-move-up":mark?.price_move_pct&&mark.price_move_pct<0?
             "v176-move-down":"v176-move-neutral"}>
             {mark?pct(mark.price_move_pct):"—"}</strong>
         </span>;
       })}
      </div>
    </article>)}
    <p className="v176-memory-disclaimer">{ru?
      "Только наблюдения по свечам Hyperliquid. Не подпись биржи, не доказанный бэктест, не Paper PnL. История не связана с исполняемыми ордерами.":
      "Hyperliquid candle observations only. Not exchange-signed, not a proven backtest or Paper PnL. No execution linkage."}</p>
   </div>
 </details>;
}
