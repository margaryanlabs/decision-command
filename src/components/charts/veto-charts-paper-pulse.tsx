/** Owner-scoped Paper status: no fabricated balances or client-side P&L. */
import {useEffect,useRef,useState} from "react";
import {VetoPaperPortfolioSummary} from "./veto-paper-portfolio-summary";
import {VetoPaperEquityPlot} from "./veto-paper-equity-plot";
import {VetoPaperRiskSnapshot} from "./veto-paper-risk-snapshot";
import {VetoPaperChanges} from "./veto-paper-changes";
import {ArrowUpRight,Bot,ChevronDown,Clock3,ShieldAlert} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {parseVerifiedPrivatePaperPulse,type PaperDockRun} from "@/domain/veto-charts-v129-paper-dock";
import {vetoPaperSessionAction} from "@/domain/veto-charts-paper-auth-continuity";
import {withPaperReadDeadline} from "@/domain/veto-charts-paper-read-deadline";
type Run=PaperDockRun;
type State={kind:"loading"|"ready"|"empty"|"error";runs:Run[];reason?:string;readAt?:number};
const client=vetoChartsSupabase();
const fresh=(s:string|null,now:number)=>!!s&&Number.isFinite(Date.parse(s))&&
 now>=Date.parse(s)&&now-Date.parse(s)<160000;
const botLabel=(r:Run)=>({
  VETO_GUARDED:"Guarded Fusion",
  MOMENTUM:"Momentum 5/20",
  MEAN_REVERSION:"Mean Reversion",
  BREAKOUT:"Range Breakout",
} as Record<string,string>)[r.strategy]??r.strategy;
const currency=(n:number)=>new Intl.NumberFormat("en-US",{
 style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);
export function VetoChartsPaperPulse({userId,onOpenBots,onOpenBot,ru=true,portfolio=false,risk=false}:{
  userId:string;onOpenBots:()=>void;onOpenBot?:(runId:string)=>void;ru?:boolean;portfolio?:boolean;risk?:boolean;
}){
 const [state,setState]=useState<State>({kind:"loading",runs:[]});
 const [now,setNow]=useState(()=>Date.now());
 const [retryRevision,setRetryRevision]=useState(0);
 // UI continuity is based on the LAST RPC+getUser verified owner, never on
 // a browser-stored account ID or an unverified event payload alone.
 const verifiedOwnerRef=useRef<string|null>(null);
 useEffect(()=>{
   // UI freshness must expire even if a once-RUNNING worker stops reporting.
   const ticker=window.setInterval(()=>setNow(Date.now()),10_000);
   return()=>window.clearInterval(ticker);
 },[]);
 useEffect(()=>{
  let active=true;
  let version=0;
  let activeRequest:number|null=null;
  let deferredAuth:number|null=null;
  verifiedOwnerRef.current=null;
  setState({kind:"loading",runs:[]});
  const load=async()=>{
   // The 60s heartbeat must not make a slow private owner request obsolete.
   // Explicit retry creates a fresh effect; actual account changes revoke
   // this request token and always permit a new owner verification.
   if(activeRequest!==null)return;
   const request=++version;
   activeRequest=request;
   try{
    if(!client)throw Error("PAPER_BACKEND_UNCONFIGURED");
    const first=await withPaperReadDeadline(
     ()=>client.auth.getUser(),12000
    );
    if(!active||request!==version)return;
    if(first.error||first.data.user?.id!==userId)throw Error("PAPER_OWNER_CHANGED");
    // A hung private RPC must not monopolize the overview's single-flight
    // slot forever. Timeout is unverified, not an empty account.
    const {data,error}=await withPaperReadDeadline(
     signal=>client.rpc("veto_chart_paper_dashboard").abortSignal(signal),12000
    );
    if(!active||request!==version)return;
    if(error)throw error;
    const second=await withPaperReadDeadline(
     ()=>client.auth.getUser(),12000
    );
    if(!active||request!==version)return;
    if(second.error||second.data.user?.id!==userId)throw Error("PAPER_OWNER_CHANGED");
    const runs=parseVerifiedPrivatePaperPulse(data,portfolio||risk,!portfolio&&!risk);
    if(!active||request!==version)return;
    // Only the verified RPC+current getUser pair can retain a private ledger
    // across benign token refresh / INITIAL_SESSION / USER_UPDATED.
    verifiedOwnerRef.current=userId;
    setState({kind:runs.length?"ready":"empty",runs,readAt:Date.now()});
   }catch(e){
    if(active&&request===version){
     const ownerChanged=e instanceof Error&&e.message==="PAPER_OWNER_CHANGED";
     if(ownerChanged)verifiedOwnerRef.current=null;
     // Never expose raw SQL/PostgREST errors, owner identifiers or tokens.
     setState({kind:"error",runs:[],
       reason:ownerChanged?"PAPER_OWNER_CHANGED":"PAPER_UNVERIFIED_DASHBOARD"});
    }
   }finally{
    if(activeRequest===request)activeRequest=null;
   }
  };
  void load();
  const timer=window.setInterval(()=>{
    if(document.visibilityState==="visible")void load();
  },60000);
  const subscription=client?.auth.onAuthStateChange((event,session)=>{
    if(!active)return;
    const nextOwnerId=session?.user?.id??null;
    // Same-owner TOKEN_REFRESHED and INITIAL_SESSION are not sign-outs.
    // Actual A->B switches and SIGNED_OUT revoke before any follow-up RPC.
    if(vetoPaperSessionAction(verifiedOwnerRef.current,event,nextOwnerId)==="KEEP")
     return;
    verifiedOwnerRef.current=null;
    version++;
    activeRequest=null;
    setState({kind:"loading",runs:[]});
    if(deferredAuth!==null)window.clearTimeout(deferredAuth);
    deferredAuth=window.setTimeout(()=>{
      deferredAuth=null;
      if(active)void load();
    },0);
  });
  return()=>{
    active=false;version++;activeRequest=null;verifiedOwnerRef.current=null;window.clearInterval(timer);
    if(deferredAuth!==null)window.clearTimeout(deferredAuth);
    subscription?.data.subscription.unsubscribe();
  };
 },[userId,retryRevision,portfolio,risk]);
 const active=state.runs.filter(r=>r.status==="RUNNING"&&fresh(r.last_observed_at,now)).length;
 const stale=state.runs.filter(r=>r.status==="RUNNING"&&!fresh(r.last_observed_at,now)).length;
 const time=(s:string|null)=>s&&Number.isFinite(Date.parse(s))?Date.parse(s):0;
 const ordered=[...state.runs].sort((a,b)=>
   time(b.last_observed_at)-time(a.last_observed_at)||a.id.localeCompare(b.id));
 const recent=ordered[0];
 const details=recent?.portfolio;
 const title=risk?(ru?"Риск Paper":"Paper risk"):portfolio?(ru?"Портфель Paper Trading":"Paper Trading portfolio"):(ru?"Мои Paper-запуски":"My Paper runs");
 const metrics=details&&recent?[
  [ru?"Доступный виртуальный капитал":"Available virtual cash",currency(details.cash)],
  [ru?"Реализованный PnL":"Realized PnL",currency(details.realized)],
  [ru?"Комиссии":"Fees",currency(details.fees)],
  [ru?"Текущая просадка":"Current drawdown",details.highWater>0
    ?Math.max(0,100*(details.highWater-recent.equity)/details.highWater).toFixed(2)+"%":"—"],
 ]:[];
 const Heading=portfolio||risk?"h3":"h2";
 return <section className="vc125-pulse ve-paper" aria-label={title} data-v125-pulse={state.kind}>
  <header><div><Heading>{title}</Heading>
    <p>{ru?"Виртуальный капитал · журнал Paper":"Virtual capital · Paper ledger"}</p></div>
   <button type="button" onClick={onOpenBots}>{ru?"Управление":"Manage"} <ArrowUpRight size={16}/></button>
  </header>
  {state.kind==="error"?<div className="vc125-pulse-error">
   <p role="alert" className="vc125-pulse-msg">
    <ShieldAlert size={17}/> {state.reason==="PAPER_OWNER_CHANGED"
     ?(ru?"Сессия изменилась. Войдите снова.":"Your session changed. Sign in again.")
     :(ru?"Не удалось подтвердить состояние Paper-запусков.":"Paper run status could not be verified.")}
   </p>
   <button type="button" className="vc125-pulse-retry"
     onClick={()=>setRetryRevision(current=>current+1)}>
     {ru?"Повторить проверку":"Retry"} <ArrowUpRight size={16} aria-hidden="true"/>
   </button>
  </div>
  :state.kind==="loading"?<p role="status" className="vc125-pulse-msg">{ru?"Загрузка журнала…":"Loading ledger…"}</p>
  :state.kind==="empty"?<div className="ve-paper-empty">
    <p className="vc125-pulse-msg"><Bot size={19} aria-hidden="true"/> {ru
      ?"Ожидаем первое наблюдение Paper."
      :"Waiting for the first Paper observation."}</p>
    <a className="vi-action" href="/market-research">
      {ru?"Публичное исследование Paper":"Public Paper Research"}<ArrowUpRight size={15} aria-hidden="true"/>
    </a>
   </div>
  :risk?<VetoPaperRiskSnapshot runs={ordered} now={now} ru={ru}/>:<><div className="vc125-pulse-stats">
   <div><small>{ru?"ЗАПУСКИ":"RUNS"}</small><strong>{state.runs.length}</strong></div>
   <div><small>{ru?"ОБНОВЛЯЮТСЯ":"REPORTING"}</small><strong>{active}</strong></div>
   <div><small>{ru?"ОЖИДАЮТ ОБНОВЛЕНИЯ":"AWAITING UPDATE"}</small><strong>{stale}</strong></div>
   <div><small>{ru?"ПОСЛЕДНЯЯ ОЦЕНКА КАПИТАЛА":"LATEST PAPER EQUITY"}</small><strong>{recent?currency(recent.equity):"—"}</strong></div>
  </div>
  {!portfolio&&state.readAt!==undefined&&<VetoPaperChanges runs={state.runs} readAt={state.readAt} ru={ru}/>}
  {portfolio && <VetoPaperPortfolioSummary runs={state.runs} asOf={state.readAt ?? now} ru={ru}/>}
  {details&&recent&&<div className="vi-workspace vi-portfolio-readout">
   <div className="vi-panel">
    <h3>{recent.symbol} · {ru?"Последний Paper-запуск":"Latest Paper run"}</h3>
    <p>{ru?"Капитал по наблюдениям из журнала":"Equity from recorded ledger marks"}</p>
    <VetoPaperEquityPlot key={recent.id} run={{initial:recent.initial,ticks:details.ticks}} ru={ru} interactive/>
    <p>{(ru?"Открытый виртуальный объём":"Open simulated quantity")+" · "+details.qty+" "+recent.symbol}</p>
   </div>
   <div className="vi-grid">{metrics.map(([label,value])=><div className="vi-panel vi-metric" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
  </div>}
  <div className="vc128-bot-list" aria-label={ru?"Личные Paper-запуски":"Private Paper runs"}>
    {ordered.slice(0,3).map(r=>{
      const isLive=r.status==="RUNNING"&&fresh(r.last_observed_at,now);
      const delta=r.equity-r.initial;
      const stateLabel=isLive?(ru?"ДАННЫЕ СВЕЖИЕ":"HEARTBEAT OK"):
        r.status==="RUNNING"?(ru?"ОЖИДАНИЕ СЕРВЕРА":"WAITING FOR SERVER"):r.status;
      return <article key={r.id} data-v128-bot-card data-v128-bot-status={isLive?"live":"not-live"}>
        <div className="vc128-bot-meta">
          <span className="vc128-bot-market">{r.symbol}</span>
          <div><strong>{botLabel(r)}</strong><small>{stateLabel}</small></div>
          {r.last_decision?.trim()&&<span className="vc128-bot-decision">{r.last_decision}</span>}
        </div>
        <div className="vc128-bot-values">
          <div><small>{isLive?(ru?"КАПИТАЛ PAPER · СВЕЖАЯ ОЦЕНКА":"SERVER PAPER EQUITY · RECENT"):(ru?"ПОСЛЕДНЯЯ ОЦЕНКА PAPER":"LAST RECORDED PAPER EQUITY")}</small><strong>{currency(r.equity)}</strong></div>
          <div><small>{isLive?(ru?"Δ КАПИТАЛА / PAPER":"Δ EQUITY / VIRTUAL"):(ru?"ИСТОРИЧЕСКАЯ Δ / PAPER":"HISTORICAL Δ / PAPER ONLY")}</small>
            <strong data-v128-delta={delta<0?"negative":delta>0?"positive":"flat"}>
             {delta>0?"+":""}{currency(delta)}</strong></div>
        </div>
        {!isLive&&<p className="vc125-pulse-msg" data-v175-paper-snapshot="historical">
          <Clock3 size={13}/>
          {r.status==="RISK_HALTED"?
           (ru?"Paper остановлен по риску. Показана последняя сохранённая оценка.":"Risk controls halted Paper. Showing the last recorded valuation."):
           (ru?"Показана историческая оценка Paper.":"Showing a historical Paper valuation.")}
          {r.last_observed_at&&<time dateTime={r.last_observed_at}>
           {" · "+new Date(r.last_observed_at).toLocaleString(ru?"ru-RU":"en-US",{
             timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit",
           })+" UTC"}
          </time>}
        </p>}
        {r.last_decision?.trim()&&r.last_reason?.trim()&&<details className="ve-paper-reason">
          <summary>{ru?"Причина последнего решения":"Why this decision?"}<ChevronDown size={15} aria-hidden="true"/></summary>
          <p>{r.last_reason}</p>
        </details>}
        <div className="vc128-bot-footer">
          <span><Clock3 size={12}/>{r.last_observed_at?
            (isLive?(ru?"Сервер наблюдает":"Server observing"):r.status==="RISK_HALTED"?
              (ru?"ОСТАНОВКА ПО РИСКУ · последняя оценка":"RISK HALTED · last recorded mark"):
              (ru?"Нет свежего heartbeat · историческая оценка":"STALE · historical valuation")):(ru?"Нет наблюдения":"No observation")}</span>
          <button type="button" onClick={()=>{
            if(onOpenBot)onOpenBot(r.id);else onOpenBots();
          }}>{ru?"Открыть бота":"Open run"} <ArrowUpRight size={14}/></button>
        </div>
      </article>;
    })}
  </div>{ordered.length>3&&<p className="vc128-bot-overflow">
    {ru?`Показаны 3 из ${ordered.length} запусков.`:`Showing 3 of ${ordered.length} runs.`}
    <button type="button" onClick={onOpenBots}>{ru?"Все запуски":"All runs"} <ArrowUpRight size={13}/></button>
  </p>}
  </>}
 </section>;
}
