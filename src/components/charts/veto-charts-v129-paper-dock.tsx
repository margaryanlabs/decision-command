/** VETO Bots on the chart, reusing the private Charts Paper dashboard. */
import {useEffect,useState} from "react";
import {Activity,ArrowUpRight,Bot,Clock3,ShieldAlert} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {choosePaperDockRun,parseVerifiedPrivatePaperPulse,paperDockOwnerRunLink,
 paperDockRunStatus,type PaperDockRun} from "@/domain/veto-charts-v129-paper-dock";
import {withPaperReadDeadline} from "@/domain/veto-charts-paper-read-deadline";
type State={kind:"loading"|"signed-out"|"ready"|"error";runs:PaperDockRun[];ownerId:string|null};
const client=vetoChartsSupabase();
const money=(n:number)=>new Intl.NumberFormat("en-US",{style:"currency",
 currency:"USD",maximumFractionDigits:2}).format(n);
export function VetoChartsV129PaperDock({symbol,ru,onOpenPaper}:{
 symbol:string;ru:boolean;onOpenPaper:(id:string)=>void;
}){
 const [state,setState]=useState<State>({kind:"loading",runs:[],ownerId:null});
 const [now,setNow]=useState(()=>Date.now());
 const [retryRevision,setRetryRevision]=useState(0);
 const [requestedRunId,setRequestedRunId]=useState<string|null>(null);
 // The selected bot belongs to a specific verified market; changing symbol
 // must never carry a prior-market run into the next instrument.
 useEffect(()=>setRequestedRunId(null),[symbol]);
 useEffect(()=>{
  let active=true,version=0;
  let activeRequest:number|null=null;
  const load=async()=>{
   if(!active||activeRequest!==null)return;
   const seq=++version;
   activeRequest=seq;
   try{
    if(!client)throw Error("PAPER_NOT_CONFIGURED");
    const auth=await withPaperReadDeadline(()=>client.auth.getUser(),12000);
    if(!active||seq!==version)return;
    if(auth.error)throw auth.error;
    if(!auth.data.user){
      setState({kind:"signed-out",runs:[],ownerId:null});return;
    }
    const ownerId=auth.data.user.id;
    setState(previous=>previous.ownerId===ownerId?previous:
      {kind:"loading",runs:[],ownerId:null});
    const answer=await withPaperReadDeadline(signal=>client.rpc("veto_chart_paper_dashboard").abortSignal(signal),12000);
    if(!active||seq!==version)return;
    if(answer.error)throw answer.error;
    const verify=await withPaperReadDeadline(()=>client.auth.getUser(),12000);
    if(!active||seq!==version)return;
    if(verify.error||verify.data.user?.id!==ownerId)throw Error("PAPER_OWNER_CHANGED");
    setState({kind:"ready",ownerId,runs:parseVerifiedPrivatePaperPulse(answer.data)});
   }catch{if(active&&seq===version)setState({kind:"error",ownerId:null,runs:[]});}
   finally{if(activeRequest===seq)activeRequest=null;}
  };
  void load();
  const poll=window.setInterval(()=>{if(document.visibilityState==="visible")void load();},45000);
  const clock=window.setInterval(()=>setNow(Date.now()),10000);
  const recheck=()=>{if(document.visibilityState==="visible")void load();};
  document.addEventListener("visibilitychange",recheck);
  window.addEventListener("focus",recheck);
  let deferredAuth:number|null=null;
  const subscription=client?.auth.onAuthStateChange(()=>{
    // Clear the previous owner's information immediately, then defer
    // getUser() until the auth callback releases the internal auth lock.
    version++;
    activeRequest=null;
    if(active){
      setState({kind:"loading",ownerId:null,runs:[]});
      setRequestedRunId(null);
    }
    if(deferredAuth!==null)window.clearTimeout(deferredAuth);
    deferredAuth=window.setTimeout(()=>{
      deferredAuth=null;
      if(active)void load();
    },0);
  });
  return()=>{active=false;version++;activeRequest=null;window.clearInterval(poll);window.clearInterval(clock);
    document.removeEventListener("visibilitychange",recheck);
    window.removeEventListener("focus",recheck);
    if(deferredAuth!==null)window.clearTimeout(deferredAuth);
    subscription?.data.subscription.unsubscribe();};
 },[retryRevision]);
 const sameMarket=state.kind==="ready"?
   state.runs.filter(r=>r.symbol===symbol):[];
 const run=sameMarket.find(r=>r.id===requestedRunId)??
   choosePaperDockRun(sameMarket,symbol);
 const sourceTime=run?.last_observed_at?
   new Date(run.last_observed_at).toLocaleString(ru?"ru-RU":"en-US",{
     year:"numeric",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit",
   }):null;
 const status=run?paperDockRunStatus(run,now):null;
 const href=run?paperDockOwnerRunLink(run.id):null;
 const change=run?run.equity-run.initial:null;
 return <section className="v129-paper-dock" data-v129-paper-dock data-v129-paper-state={state.kind}
  aria-label={ru?"VETO Bots на графике":"VETO Bots on chart"}>
  <header><div><Bot size={15}/><span>VETO Bots</span></div>
    <span className="v129-paper-flag">{ru?"Виртуальная торговля":"Paper trading"}</span></header>
  {state.kind==="loading"?<p role="status">{ru?"Проверяем серверный журнал…":"Verifying server ledger…"}</p>:
   state.kind==="error"?<div className="v129-paper-empty"><p role="status"><ShieldAlert size={15}/>
     {ru?"Не удалось подтвердить журнал. Состояние ботов неизвестно.":"Ledger could not be verified. Bot status unknown."}</p>
     <button type="button" onClick={()=>{setState({kind:"loading",ownerId:null,runs:[]});setRequestedRunId(null);setRetryRevision(n=>n+1);}}>{ru?"Повторить проверку":"Retry verification"}</button>
   </div>:
   state.kind==="signed-out"?<div className="v129-paper-empty"><p>{ru?"Войдите для просмотра личных Paper-стратегий.":"Sign in to view your private Paper strategies."}</p>
     <a href="/login/?returnTo=%2Faccount%3Fview%3Dbots">{ru?"Войти":"Sign in"}<ArrowUpRight size={14}/></a></div>:
   !run?<div className="v129-paper-empty" data-v189-paper-start>
     <div>
       <strong>{ru?"Нет личных Paper-запусков для этого рынка":"No private Paper runs for this market"}</strong>
       <p>{ru
         ?"Откройте личный кабинет для управления виртуальными стратегиями. Реальные ордера не выполняются."
         :"Manage virtual strategies in your account. No live orders are placed."}</p>
     </div>
     <a href="/account/?view=bots">{ru?"Открыть Paper Workspace":"Open Paper Workspace"}<ArrowUpRight size={14}/></a>
   </div>:
   <div className="v129-paper-body">
    {sameMarket.length>1&&<div className="v131-paper-switcher" data-v131-paper-switcher>
      <span>{ru?"МОИ СТРАТЕГИИ":"MY STRATEGIES"} · {sameMarket.length}</span>
      {sameMarket.length<=3?
        <div className="v131-paper-switch-buttons" role="group"
          aria-label={ru?"Выберите личного Paper-бота":"Select owner Paper Bot"}>
          {sameMarket.map((r,i)=><button type="button" key={r.id}
            data-v131-paper-run={r.id}
            aria-pressed={run.id===r.id}
            onClick={()=>setRequestedRunId(r.id)}>
            {r.strategy} <small>#{i+1}</small>
          </button>)}
        </div>:
        <select data-v131-paper-select
          aria-label={ru?"Выберите личного Paper-бота":"Select owner Paper Bot"}
          value={run.id} onChange={event=>setRequestedRunId(event.target.value)}>
          {sameMarket.map((r,i)=><option key={r.id} value={r.id}>
            {r.strategy} · {r.status} · #{i+1}
          </option>)}
        </select>}
    </div>}
    <div className="v129-paper-meta"><strong>{run.symbol} · {run.strategy}</strong>
      <span data-v129-heartbeat={status}><Activity size={13}/>
        {status==="LIVE"?"HEARTBEAT OK":status==="STALE"?"WAITING FOR SERVER":
        status==="PAUSED"?"PAUSED":status==="RISK_HALTED"?"RISK HALTED":run.status}</span></div>
    <div className="v129-paper-metrics">
      <div><small>{ru?"ВИРТУАЛЬНЫЙ EQUITY":"VIRTUAL EQUITY"}</small><strong>{money(run.equity)}</strong></div>
      <div><small>{ru?"Δ ОТ СТАРТА":"CHANGE FROM START"}</small>
        <strong data-v129-delta={change!==null&&change<0?"negative":"nonnegative"}>
          {change!==null?(change>0?"+":"")+money(change):"—"}</strong></div>
      <div><small>{ru?"РЕШЕНИЕ СЕРВЕРА":"SERVER DECISION"}</small><strong>{run.last_decision}</strong></div>
    </div>
    <div className="v131-paper-reason" data-v131-paper-reason>
      <span>{ru?"ПОСЛЕДНЯЯ ПРИЧИНА / СЕРВЕР":"LATEST REASON / SERVER"}</span>
      <p>{run.last_reason?.trim()||(
        ru?"Причина пока не зафиксирована.":"No reason recorded yet.")}</p>
      <small>{sourceTime?
        (ru?"Наблюдение: ":"Observed: ")+sourceTime:
        (ru?"Первого наблюдения ещё нет.":"No server observation yet.")}
      </small>
    </div>
    <footer><span><Clock3 size={13}/>{status==="LIVE"?
      (ru?"Свежий серверный heartbeat":"Fresh server heartbeat"):
      (ru?"Нет подтверждённого живого heartbeat":"No confirmed live heartbeat")}</span>
      <div><button type="button" onClick={()=>onOpenPaper(run.id)}>
        {ru?"Открыть Paper":"Paper details"}<ArrowUpRight size={14}/></button>
        {href&&<a href={href}>{ru?"В кабинет":"Command Center"}<ArrowUpRight size={14}/></a>}</div>
    </footer>
   </div>}
 </section>;
}
