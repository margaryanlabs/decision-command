/**
 * VETO Charts V176 — one owner-scoped Decision Memory drawer.
 *
 * Extends the EXISTING /api/charts-memory endpoint (V120 preserved).
 * Does not invent a second memory backend or show unverified local V170
 * claims as persisted observations. User must explicitly request read.
 * No browser Supabase service role, direct table edits, Paper PnL or orders.
 */
import { VetoDecisionPaperLink } from "./veto-decision-paper-link";
import {useEffect,useRef,useState} from "react";
import {BookOpen,ChevronDown,RefreshCw,ShieldAlert} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {formatVetoPrice} from "@/domain/veto-price-format";
import {validDecisionMarketMoves} from "@/domain/veto-charts-v176-memory-replay";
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
 status:"IDLE"|"LOADING"|"READY"|"AUTH_REQUIRED"|"DISABLED"|"PLAN_REQUIRED"|"ERROR";
 evidence:V176Memory|null;
};
const EMPTY:State={status:"IDLE",evidence:null};
function UtcTime({value}:{value:number}){
 const iso=new Date(value).toISOString();
 return <time dateTime={iso}>{iso.slice(0,19).replace("T"," ")+" UTC"}</time>;
}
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
 validDecisionMarketMoves(v.decisions,v.marks,Date.now());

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
  const timer=window.setTimeout(()=>{
   abort.abort();
   if(generation===request.current)setState({status:"ERROR",evidence:null});
  },14_000);
  try{
   const client=vetoChartsSupabase();
   if(!client)throw Error("SERVER_UNAVAILABLE");
   const before=await client.auth.getUser();
   if(before.error||!before.data.user)throw Error("AUTH_REQUIRED");
   const session=await client.auth.getSession();
   if(session.error||!session.data.session?.access_token||
      session.data.session.user.id!==before.data.user.id)
    throw Error("AUTH_REQUIRED");
   if(abort.signal.aborted)return;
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
  }catch(error){
   if(generation===request.current&&!abort.signal.aborted)
    setState({status:error instanceof Error&&error.message==="AUTH_REQUIRED"
      ?"AUTH_REQUIRED":"ERROR",evidence:null});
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
      "История зарегистрированных решений и последующих закрытий Hyperliquid 4H.":
      "The recorded decision and later Hyperliquid 4H closes."}</p>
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
    {state.status==="AUTH_REQUIRED"&&<p role="status">
      {ru?"Войдите в Charts, чтобы открыть свою историю.":"Sign in to Charts to open your history."}
      {" "}<a href="/account">{ru?"Вход в аккаунт":"Account sign-in"}</a>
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
       <strong>{ru?"На момент решения":"At the decision"}</strong>
       <small>{d.instrument_id.split(":").at(-1)} · 4H · HYPERLIQUID</small>
      </div>
      <dl className="v176-replay-facts">
       <div><dt>{ru?"Время решения":"Decision time"}</dt><dd><UtcTime value={d.issuer_at_ms}/></dd></div>
       <div><dt>{ru?"Опорное закрытие (USD)":"Reference close (USD)"}</dt>
         <dd>{formatVetoPrice(d.reference_close)} <UtcTime value={d.reference_closed_at_ms}/></dd></div>
      </dl>
      <code>{d.anchor_id}</code>
      <div className="v176-memory-strategies">
        <div><span>Adaptive Trend</span>
          <b>{status(d.adaptive_trend_status,ru)}</b>
          <small>{d.adaptive_trend_reason}</small></div>
        <div><span>Confirmed Breakout</span>
          <b>{status(d.confirmed_breakout_status,ru)}</b>
          <small>{d.confirmed_breakout_reason}</small></div>
      </div>
      <details className="v176-replay-later">
       <summary>{ru?"Что произошло после решения":"What happened after the decision"}</summary>
       <div className="v176-memory-marks">
       {([1,6,24] as const).map(n=>{
         const mark=state.evidence?.marks.find(m=>m.anchor_id===d.anchor_id &&
           m.subsequent_closed_bars===n);
         return <span key={n}>
           <small>{n} × 4H</small>
           {mark?<><strong className={mark.price_move_pct>0?
             "v176-move-up":mark.price_move_pct<0?"v176-move-down":"v176-move-neutral"}>
             {pct(mark.price_move_pct)}</strong>
             <small>{formatVetoPrice(mark.source_close)} USD</small>
             <small><UtcTime value={mark.source_closed_at_ms}/></small></>:
             <small>{ru?"Закрытие ещё не записано":"Close not recorded yet"}</small>}
         </span>;
       })}
       </div>
      </details>
      <VetoDecisionPaperLink anchor={d.anchor_id} instrument={d.instrument_id}
        momentum={d.adaptive_trend_status==="RESEARCH_CANDIDATE"}
        breakout={d.confirmed_breakout_status==="RESEARCH_CANDIDATE"} ru={ru}/>
    </article>)}
    <p className="v176-memory-disclaimer">{ru?
      "Изменение рыночной цены от опорного закрытия. Источник — серверная выборка свечей Hyperliquid. Исполнения и Paper PnL доступны в журнале Paper.":
      "Market price change from the reference close. Source: Hyperliquid candles fetched by the Charts server. Simulated fills and Paper PnL belong to the Paper journal."}</p>
   </div>
 </details>;
}
