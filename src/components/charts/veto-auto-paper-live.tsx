/**
 * VETO Charts · real prospective server Paper Bot.
 * Every displayed quote/fill comes from the authenticated server ledger.
 * Public observer reads are real paper market observations, never backfills.
 */
import {useCallback,useEffect,useRef,useState} from "react";
import {Activity,Bot,Check,ChevronRight,Clock3,Eye,History,KeyRound,
 LockKeyhole,LogIn,Pause,Play,RefreshCw,Settings2,ShieldCheck,X} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {fetchCandles,type Candle} from "@/data/market/market-intelligence";
import {chartLinkForSavedMarket} from "@/domain/veto-charts-v74-market-links";
import {compareChartPaperReview,type ChartPaperReviewReceipt} from "@/domain/veto-charts-v139-paper-review";
import {verifiedChartsForwardClosedTrades} from "@/domain/veto-charts-paper-milestone";
import {assessVetoPaperValuation} from "@/domain/veto-charts-paper-valuation";
import {vetoPaperSessionAction} from "@/domain/veto-charts-paper-auth-continuity";
import {isPaperRunsEnvelope,isPaperTransportRun,hasUniquePaperRunIds} from "@/domain/veto-charts-paper-transport";
import {withPaperReadDeadline} from "@/domain/veto-charts-paper-read-deadline";
import {confirmPaperVirtualControl,canRequestPaperVirtualControl} from "@/domain/veto-charts-paper-control-confirmation";
import {formatV180PaperControlError} from "@/domain/veto-charts-v180-paper-control-feedback";
import {VetoChartsV140PaperDecisionChain} from "./veto-charts-v140-paper-chain";
import "./veto-autotrade.css";
import "./veto-auto-paper-live.css";
import "./veto-auto-paper-v194-mobile-ledger.css";
import "./veto-charts-v175-paper-valuation.css";
import "./veto-charts-commerce-milestone.css";

// Isolated consumer auth: never reuse institutional Decision Command sessions.
const supabase=vetoChartsSupabase();
// No alternative magic-link or silent registration on a controlled launch.
// Use the single VETO account email-code flow until redirect allowlist passes.
const controlledAccountAccess=
  import.meta.env["VITE_VETO_CHARTS_EXISTING_USER_QA"]==="true"||
  import.meta.env["VITE_VETO_CHARTS_EXISTING_USER_ONLY"]==="true";

// RPC NUMERIC fields can be finite JSON numbers or SQL decimal strings.
// The full transport validator checks them before this component renders.
type PaperNumeric=number|string;
type Tick={slot:string;observed_at:string;market_price:PaperNumeric;equity_usd:PaperNumeric;
 decision:string;reason:string;recorded_at:string;source:string};
type Fill={id:string;slot?:string;action:"BUY"|"CLOSE";observed_at:string;recorded_at:string;
 modeled_price:PaperNumeric;market_price:PaperNumeric;notional_usd:PaperNumeric;fee_usd:PaperNumeric;
 pnl_usd:PaperNumeric|null;reason:string;source:string};
type BotRun={id:string;public_observer:boolean;symbol:string;strategy:string;
 risk_mode:string;status:string;initial:PaperNumeric;cash:PaperNumeric;qty:PaperNumeric;basis:PaperNumeric;
 realized:PaperNumeric;fees:PaperNumeric;equity:PaperNumeric;high_water:PaperNumeric;last_price:PaperNumeric|null;
 last_observed_at:string|null;last_decision?:string|null;last_reason?:string|null;created_at:string;
 fills:Fill[];ticks:Tick[];tick_count:number};
type Props={ru:boolean;onClose:()=>void;initialSymbol?:string;embedded?:boolean;initialRunId?:string|null;chartReview?:ChartPaperReviewReceipt|null;membershipPlan?:string};
const fmt=(v:unknown)=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v))?
 new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(Number(v)):"—";
const num=(v:unknown)=>Number.isFinite(Number(v))?Number(v):0;
// Zero is legitimate only when explicitly recorded. Missing/null/empty values
// must never be silently coerced into a reported zero by Number(null).
const hasPaperNumber=(v:unknown):boolean=>
 (typeof v==="number"&&Number.isFinite(v))||
 (typeof v==="string"&&v.trim().length>0&&Number.isFinite(Number(v)));
const clock=(v:string|null|undefined,ru:boolean)=>v?
 new Date(v).toLocaleString(ru?"ru-RU":"en-GB",{timeZone:"UTC",month:"short",day:"2-digit",hour:"2-digit",minute:"2-digit"}):"—";
// Only well-formed server-run records enter the chart and Paper ledger.
// Malformed nested rows must never render as an apparently verified feed.
const valid=(v:unknown):v is BotRun=>isPaperTransportRun(v);
const stOptions=["VETO_GUARDED","MOMENTUM","MEAN_REVERSION","BREAKOUT"] as const;
const riskOptions=["conservative","balanced","aggressive"] as const;
const strategies:Record<string,string>={
 VETO_GUARDED:"Guarded Fusion",MOMENTUM:"Velocity 5/20",
 MEAN_REVERSION:"Mean Return",BREAKOUT:"Range Break"
};
const hypothesisMeta:Record<string,{id:string;ru:string;en:string;ruleRu:string;ruleEn:string}>={
 VETO_GUARDED:{id:"VP-01",ru:"VETO Fusion",en:"VETO Fusion",
  ruleRu:"Тренд + пробой + проверка качества и волатильности",
  ruleEn:"Trend, breakout, data integrity and volatility veto"},
 MOMENTUM:{id:"VP-02",ru:"Momentum",en:"Momentum",
  ruleRu:"Направление 5/20 SMA на закрытых свечах",
  ruleEn:"5/20 SMA alignment on verified closed bars"},
 MEAN_REVERSION:{id:"VP-03",ru:"Mean Reversion",en:"Mean Reversion",
  ruleRu:"Отклонение от средней и возврат к равновесию",
  ruleEn:"Mean deviation and reversion hypothesis"},
 BREAKOUT:{id:"VP-04",ru:"Breakout",en:"Breakout",
  ruleRu:"Пробой предыдущего диапазона с риск-фильтром",
  ruleEn:"Previous-range breakout with safety checks"},
 BASELINE_DCA:{id:"VP-00",ru:"Baseline",en:"Baseline",
  ruleRu:"Контрольный серверный Paper-агент",ruleEn:"Server benchmark Paper observer"},
};
const risks:Record<string,string>={conservative:"12%",balanced:"25%",aggressive:"42%"};
const riskSummary:Record<string,{ru:string;en:string;stop:string;target:string}>={
 conservative:{ru:"Консервативный",en:"Conservative",stop:"0.6%",target:"1.1%"},
 balanced:{ru:"Сбалансированный",en:"Balanced",stop:"1.2%",target:"2.2%"},
 aggressive:{ru:"Агрессивный",en:"Aggressive",stop:"2.2%",target:"3.8%"},
};

function MarketPlot({run,bars,onSelect,selected,ru}:{run:BotRun;bars:Candle[];
 onSelect:(s:string)=>void;selected:string|null;ru:boolean}){
 const candles=bars.filter(c=>[c.open,c.high,c.low,c.close,c.openTime,c.closeTime]
   .every(Number.isFinite)&&c.low>0&&c.high>=c.low&&
   c.open>0&&c.close>0).slice(-56);
 const fallback=[...run.ticks].reverse().filter(t=>
   hasPaperNumber(t.market_price)&&Number(t.market_price)>0&&
   Number.isFinite(Date.parse(t.observed_at)));
 if(candles.length<3&&fallback.length<2)return <div className="v75-no-market">
  <Activity size={23}/><b>{ru?"Ожидаем серверные котировки":"Awaiting verified server quotes"}</b>
  <span>{ru?"Без реальных наблюдений график и сделки не подставляются.":
    "No generated quotes or fake fills."}</span></div>;
 const hasCandles=candles.length>=3;
 const points=hasCandles?candles.map(c=>({t:c.openTime,p:c.close,h:c.high,l:c.low,o:c.open})):
  fallback.map(t=>({t:Date.parse(t.observed_at),p:num(t.market_price),
   h:num(t.market_price),l:num(t.market_price),o:num(t.market_price)}));
 const lo=Math.min(...points.map(p=>p.l)),hi=Math.max(...points.map(p=>p.h));
 const pad=Math.max(hi-lo,hi*.0004)*.14;
 const min=lo-pad,max=hi+pad;
 const width=960,height=320,left=12,right=88,top=15,bottom=32;
 const xx=(i:number)=>left+i*(width-left-right)/Math.max(1,points.length-1);
 const yy=(v:number)=>top+(max-v)/(max-min)*(height-top-bottom);
 const markerIndex=(time:number)=>{
  let i=0,d=Infinity;points.forEach((p,k)=>{
   const delta=Math.abs(p.t-time);if(delta<d){i=k;d=delta;}
  });return i;
 };
 const visibleFills=run.fills.filter(f=>{
  const t=Date.parse(f.observed_at);
  return Number.isFinite(t)&&hasPaperNumber(f.market_price)&&Number(f.market_price)>0
   &&hasPaperNumber(f.modeled_price)&&Number(f.modeled_price)>0
   &&t>=points[0]!.t&&t<=points.at(-1)!.t+(hasCandles?300000:60000);
 });
 return <svg className="v75-market-svg" viewBox="0 0 960 320" role="img"
  aria-label={ru?"Рыночные свечи и зарегистрированные Paper-сделки":"Public candles and recorded Paper fills"}>
  {[0,.25,.5,.75,1].map((v,i)=><g key={i}>
    <line x1={left} x2={width-right+5} y1={top+v*(height-top-bottom)}
     y2={top+v*(height-top-bottom)} stroke="currentColor" strokeDasharray="4 6" opacity=".16"/>
    <text x={width-right+13} y={top+v*(height-top-bottom)+4} fill="currentColor"
     fontSize="11" opacity=".62" fontFamily="monospace">{(max-v*(max-min)).toFixed(hi>100?0:2)}</text>
  </g>)}
  {hasCandles?points.map((p,i)=>{
    const color=p.p>=p.o?"#60cdb0":"#d98190";
    return <g key={p.t}>
     <line x1={xx(i)} x2={xx(i)} y1={yy(p.h)} y2={yy(p.l)} stroke={color} strokeWidth="1.3"/>
     <rect x={xx(i)-3.5} y={Math.min(yy(p.o),yy(p.p))}
      width="7" height={Math.max(2,Math.abs(yy(p.o)-yy(p.p)))} fill={color} rx="1"/>
    </g>;
   }):<path d={points.map((p,i)=>(i===0?"M":"L")+xx(i)+" "+yy(p.p)).join(" ")}
    stroke="#dce1e5" strokeWidth="2" fill="none" strokeLinejoin="round"/>}
  {visibleFills.map(f=>{
   const isBuy=f.action==="BUY";const px=xx(markerIndex(Date.parse(f.observed_at)));
   const cy=isBuy?yy(num(f.market_price))+21:yy(num(f.market_price))-21;
   const y=Math.min(292,Math.max(25,cy));const color=isBuy?"#60cdb0":"#d98190";
   return <g key={f.id} role="button" tabIndex={0} cursor="pointer"
    onClick={()=>onSelect(f.id)} aria-label={f.action+" "+fmt(f.modeled_price)}
    onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();onSelect(f.id);}}}>
     {selected===f.id&&<circle cx={px} cy={y} r="17" fill={color} opacity=".22"/>}
     <circle cx={px} cy={y} r={selected===f.id?12:9} stroke={color}
      strokeWidth={selected===f.id?2.2:1.4} fill="#0b0b0b"/>
     <path d={isBuy?"M"+px+" "+(y-4)+"l-4 6h8z":"M"+px+" "+(y+4)+"l-4 -6h8z"} fill={color}/>
   </g>;
  })}
  <circle cx={xx(points.length-1)} cy={yy(points.at(-1)!.p)} r="5"
    className="v75-market-head" fill="#e6e7e8" stroke="#414141"/>
  {[0,.25,.5,.75,1].map((v,i)=>{
    const k=Math.floor(v*(points.length-1)),p=points[k]!;
    return <text key={i} x={xx(k)} y={height-9} textAnchor="middle"
     fontSize="11" fill="currentColor" opacity=".64">
      {new Date(p.t).toLocaleTimeString("en-GB",{timeZone:"UTC",hour:"2-digit",minute:"2-digit"})}
    </text>;
  })}
 </svg>;
}
function EquityPlot({run,ru}:{run:BotRun;ru:boolean}){
 const points=[...run.ticks].reverse()
   .filter(t=>hasPaperNumber(t.equity_usd))
   .map(t=>Number(t.equity_usd));
 if(!hasPaperNumber(run.initial)||points.length<1)return <div className="v75-no-market">
  <Activity size={21} aria-hidden="true"/>
  <b>{ru?"Ожидание подтверждённой оценки капитала":"Awaiting verified equity marks"}</b>
  <span>{ru?"Без зарегистрированной оценки серверный график не строится.":
    "No fabricated equity curve without server-recorded marks."}</span>
 </div>;
 const values=[Number(run.initial),...points];
 const lo=Math.min(...values),hi=Math.max(...values);
 const p=Math.max(.01,(hi-lo)*.18);
 const x=(i:number)=>12+455*i/Math.max(1,values.length-1);
 const y=(n:number)=>118-(n-lo+p)/(hi-lo+2*p)*104;
 return <svg className="v75-equity-svg" viewBox="0 0 480 134" role="img" aria-label="Forward Paper equity">
   {[25,70,115].map(z=><line key={z} x1="10" x2="470" y1={z} y2={z}
     stroke="currentColor" opacity=".13" strokeDasharray="3 6"/>)}
   <path d={values.map((v,i)=>(i===0?"M":"L")+x(i)+" "+y(v)).join(" ")}
     stroke={values.at(-1)!>=values[0]!?"#5bceb2":"#df8c96"} strokeWidth="2.4"
     fill="none" strokeLinecap="round" strokeLinejoin="round"/>
   <circle cx={x(values.length-1)} cy={y(values.at(-1)!)} r="4" fill="#e7edf0"/>
 </svg>;
}

/** VETO Auto Trade: forward-only autonomous Paper Bot. No hindsight or demonstration ledger. */
export function VetoAutoPaperLive({ru,onClose,initialSymbol="BTC",embedded=false,initialRunId=null,chartReview=null,membershipPlan}:Props){
 const [observer,setObserver]=useState<BotRun|null>(null);
 // The public observer RPC can fail independently of the owner's dashboard.
 const [observerUnavailable,setObserverUnavailable]=useState(false);
 const [publicRuns,setPublicRuns]=useState<BotRun[]>([]);
 // Public listings are an independent, optional RPC; stale results must
 // not remain visible if that particular source stops responding.
 const [publicRunsUnavailable,setPublicRunsUnavailable]=useState(false);
 const [runs,setRuns]=useState<BotRun[]>([]);
 const [owner,setOwner]=useState<string|null>(null);
 const [selected,setSelected]=useState("observer");
 const [symbol,setSymbol]=useState<"BTC"|"ETH"|"SOL">(initialSymbol==="ETH"?"ETH":initialSymbol==="SOL"?"SOL":"BTC");
 const [strategy,setStrategy]=useState<(typeof stOptions)[number]>("VETO_GUARDED");
 const [risk,setRisk]=useState<(typeof riskOptions)[number]>("balanced");
 const [capital,setCapital]=useState("1000");
 const [bars,setBars]=useState<Candle[]>([]);
 const [settings,setSettings]=useState(false);
 const [authDialog,setAuthDialog]=useState(false);
 const [mail,setMail]=useState("");
 const [mailSent,setMailSent]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 // A rejected bot control is distinct from a failed server read.
 // A recent saved mark must not be labeled LIVE when reads are failing.
 const [readUnavailable,setReadUnavailable]=useState(false);
 const [picked,setPicked]=useState<string|null>(null);
 const [loading,setLoading]=useState(true);
 const [valuationNow,setValuationNow]=useState(()=>Date.now());
 const [authRevision,setAuthRevision]=useState(0);
 const paperPanelRef=useRef<HTMLElement|null>(null);
 // Track the next active dialog across React effect cleanups. Entering
 // Settings/Auth must not restore focus to the external chart.
 const dialogMode=authDialog?"auth":settings?"settings":embedded?"inline":"paper";
 const currentDialogModeRef=useRef(dialogMode);
 currentDialogModeRef.current=dialogMode;
 const settingsDialogRef=useRef<HTMLElement|null>(null);
 const authDialogRef=useRef<HTMLElement|null>(null);
 const generation=useRef(0);
 // Silent heartbeat polls may not supersede an unfinished verified read.
 // An explicit refresh or owner change always starts a new generation.
 const activeRefreshRef=useRef<number|null>(null);
 // A rapid double tap can occur before React renders the busy state.
 // This synchronous lock prohibits duplicate virtual START/Pause/Resume RPCs.
 const controlInFlightRef=useRef(false);
 // An uncertain virtual mutation requires explicit owner-ledger review.
 // Silent 20s polling must not re-enable START automatically.
 const controlNeedsReviewRef=useRef(false);
 // A manual ledger read started before/during a mutation cannot release
 // the post-mutation safety latch, even if its response arrives later.
 const controlReviewEpochRef=useRef(0);
 const formerOwner=useRef<string|null>(null);
 // The account URL is an entry hint, not a permanent selection lock.
 // Remember the last owner+URL hint applied so polling cannot override a
 // user's later manual bot selection every twenty seconds.
 const initialRunHintRef=useRef<string|null>(null);
 const refresh=useCallback(async(silent=false,manualReview=false)=>{
  if(silent&&activeRefreshRef.current!==null)return;
  const reviewEligibleAtStart=manualReview&&!controlInFlightRef.current;
  const reviewEpochAtStart=controlReviewEpochRef.current;
  const request=++generation.current;
  activeRefreshRef.current=request;
  if(!silent)setLoading(true);
  // Only a fully checked, owner-scoped dashboard can corroborate the
  // outcome of a mutating control RPC. Public data cannot verify it.
  let verifiedPrivate:BotRun[]|null=null;
  try{
   if(!supabase)throw Error("PAPER_SERVER_NOT_CONFIGURED");
   // Auth getUser cannot receive PostgREST's abort signal, but the
   // promise still needs a bounded wait so a dead auth connection
   // cannot hold the Paper refresh/spinner indefinitely.
   const {data:{user},error:authError}=await withPaperReadDeadline(
    ()=>supabase.auth.getUser(),12000
   );
   if(request!==generation.current)return;
   const userId=authError?null:user?.id??null;
   const ownerChanged=userId!==formerOwner.current;
   if(ownerChanged){
    // The new session is NOT yet a verified private Paper account:
    // synchronously revoke controls before React commits the owner switch.
    // Neither an old A snapshot nor an unverified B dashboard may enable
    // a virtual START while the owner-only RPC is pending.
    formerOwner.current=userId;
    controlReviewEpochRef.current++;
    controlNeedsReviewRef.current=true;
    setReadUnavailable(true);
    setRuns([]);setSelected("observer");setPicked(null);
   }
   setOwner(userId);
   // Public observer and Arena are optional. Start both now and abort
   // stalled reads independently. Neither source may block a private Paper
   // dashboard indefinitely or claim its last snapshot is current.
   const observerPending=withPaperReadDeadline(
    signal=>supabase.rpc("veto_chart_paper_observer").abortSignal(signal),6500
   ).catch(()=>({data:null,error:"PAPER_OBSERVER_UNVERIFIED"}));
   const publicPending=withPaperReadDeadline(
    signal=>supabase.rpc("veto_chart_paper_public_runs").abortSignal(signal),6500
   ).catch(()=>({data:null,error:"PAPER_ARENA_UNVERIFIED"}));
   const obs=await observerPending;
   if(request!==generation.current)return;
   // The no-run sentinel has an explicit contract; unknown malformed
   // objects or non-public runs are not trusted public observations.
   const sentinel=obs.data as {status?:unknown;mode?:unknown}|null;
   const noObserver=sentinel?.status==="UNAVAILABLE"&&sentinel?.mode==="FORWARD_PAPER";
   const observerRun=valid(obs.data)&&obs.data.public_observer===true?obs.data:null;
   if(obs.error||(!noObserver&&!observerRun)){
     // Fail the public observer closed, without discarding owner-verified
     // private runs or preventing a separate dashboard RPC from loading.
     setObserver(null);
     setObserverUnavailable(true);
   }else{
     setObserver(observerRun);
     setObserverUnavailable(false);
   }
   const publicResult=await publicPending;
   if(request!==generation.current)return;
   const publicValues=(publicResult.data as {runs?:unknown}|null)?.runs;
   if(publicResult.error||!isPaperRunsEnvelope(publicResult.data,"public")||
      !Array.isArray(publicValues)||!hasUniquePaperRunIds(publicValues)||
      !publicValues.every((v:unknown)=>valid(v)&&v.public_observer===true)){
     // A damaged envelope/row cannot masquerade as an empty public feed.
     setPublicRuns([]);
     setPublicRunsUnavailable(true);
     setSelected(previous=>previous.startsWith("public:")?"observer":previous);
   }else{
     setPublicRuns(publicValues as BotRun[]);
     setPublicRunsUnavailable(false);
   }
   if(userId){
    // Unlike optional feeds, an unverified private dashboard must fail
    // closed: never treat a timeout as a verified empty personal ledger.
    const result=await withPaperReadDeadline(
     signal=>supabase.rpc("veto_chart_paper_dashboard").abortSignal(signal),12000
    );
    if(request!==generation.current)return;
    if(result.error)throw result.error;
    // Personal ledger RPC may outlive an A->B session switch.
    // Re-check authenticated identity before displaying any private bot.
    const verifiedUser=await withPaperReadDeadline(
     ()=>supabase.auth.getUser(),12000
    );
    if(request!==generation.current)return;
    if(verifiedUser.error||verifiedUser.data.user?.id!==userId){
      // A->B session switches may outlive an RPC. Never leave the old
      // private owner record visible while waiting for the auth callback.
      formerOwner.current=null;
      setOwner(null);setRuns([]);setSelected("observer");setPicked(null);
      throw Error("PAPER_OWNER_CHANGED");
    }
    const values=(result.data as {runs?:unknown}|null)?.runs;
    if(!isPaperRunsEnvelope(result.data,"private")||
       !Array.isArray(values)||!hasUniquePaperRunIds(values)||
       !values.every((v:unknown)=>valid(v)&&v.public_observer===false))
      throw Error("PAPER_UNVERIFIED_DASHBOARD");
    // Empty is valid ONLY when the server returned a verified [] envelope.
    const personal=values as BotRun[];
    // The hint is not an authorization claim. Accept only a run returned by
    // this owner's verified dashboard; reapply only when the URL hint changes.
    const incomingHintKey=userId+"::"+(initialRunId??"");
    const hintChanged=initialRunHintRef.current!==incomingHintKey;
    initialRunHintRef.current=incomingHintKey;
    verifiedPrivate=personal;
    setRuns(personal);
    setSelected(previous=>{
      if(ownerChanged){
        const preferred=personal.find(item=>item.id===initialRunId);
        return preferred?.id??personal[0]?.id??"observer";
      }
      if(hintChanged&&initialRunId&&personal.some(item=>item.id===initialRunId))
        return initialRunId;
      if(previous.startsWith("public:"))return previous;
      if(personal.some(item=>item.id===previous))return previous;
      return embedded&&personal.length?personal[0]!.id:"observer";
    });
   }else setRuns([]);
   // A background poll may update the recorded history but never unlock
   // virtual controls after an ambiguous command. Only a user-triggered,
   // successfully validated owner refresh releases this safety latch.
   // A manual read may overlap an in-flight command. Never acknowledge
   // an unknown mutation with a snapshot fetched while that RPC is active.
   // Public-only/guest refreshes cannot verify a private Paper ledger.
   if(verifiedPrivate!==null&&!controlInFlightRef.current&&
      ((ownerChanged&&userId!==null)||
       (reviewEligibleAtStart&&
        reviewEpochAtStart===controlReviewEpochRef.current)))
     controlNeedsReviewRef.current=false;
   setReadUnavailable(controlNeedsReviewRef.current);
   if(!controlNeedsReviewRef.current)setError("");
   // A successful public refresh or a signed-out session is never proof
   // that an authenticated owner's START / PAUSE / RESUME was recorded.
   return verifiedPrivate;
  }catch(e){
    if(request===generation.current){
      // Fail closed synchronously: React may not commit readUnavailable
      // before the next rapid tap on a still-rendered control button.
      // Only a fresh, owner-verified manual review can release this latch.
      controlNeedsReviewRef.current=true;
      setReadUnavailable(true);
      // Public UI must not expose raw PostgREST, owner IDs or SQL errors.
      const ownerChanged=e instanceof Error&&e.message==="PAPER_OWNER_CHANGED";
      setError(ownerChanged?
        (ru?"Сессия изменилась. Личный Paper-журнал скрыт; войдите снова.":
            "Session changed. Private Paper records are hidden; sign in again."):
        (ru?"Не удалось подтвердить данные Paper-сервера. Обновите журнал; новых исполнений не подтверждено.":
            "Could not verify Paper server data. Refresh the ledger; no new executions are confirmed."));
    }
  }
  finally{
   if(activeRefreshRef.current===request)activeRefreshRef.current=null;
   if(request===generation.current)setLoading(false);
  }
  // A rejected/timeout refresh must not infer a verified private ledger.
  return null;
 },[embedded,initialRunId,ru]);
 useEffect(()=>{
  if(!supabase){void refresh();return;}
  let active=true;
  const timer=window.setInterval(()=>{if(active&&document.visibilityState==="visible")void refresh(true);},20000);
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
   if(!active)return;
   const nextOwnerId=session?.user?.id??null;
   // TOKEN_REFRESHED / INITIAL_SESSION / USER_UPDATED for the same
   // verified owner are not a sign-out: keep the selected bot and ledger.
   // A different owner or SIGNED_OUT must revoke before any later RPC.
   if(vetoPaperSessionAction(formerOwner.current,event,nextOwnerId)==="KEEP")return;
   generation.current++;
   activeRefreshRef.current=null;
   formerOwner.current=null;
   controlReviewEpochRef.current++;
   // A new identity can unlock only after the *new* private dashboard
   // passes the owner recheck; a signout is never verification.
   controlNeedsReviewRef.current=true;
   setRuns([]);
   setOwner(null);
   setReadUnavailable(true);
   setSelected("observer");
   setPicked(null);
   setAuthRevision(x=>x+1);
  });
  return()=>{active=false;generation.current++;activeRefreshRef.current=null;window.clearInterval(timer);subscription.unsubscribe();};
 },[refresh]);
 useEffect(()=>{void refresh();},[refresh,authRevision]);
 // Quote freshness must expire on screen, even when provider requests hang.
 useEffect(()=>{
  const timer=window.setInterval(()=>setValuationNow(Date.now()),10_000);
  return()=>window.clearInterval(timer);
 },[]);
 const totalVerifiedClosedTrades=owner?verifiedChartsForwardClosedTrades(owner,runs):0;
 const membershipMilestone=Boolean(membershipPlan==="FREE" && owner && totalVerifiedClosedTrades>=3);
 const run=selected==="observer"?observer:
  selected.startsWith("public:")?publicRuns.find(r=>"public:"+r.id===selected)??observer:
  runs.find(r=>r.id===selected)??observer;
 const paperReviewStatus=chartReview?compareChartPaperReview(chartReview,run??null):null;
 const matchingPublic=chartReview?publicRuns.find(item=>
   item.public_observer===true&&item.symbol===chartReview.symbol):null;
 const matchingPersonal=chartReview&&owner?runs.find(item=>
   item.public_observer===false&&item.symbol===chartReview.symbol):null;
 const chartPaperSameMarket=Boolean(chartReview&&run?.symbol===chartReview.symbol);
 const asset=run?.symbol??symbol;
 useEffect(()=>{
  const abort=new AbortController();
  setBars([]);
  const load=()=>void fetchCandles(asset,"5m",96,abort.signal)
   .then(data=>{if(!abort.signal.aborted)setBars(data.filter(c=>c.closeTime<Date.now()-1000));})
   .catch(()=>{if(!abort.signal.aborted)setBars([]);});
  load();
  const timer=window.setInterval(load,60000);
  return()=>{abort.abort();window.clearInterval(timer);};
 },[asset]);
 useEffect(()=>{
  // Inline workspace remains scrollable; only a nested modal locks body scroll.
  if(embedded&&!settings&&!authDialog)return;
  const old=document.body.style.overflow;document.body.style.overflow="hidden";
  const exit=(e:KeyboardEvent)=>{
   if(e.key!=="Escape"||e.defaultPrevented)return;
   // Capture before the terminal's own Escape listener so one press
   // dismisses exactly the top Paper layer.
   e.preventDefault();
   e.stopPropagation();
   if(authDialog)setAuthDialog(false);
   else if(settings)setSettings(false);
   else if(!embedded)onClose();
  };
  window.addEventListener("keydown",exit,true);
  return()=>{document.body.style.overflow=old;window.removeEventListener("keydown",exit,true);};
 },[authDialog,settings,onClose,embedded]);
 // P0: contain keyboard focus in the active Paper dialog; restore the trigger
 // on dismiss. This is browser-level focus behavior, not a trading control.
 useEffect(()=>{
  const dialog=authDialog?authDialogRef.current:
   settings?settingsDialogRef.current:embedded?null:paperPanelRef.current;
  if(!dialog)return;
  const previouslyFocused=document.activeElement instanceof HTMLElement?
   document.activeElement:null;
  const focusable=()=>Array.from(dialog.querySelectorAll<HTMLElement>(
   'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
  )).filter(node=>node.getClientRects().length>0);
  // After closing nested Settings, retain focus on the restored opener.
  // On first open, move focus into the newly active dialog.
  if(!dialog.contains(document.activeElement))
   (focusable()[0]??dialog).focus({preventScroll:true});
  const trap=(event:KeyboardEvent)=>{
   if(event.key!=="Tab")return;
   const elements=focusable();
   if(!elements.length){event.preventDefault();dialog.focus();return;}
   const first=elements[0]!,last=elements[elements.length-1]!;
   const active=document.activeElement;
   if(event.shiftKey&&(active===first||!dialog.contains(active))){
    event.preventDefault();last.focus();
   }else if(!event.shiftKey&&(active===last||!dialog.contains(active))){
    event.preventDefault();first.focus();
   }
  };
  document.addEventListener("keydown",trap);
  return()=>{
   document.removeEventListener("keydown",trap);
   // Skip external restoration while the user is opening a nested dialog.
   // Returning from Settings to Paper restores its real trigger instead.
   const nextMode=currentDialogModeRef.current;
   if(nextMode!=="auth"&&nextMode!=="settings"&&previouslyFocused?.isConnected)
    previouslyFocused.focus({preventScroll:true});
  };
 },[authDialog,settings,embedded]);
 const isMyBot=Boolean(owner&&run&&run.public_observer===false&&runs.some(r=>r.id===run.id));
 const pnl=run?num(run.equity)-num(run.initial):0;
 const closed=run?.fills.filter(f=>f.action==="CLOSE"&&hasPaperNumber(f.pnl_usd))??[];
 const wins=closed.filter(f=>num(f.pnl_usd)>0).length;
 const rate=closed.length?100*wins/closed.length:null;
 const dd=run&&num(run.high_water)>0?
  Math.max(0,100*(num(run.high_water)-num(run.equity))/num(run.high_water)):0;
 const valuation=assessVetoPaperValuation(run,valuationNow);
 const alive=valuation.isCurrent&&!readUnavailable;
 const displayValuationState=readUnavailable&&valuation.isCurrent?
  "UNVERIFIED_SNAPSHOT":valuation.state;
 // Only compare exact persisted slots that are present in both bounded RPC
 // lists. Older/missing ticks are not proof of a mismatch.
 const recentPaperLedgerMismatch=Boolean(run?.fills.some(f=>{
  if(typeof f.slot!=="string")return false;
  const tick=run.ticks.find(t=>t.slot===f.slot);
  return tick!==undefined&&tick.decision!==f.action;
 }));
 const fill=run?.fills.find(f=>f.id===picked)??run?.fills[0]??null;
 const amount=Number(capital);
 const validAmount=Number.isFinite(amount)&&amount>=1&&amount<=1000000000000;
 const hypothesis=run?hypothesisMeta[run.strategy]??null:null;
 const rationale=run?.last_reason??"";
 // Free-text reason strings are not signed, versioned evidence receipts.
 // Do not promote quality/confidence numbers parsed from a note to verified scores.
 // Preserve the raw reason in the server decision log until a validated receipt exists.
 const evidenceRegime=/regime=([A-Z_]+)/.exec(rationale)?.[1]??"UNAVAILABLE";
 const riskProfile=run?riskSummary[run.risk_mode]??null:null;
 async function control(action:"START"|"PAUSE"|"RESUME",id?:string){
  if(!supabase||busy||controlInFlightRef.current)return;
  if(!owner){setSettings(false);setAuthDialog(true);return;}
  if(formerOwner.current!==owner){
   // React may still render the previous owner's button immediately
   // after an auth event; never issue a mutation under that stale UI.
   setReadUnavailable(true);
   setError(ru
     ?"Сессия изменилась. Личный Paper-журнал нужно проверить снова."
     :"Session changed. Verify the private Paper ledger again.");
   return;
  }
  // Do not rely on React committing a state update before the next click:
  // after an ambiguous START/PAUSE/RESUME, the ref is latched synchronously.
  if(readUnavailable||controlNeedsReviewRef.current){
   setError(ru?
    "Нет подтверждённой связи с Paper-сервером. Сначала обновите журнал; команда не отправлена.":
    "Paper server state is unverified. Refresh the ledger first; no command was sent.");
   return;
  }
  // A stale/unknown/risk-halted status must not be translated to RESUME.
  // Verify the run is currently in this owner's server-validated list.
  if(!canRequestPaperVirtualControl(action,id,runs)){
   setError(ru
    ?"Недопустимое состояние Paper Bot. Обновите подтверждённый личный журнал."
    :"Invalid Paper Bot state. Refresh the verified private ledger.");
   return;
  }
  if(action==="START"&&!validAmount){setError("INVALID_VIRTUAL_CAPITAL");return;}
  // This async response belongs only to the original authenticated owner.
  // It must never reselect that owner's bot after an A->B account switch.
  const commandOwner=owner;
  controlInFlightRef.current=true;
  setBusy(true);setError("");
  let mutationSent=false;
  try{
   // Verify the signed-in owner *before* sending START. A stale React
   // account must not start a virtual agent using the next user's session.
   const before=await withPaperReadDeadline(
    ()=>supabase.auth.getUser(),12000
   );
   if(formerOwner.current!==commandOwner)return;
   if(before.error||before.data.user?.id!==commandOwner){
    formerOwner.current=null;setOwner(null);setRuns([]);
    setSelected("observer");setPicked(null);setReadUnavailable(true);
    setError(ru
      ?"Аккаунт изменился или не подтверждён. Команда Paper Bot не отправлена."
      :"Account changed or could not be verified. No Paper Bot command was sent.");
    return;
   }
   // Only after owner verification can a mutation become uncertain.
   // Mark it synchronously before transport, because the server may commit
   // before the RPC response or owner-only reconciliation arrives.
   controlReviewEpochRef.current++;
   controlNeedsReviewRef.current=true;
   setReadUnavailable(true);
   mutationSent=true;
   const {data,error:failure}=await withPaperReadDeadline(
    signal=>supabase.rpc("veto_chart_paper_control",{
     p_action:action,p_run_id:id??null,p_symbol:symbol,p_strategy:strategy,
     p_risk:risk,p_initial_usd:validAmount?amount:1000,
    }).abortSignal(signal),15000
   );
   if(formerOwner.current!==commandOwner)return;
   // Recheck after the RPC, since an auth event may not have propagated yet.
   const verifiedControlUser=await withPaperReadDeadline(
    ()=>supabase.auth.getUser(),12000
   );
   if(formerOwner.current!==commandOwner)return;
   if(verifiedControlUser.error||
      verifiedControlUser.data.user?.id!==commandOwner){
     // The token may already belong to another Charts account before
     // the Supabase auth callback fires. Hide private state immediately.
     formerOwner.current=null;setOwner(null);setRuns([]);
     setSelected("observer");setPicked(null);
     setError(ru
       ?"Сессия изменилась. Личный Paper-журнал скрыт; войдите снова."
       :"Session changed. Private Paper records are hidden; sign in again.");
     return;
   }
   if(failure)throw failure;
   // A successful HTTP/RPC response alone is not enough. The fresh
   // dashboard must contain the exact virtual bot and expected status.
   const verifiedRuns=await refresh();
   if(formerOwner.current!==commandOwner)return;
   const confirmedRunId=confirmPaperVirtualControl(action,data,verifiedRuns,id);
   if(!confirmedRunId){
     // No blind retry: the server may already have committed the command.
     // The ref stays latched until an explicit verified ledger refresh.
     setError(ru
       ?"Команда могла выполниться, но её результат не подтверждён личным Paper-журналом. Проверьте журнал перед новым действием."
       :"The command may have executed, but your private Paper ledger did not confirm it. Review the ledger before acting again.");
     setReadUnavailable(true);
     return;
   }
   controlNeedsReviewRef.current=false;
   setReadUnavailable(false);
   setError("");
   if(action==="START")setSelected(confirmedRunId);
   setSettings(false);
  }catch(e){
   // An RPC timeout or network error is NOT evidence the virtual command
   // failed to reach the server. Block further controls until owner-only
   // Paper refresh verifies the actual run and execution journal. Never
   // issue a second START automatically; old-owner errors stay hidden.
   if(formerOwner.current!==commandOwner)return;
   if(!mutationSent){
    // A failed preflight auth read is not an ambiguous server mutation.
    // Lock synchronously until the current owner refreshes the ledger.
    controlNeedsReviewRef.current=true;
    setReadUnavailable(true);
    setError(ru
      ?"Не удалось подтвердить текущий аккаунт. Команда не отправлена; обновите личный журнал."
      :"Could not verify the current account. No command was sent; refresh your private ledger.");
    return;
   }
   controlNeedsReviewRef.current=true;
   setReadUnavailable(true);
   setError(e instanceof Error&&e.message==="PAPER_READ_TIMED_OUT"
    ?(ru
      ?"Результат команды Paper Bot неизвестен: сервер мог принять её до обрыва связи. Не повторяйте запуск; обновите журнал перед новым действием."
      :"Paper Bot command outcome is unknown: the server may have accepted it before the connection timed out. Do not repeat START; refresh the ledger first.")
    :formatV180PaperControlError(e instanceof Error?e.message:e,ru?"ru":"en"));
  }finally{
   controlInFlightRef.current=false;
   setBusy(false);
  }
 }
 async function sendMagicLink(){
  if(!supabase||busy)return;
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail.trim())){setError("INVALID_EMAIL");return;}
  setBusy(true);setError("");
  try{
   const {error:failure}=await supabase.auth.signInWithOtp({
    email:mail.trim(),options:{
      // Do not bypass the controlled public/login-only access gate through
      // the Paper Bot's separate email entry surface.
      shouldCreateUser:!controlledAccountAccess,
      emailRedirectTo:window.location.origin+"/veto-charts",
    },
   });
   if(failure)throw failure;
   setMailSent(true);
  }catch(e){setError(e instanceof Error?e.message:"AUTH_LINK_FAILED");}
  finally{setBusy(false);}
 }
 const headline=ru?"Серверная Paper-торговля":"Autonomous server Paper trading";
 return <div className={embedded?"v74-at-overlay v75-embedded":"v74-at-overlay"} data-v75-forward-paper>
  {!embedded&&<button className="v74-at-backdrop" type="button" onClick={onClose} tabIndex={-1}
   aria-label={ru?"Закрыть":"Close"}/>}
  <section className="v74-at-panel" ref={paperPanelRef} tabIndex={-1} role={embedded?undefined:"dialog"} aria-modal={embedded?undefined:true} aria-labelledby="v75-title">
   <header className="v74-at-header"><div className="v74-at-breadcrumb">
     <span>VETO</span><span>/</span><span>CHARTS</span><span>/</span><strong>PAPER BOT</strong>
    </div><div className="v74-at-header-right"><span className="v74-at-private">{ru?"ВИРТУАЛЬНО · PAPER ONLY":"VIRTUAL · PAPER ONLY"}</span>
     {!embedded&&<a className="v75-go-account" href={owner?"/account/?view=bots":controlledAccountAccess?"/login/":"/register/"}>
       <Bot size={14}/>{ru?(owner?"Мои боты":"Войти"):(owner?"My bots":"Sign in")}
     </a>}
     {!embedded&&<button type="button" className="v74-at-dismiss" onClick={onClose}><X size={17}/>{ru?"Закрыть":"Close"}</button>}
    </div>
   </header>
   <div className="v74-at-scroll">
    <div className="v75-title-bar">
     <div><span>{ru?"VETO CHARTS · ВИРТУАЛЬНО":"VETO CHARTS · VIRTUAL"}</span>
      <h1 id="v75-title">PAPER BOT <small>{ru?" · без реальных ордеров":" · no live orders"}</small></h1>
      <p>{headline}. {ru?"Бот наблюдает рынок, принимает решения и записывает виртуальные исполнения на сервере.":"The bot observes prices and records modeled fills on the server."}</p>
     </div>
     <div className="v75-type-tabs"><span className="active"><Bot size={15}/> PAPER BOT</span>
      <span className="locked"><LockKeyhole size={14}/>{ru?"РЕАЛЬНЫЕ ОРДЕРА":"LIVE ORDERS"} <small>{ru?"ЗАКРЫТО":"DISABLED"}</small></span></div>
    </div>
    {membershipMilestone&&<section className="vc-commerce-paper-milestone" aria-label={ru?"Ваш прогресс Paper Trading":"Your Paper Trading progress"} data-charts-paper-milestone="verified">
      <div><small>VETO / VERIFIED PAPER EXPERIENCE</small>
        <h3>{ru?"Первый рубеж исследования пройден":"Your first research milestone is complete"}</h3>
        <p>{ru
         ?"В вашем личном серверном Paper-журнале зафиксировано как минимум три закрытых виртуальных исполнения. Это не реальные сделки и не показатель будущей прибыли. Pro пока не продаётся, но можно изучить будущие возможности."
         :"Your personal server Paper ledger contains at least three closed virtual executions. These are not live trades or a prediction of future performance. Pro enrollment is not open, but you can explore the proposed capabilities."}</p>
      </div>
      <a href="/pricing">{ru?"Посмотреть уровни VETO":"Explore VETO memberships"}<ChevronRight size={17}/></a>
     </section>}
    {chartReview&&<section className="v139-paper-review" data-v139-paper-review
      data-v139-comparison={paperReviewStatus}
      aria-label={ru?"Сравнение графика и серверного Paper-журнала":"Chart and Paper ledger comparison"}>
      <header><strong>DECISION → PAPER → OUTCOME</strong>
        <span>{ru?"Только сверка · без исполнения":"Review only · no execution"}</span></header>
      <div className="v139-paper-review-columns">
        <div><small>{ru?"ГРАФИК · ПОДТВЕРЖДЁННЫЙ СРЕЗ":"CHART · VERIFIED SLICE"}</small>
          <strong>{chartReview.symbol} / {chartReview.interval.toUpperCase()}</strong>
          <span>{ru?"Закрытая свеча":"Closed candle"}: {clock(new Date(chartReview.closedAt).toISOString(),ru)} UTC</span>
          <span>{ru?"Условие":"Condition"}: {chartReview.direction??"WAIT"}
            {chartReview.trigger!==null?" · "+fmt(chartReview.trigger):""}</span>
        </div>
        <div><small>{ru?"PAPER · СЕРВЕРНЫЙ ЖУРНАЛ":"PAPER · SERVER LEDGER"}</small>
          <strong>{chartPaperSameMarket&&run?run.symbol+" · "+run.strategy:
            (ru?"Совпадение не подтверждено":"No verified match")}</strong>
          <span>{ru?"Последнее наблюдение":"Last observation"}: {chartPaperSameMarket?clock(run?.last_observed_at,ru)+" UTC":"—"}</span>
          <span>{ru?"Решение":"Decision"}: {chartPaperSameMarket?(run?.last_decision??"—"):"—"}
            {" · "}{ru?"Закрытых исполнений":"Closed fills"}: {chartPaperSameMarket?
              (run?.fills.filter(f=>f.action==="CLOSE").length??0):"—"}</span>
        </div>
      </div>
      <p className="v139-review-verdict" role="status">{paperReviewStatus==="DIFFERENT_MARKET"?
          (ru?"Выбран другой рынок. Его прибыль нельзя приписывать сценарию графика.":
            "A different market is selected. Its P&L cannot be attributed to the chart scenario."):
        paperReviewStatus==="PAPER_OBSERVATION_OLDER"?
          (ru?"Последняя серверная запись старше среза графика. Это не результат данного сценария.":
            "The last server observation predates this chart slice; it is not the scenario outcome."):
        paperReviewStatus==="SAME_MARKET_UNLINKED"?
          (ru?"Рынок совпадает, но Decision ID не связан с Paper Run ID. Показаны независимые наблюдения.":
            "Same market, but there is no Decision ID ↔ Paper Run ID join. These are independent observations."):
        (ru?"Нет подтверждённого серверного наблюдения для сверки. Результат неизвестен.":
          "No verified server observation to compare. The outcome is unknown.")}</p>
      {paperReviewStatus==="DIFFERENT_MARKET"&&
        (matchingPersonal||matchingPublic)&&<button type="button" className="v139-review-switch"
        onClick={()=>{
          if(matchingPersonal)setSelected(matchingPersonal.id);
          else if(matchingPublic)setSelected("public:"+matchingPublic.id);
          setPicked(null);
        }}>{ru?"Показать Paper-журнал этого рынка":"Show same-market Paper ledger"}<ChevronRight size={14}/></button>}
      <small>{ru?
        "Сценарий на графике не запускает Paper Bot, не изменяет стратегию и не создаёт сделку. Для доказанной цепочки Decision → Paper → Outcome потребуется отдельная серверная запись связи.":
        "The chart scenario never starts a Paper Bot, changes a strategy, or creates a fill. A proven Decision → Paper → Outcome chain requires a persisted server-side link."}</small>
    </section>}
    <div className="v75-select-run">
     <button type="button" aria-pressed={selected==="observer"} onClick={()=>setSelected("observer")}>
      <Eye size={16}/>{ru?"VETO Fusion · исследование":"VETO Fusion · research"}
     </button>
     {publicRuns.filter(r=>r.id!==observer?.id).map(r=><button type="button"
      className="v75-public-arena-agent" key={r.id}
      aria-pressed={selected==="public:"+r.id}
      onClick={()=>{setSelected("public:"+r.id);setPicked(null);}}>
      <Activity size={15}/>{strategies[r.strategy]??r.strategy}
      <small>{r.status}</small>
     </button>)}
     {runs.map(r=><button type="button" key={r.id} aria-pressed={selected===r.id}
      onClick={()=>setSelected(r.id)}><Bot size={15}/>{r.symbol} / {r.strategy} <small>{r.status}</small></button>)}
     <button type="button" className="new" onClick={()=>setSettings(true)}><Settings2 size={15}/>
       {ru?"Мой новый бот":"New Paper Bot"} <ChevronRight size={14}/></button>
    </div>
    {observerUnavailable&&!readUnavailable&&<p className="veto-paper-public-unavailable"
      role="status" data-paper-observer="unverified">
      <ShieldCheck size={15} aria-hidden="true"/>
      <span>{ru?
       "Публичный Paper-наблюдатель не подтвердил данные. Личные серверные журналы загружаются отдельно.":
       "Public Paper observer data is unverified. Personal server ledgers are loaded separately."}</span>
    </p>}
    {publicRunsUnavailable&&!readUnavailable&&<p className="veto-paper-public-unavailable"
      role="status" data-paper-public-list="unverified">
      <ShieldCheck size={15} aria-hidden="true"/>
      <span>{ru?
       "Публичные Paper-агенты временно не подтверждены сервером; прежний список скрыт. Личный журнал загружается отдельно после входа.":
       "Public Paper agents are temporarily unverified; the previous list is hidden. Personal Paper records are requested separately after sign-in."}</span>
    </p>}
    {error&&<p className="v75-paper-alert" role="alert">{error}</p>}
    {!run&&!loading&&<section className="veto-final-paper-empty" role="status"
      data-paper-empty-state={error?"unavailable":"no-verified-run"}
      aria-label={ru?"Состояние Paper Bot":"Paper Bot state"}>
      <div className="veto-final-paper-empty__mark"><ShieldCheck size={21} aria-hidden="true"/>
       <span>PAPER / FORWARD ONLY</span></div>
      <h2>{error?
       (ru?"Проверка серверного Paper недоступна":"Server Paper verification unavailable"):
       (ru?"Нет подтверждённого Paper-запуска":"No verified Paper run yet")}</h2>
      <p>{error?
       (ru?"Не показываем предполагаемые сделки, капитал или результат. Проверьте соединение и обновите журнал. Последнее состояние не считается новым исполнением.":
         "No hypothetical fills, capital, or returns are displayed. Check connectivity and refresh the ledger. No new execution is implied."):
       (ru?"Виртуальный капитал, стратегия, риск-мандат и журнал появятся только после получения проверенных серверных данных.":
         "Virtual equity, strategy, risk mandate and decisions appear only after verified server records arrive.")}</p>
      <span className="veto-final-paper-empty__note">
       {ru?"Никаких реальных ордеров и вымышленных результатов":
            "No live orders or invented performance"}
      </span>
    </section>}
    <div className="v75-live-command">
     <div className="v75-live-balance" data-paper-valuation={displayValuationState}>
      <div className="v75-live-chip"><i data-live={alive}/><span>
       {run?.public_observer?"VETO PUBLIC PAPER AGENT":
        run?"VETO PERSONAL PAPER AGENT":"PAPER / NO VERIFIED RUN"}</span>
       <b>{loading&&!run?"CONNECTING":readUnavailable?"UNVERIFIED":run?.status??"OFFLINE"}</b>
      </div>
      <small>{!run?(ru?"Нет подтверждённой оценки сервера":"No verified server valuation"):
       alive?(ru?"Виртуальный капитал · свежая оценка":"Virtual equity · fresh mark"):
        (ru?"Виртуальный капитал · исторический снимок":"Virtual equity · historical snapshot")}</small>
      <div><strong>{run&&valuation.hasRecordedMark?fmt(run.equity):"—"}</strong>
       <span data-pnl={pnl>=0?"up":"down"}>
        {run&&valuation.hasRecordedMark?(pnl>=0?"+":"")+fmt(pnl):"—"}
       </span></div>
      <footer><span>{run?run.symbol+" / USD":"—"}</span>
       <span>{run?"START "+fmt(run.initial):"—"}</span>
       <span>{alive?"SERVER HEARTBEAT":readUnavailable?"SERVER NOT VERIFIED":run?.status==="RUNNING"?"WAITING FOR SERVER":run?.status??"OFFLINE"}</span></footer>
     </div>
     <div className="v75-live-actions">
      {embedded&&<a className="v75-chart-return" href={chartLinkForSavedMarket(asset)??"/veto-charts"}>
        {ru?"Рынок на графике":"Open chart"} <ChevronRight size={14}/>
      </a>}
      {isMyBot&&run?<button type="button" className="v75-main-action"
       onClick={()=>{
        const action=run.status==="RUNNING"?"PAUSE":run.status==="PAUSED"?"RESUME":null;
        if(action)void control(action,run.id);
       }}
       disabled={busy||readUnavailable||!["RUNNING","PAUSED"].includes(run.status)}
       title={!["RUNNING","PAUSED"].includes(run.status)?
        (ru?"Требуется проверка серверного статуса":"Server status needs review"):undefined}>
       {run.status==="RUNNING"?<Pause size={18}/>:<Play size={18}/>}
       {run.status==="RUNNING"?(ru?"Пауза Paper Bot":"Pause Paper Bot"):
        run.status==="PAUSED"?(ru?"Продолжить Paper Bot":"Resume Paper Bot"):
        (ru?"Проверить статус бота":"Review bot status")}
      </button>:<button type="button" className="v75-main-action" onClick={()=>setSettings(true)}>
       <Play size={18}/>{ru?"Запустить мой Paper Bot":"Start My Paper Bot"}
      </button>}
      <button type="button" className="v75-reload" aria-label={ru?"Обновить Paper-журнал":"Refresh Paper ledger"} onClick={()=>void refresh(false,true)}><RefreshCw size={17}/></button>
      <span><ShieldCheck size={13}/>{ru?"Серверный журнал, а не анимация сделок":"Server ledger, not an animated fake track record"}</span>
     </div>
    </div>
    {run&&(!valuation.isCurrent||readUnavailable)&&<div className="v175-paper-valuation-notice"
      data-v175-valuation-state={displayValuationState} role="status">
      <strong>{valuation.state==="RISK_HALTED_OPEN"?
        (ru?"РИСК-СТОП · виртуальная позиция всё ещё открыта":
         "RISK HALT · virtual position remains open"):
        (readUnavailable||valuation.state==="UNVERIFIED_SNAPSHOT")?
        (ru?"Серверная оценка Paper Bot не подтверждена":"Paper server valuation not verified"):
        (ru?"Нет актуальной оценки Paper Bot":"No current Paper valuation")}</strong>
      <span>{valuation.state==="RISK_HALTED_OPEN"?
       (ru?"После остановки бот не переоценивает открытую позицию. Последний PnL не является текущим, защитное закрытие не подтверждено.":
        "This risk-halted bot no longer marks its open position. The last PnL is historical; no protective close is confirmed."):
       (ru?"Показаны последние записанные значения, а не текущая рыночная стоимость.":
        "Values are the last recorded server snapshot, not current market equity.")}</span>
      {valuation.hasRecordedMark&&<time dateTime={run.last_observed_at??undefined}>
       {ru?"Последняя оценка":"Last mark"}: {clock(run.last_observed_at,ru)} UTC
      </time>}
    </div>}
    {run&&recentPaperLedgerMismatch&&
     <div className="v175-paper-valuation-notice" data-v175-ledger-mismatch="true"
      role="alert">
      <strong>{ru?"Несоответствие Paper-журнала":"Paper ledger inconsistency"}</strong>
      <span>{ru?
       "Есть исполнение BUY/CLOSE, которому соответствует другое решение на том же серверном слоте. Этот участок истории нельзя считать подтверждённой цепочкой Decision → Paper → Outcome.":
       "A modeled BUY/CLOSE fill disagrees with the decision on the exact same server slot. This part of the ledger is not a verified Decision → Paper → Outcome chain."}
      </span>
     </div>}
    <section className="v75-engine-panel" aria-label="VETO paper engine diagnostics">
      <div className="v75-engine-title">
       <div><small>{ru?"ПРОВЕРКА РЕШЕНИЙ":"DECISION REVIEW"}</small>
        <strong>{ru?"Что известно о решении бота":"What the Paper Bot decision shows"}</strong>
       </div><span className="v75-engine-build">{ru?"Только виртуальные исполнения":"Virtual executions only"}</span>
      </div>
      <div className="v75-engine-metrics">
       <div><span>{ru?"Гипотеза":"Hypothesis"}</span>
        <strong>{run&&hypothesis?(ru?hypothesis.ru:hypothesis.en):"—"}</strong>
        <small>{run?(hypothesis?(ru?hypothesis.ruleRu:hypothesis.ruleEn):
          (ru?"Протокол не подтверждён записью сервера":"Unrecognized server strategy protocol")):
          (ru?"Сначала нужен серверный Paper-запуск":"Awaiting a server Paper run")}</small>
       </div>
       <div><span>{ru?"Рыночный режим":"Market regime"}</span>
        <strong>{evidenceRegime.replaceAll("_"," ")}</strong>
        <small>{ru?"Из заметки сервера · без отдельного паспорта":"From server note · no independent receipt"}</small>
       </div>
       <div><span>{ru?"Качество данных":"Evidence quality"}</span>
        <strong>{ru?"Недостаточно данных":"Not verified"}</strong>
        <small>{ru?"Нет структурированного доказательства":"No structured evidence receipt"}</small>
       </div>
       <div><span>{ru?"Уверенность · исследование":"Confidence · research"}</span>
        <strong>{ru?"Недостаточно данных":"Not verified"}</strong>
        <small>{ru?"Без подтверждённого метода расчёта":"No verified scoring method"}</small>
       </div>
       <div><span>{ru?"Риск и экспозиция":"Risk budget"}</span>
        <strong>{run&&riskProfile?(ru?riskProfile.ru:riskProfile.en)+" · "+risks[run.risk_mode]:"—"}</strong>
        <small>{run?(riskProfile?"STOP "+riskProfile.stop+" · TARGET "+riskProfile.target:
          (ru?"Профиль риска не подтверждён серверной записью":"Server risk profile not verified")):
          (ru?"Риск-мандат не получен":"Risk mandate not received")}</small>
       </div>
      </div>
      <div className="v75-engine-status"><ShieldCheck size={14}/>
       {ru?"VETO анализирует сценарии, а сервер Paper Bot записывает только виртуальные исполнения. Реальные ордера не отправляются.":
        "VETO studies scenarios. The Paper server records modeled executions only; no live orders are submitted."}
      </div>
      <details className="v75-engine-technical" data-paper-diagnostics="optional">
       <summary>{ru?"Техническая диагностика и метод":"Technical diagnostics and method"}</summary>
       <div className="v75-engine-technical-body">
        <p><strong>{ru?"Протокол":"Protocol"}</strong> <code>{run&&hypothesis?hypothesis.id:"—"}</code></p>
        <p><strong>{ru?"Движок":"Engine"}</strong> <code>VETO / PAPER ENGINE · FORWARD ONLY · RESEARCH ADAPTER</code></p>
        <p><strong>{ru?"Источник":"Source"}</strong> {run
          ?(ru
            ?"Серверная запись Paper · оценки и исполнения только виртуальные."
            :"Paper server record · valuations and fills are virtual only.")
          :(ru
            ?"Серверная запись пока не получена · результатов нет."
            :"No server record received yet · no results available.")}</p>
        <p>{ru
         ?"Точный venue, тип контракта и таймфрейм стратегии не удостоверены текущей записью Paper. Исследовательские индексы не означают измеренную точность."
         :"Venue, contract type and strategy timeframe are not certified by this Paper record. Research identifiers are not measured confidence scores."}</p>
       </div>
      </details>
    </section>
    <section className="v75-market-panel">
     <div className="v75-market-top"><div><small>VETO / MARKET MONITOR</small>
      <h2>{run?.symbol??"BTC"} <span>/ USD</span> <small>5M</small></h2></div>
      <div><strong>{valuation.hasRecordedMark?fmt(run?.last_price):"—"}</strong>
        <small>{alive?"SERVER PAPER MARK · RECENT":"LAST PAPER MARK · NOT LIVE"}</small></div>
     </div>
     <div className="veto-final-paper-market-identity" data-veto-paper-market-identity
       aria-label={ru?"Идентичность рынка Paper Bot":"Paper Bot market identity"}>
       <span><strong>{ru?"Режим":"Mode"}</strong>
         {ru?"Виртуальный Paper · без биржевых ордеров":"Virtual Paper · no exchange orders"}</span>
       <span><strong>{ru?"График-сравнение":"Reference chart"}</strong>
         {ru?"Отдельные свечи 5м; не таймфрейм серверной стратегии":
          "Independent 5m candles; not the server strategy timeframe"}</span>
       <span><strong>{ru?"Площадка / контракт":"Venue / contract"}</strong>
         {ru?"Spot или perpetual не подтверждены записью Paper":
          "Spot or perpetual not verified by this Paper record"}</span>
     </div>
     {run?<MarketPlot run={run} bars={bars} onSelect={setPicked} selected={fill?.id??null} ru={ru}/>:
       <div className="v75-no-market">{ru?"Нет подтверждённых серверных данных":"No confirmed server data"}</div>}
     <div className="v75-market-bottom"><span><i className="buy"/>BUY</span><span><i className="sell"/>CLOSE</span>
       <span>{ru?"Наблюдений":"Observations"} {run?.ticks.length??0}</span>
       <span>{ru?"Операций":"Fills"} {run?.fills.length??0}</span>
     </div>
    </section>
    <div className="v75-status-line" role="status">
     <i data-live={alive}/><b>{run?.last_decision??"—"}</b>
     <span>{run?.last_reason??(ru?"Нет зарегистрированного решения сервера":"No recorded server decision")}</span>
     <time>{clock(run?.last_observed_at,ru)} UTC</time>
    </div>
    <div className="v75-stat-grid">
     <div><small>REALIZED P&L</small><b data-pnl={run&&hasPaperNumber(run.realized)?(num(run.realized)>=0?"up":"down"):undefined}>
       {run&&hasPaperNumber(run.realized)?fmt(run.realized):"—"}</b></div>
     <div><small>{ru?"WIN RATE · ЗАГРУЖЕНО":"WIN RATE · LOADED"}</small>
      <b>{rate===null?"—":rate.toFixed(1)+"%"}</b></div>
     <div><small>POSITION</small><b>{run&&hasPaperNumber(run.qty)?
      (num(run.qty)>0?"LONG / OPEN":"FLAT"):"—"}</b></div>
     <div><small>{ru?"ТЕКУЩАЯ ПРОСАДКА":"CURRENT DRAWDOWN"}</small><b>{run&&hasPaperNumber(run.high_water)&&num(run.high_water)>0
      &&hasPaperNumber(run.equity)?dd.toFixed(2)+"%":"—"}</b></div>
    </div>
    {run&&<p className="veto-final-paper-metric-method" data-paper-metric-scope="recorded">
      <ShieldCheck size={14} aria-hidden="true"/>
      {ru?
       "Win rate рассчитан по загруженным закрытым виртуальным исполнениям с записанным P&L, не обязательно за всю историю. Просадка — текущее изменение относительно серверного максимума капитала, а не максимальная историческая просадка.":
       "Win rate uses loaded closed virtual fills with recorded P&L, not necessarily the full history. Drawdown is the current distance from recorded peak equity, not the maximum historical drawdown."}
    </p>}
    <div className="v75-panels">
     <section><div className="v75-panel-title">01 / EQUITY <Activity size={15}/></div>
      <h3>{ru?"Кривая серверного капитала":"Observed Paper equity"}</h3>
      {run?<EquityPlot run={run} ru={ru}/>:<p>—</p>}
      <p>{ru?"Только записанные сервером значения. Без задним числом созданных сделок.":
       "Forward-only server snapshots. No backdated fills."}</p>
     </section>
     <section><div className="v75-panel-title">02 / DECISION EXPLAIN <Check size={15}/></div>
      <h3>{fill?fill.action+" / "+(run?.strategy??"VETO"):
       run?.last_decision??(ru?"НЕ ПОДТВЕРЖДЕНО":"UNVERIFIED")}</h3>
      <p>{fill?.reason??run?.last_reason??(ru?
       "Нет подтверждённого решения Paper-сервера":
       "No verified Paper server decision")}</p>
      <dl>
       <div><dt>MARKET QUOTE</dt><dd>{fmt(fill?.market_price??run?.last_price)}</dd></div>
       <div><dt>MODELLED FILL</dt><dd>{fmt(fill?.modeled_price)}</dd></div>
       <div><dt>FEE</dt><dd>{fmt(fill?.fee_usd)}</dd></div>
       <div><dt>RECORDED UTC</dt><dd>{clock(fill?.recorded_at??run?.last_observed_at,ru)}</dd></div>
      </dl>
     </section>
    </div>
    <section className="v75-ledger"><div className="v75-panel-title">03 / PAPER TRADE LEDGER <History size={16}/></div>
     {run?.fills.length?<div className="v75-scroll-x"><table>
      <thead><tr><th>UTC</th><th>ACTION</th><th>PRICE</th><th>NOTIONAL</th><th>P&L</th><th>REASON</th></tr></thead>
      <tbody>{run.fills.map(f=><tr key={f.id} role="button" tabIndex={0}
       onClick={()=>setPicked(f.id)} data-active={fill?.id===f.id}
       onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setPicked(f.id);}}}>
       <td data-label="UTC">{clock(f.recorded_at,ru)}</td><td data-label={ru?"Действие":"Action"} data-action={f.action}>{f.action}</td>
       <td data-label={ru?"Цена исполнения":"Modeled fill"}>{fmt(f.modeled_price)}</td><td data-label={ru?"Объём USD":"Notional USD"}>{fmt(f.notional_usd)}</td><td data-label="P&L" data-pnl={hasPaperNumber(f.pnl_usd)?(num(f.pnl_usd)>=0?"up":"down"):undefined}>{fmt(f.pnl_usd)}</td>
       <td data-label={ru?"Причина":"Reason"}>{f.reason}</td></tr>)}</tbody>
     </table></div>:<div className="v75-empty"><History size={21}/>
      <strong>{ru?"Пока нет зарегистрированных сделок":"No recorded Paper fills yet"}</strong>
      <span>{ru?"Бот ждёт подходящего сигнала. Результаты не подставляются.":
       "Bot awaits a valid signal. Profits are not invented."}</span></div>}
    </section>
    <section className="v75-ledger"><div className="v75-panel-title">04 / SERVER DECISION LOG <Clock3 size={16}/></div>
     <div className="v75-log">{run?.ticks.slice(0,30).map(t=><div key={t.slot}>
      <time>{clock(t.recorded_at,ru)}</time><b>{t.decision}</b><span>{t.reason}</span>
      <strong>{fmt(t.market_price)}</strong></div>)}
      {!run?.ticks.length&&<p>{ru?"Ожидание первой проверки рынка на сервере":"Awaiting first server cycle"}</p>}</div>
    </section>
    {run&&<VetoChartsV140PaperDecisionChain
      key={run.id+":"+authRevision+":"+(owner??"public")}
      ru={ru} runId={run.id} publicObserver={run.public_observer}
      ownerId={owner} authRevision={authRevision}/>}
    <footer className="v75-page-footer"><span>VETO / MARGARYAN LABS</span>
     <span>{ru?"Серверный Paper Bot · виртуальные исполнения · никаких реальных ордеров":
      "Forward server Paper Bot · modeled fills · no exchange orders"}</span>
    </footer>
   </div>
  </section>
  {settings&&<div className="v75-shade" onClick={()=>setSettings(false)}>
   <section className="v75-drawer" ref={settingsDialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={ru?"Настройки Paper Bot":"Paper Bot settings"}
    onClick={e=>e.stopPropagation()}>
    <div className="v75-drawer-header"><div><small>VETO / STRATEGY CONTROL</small>
      <h2>{ru?"Новый Paper Bot":"New Paper Bot"}</h2></div>
      <button type="button" aria-label={ru?"Закрыть настройки":"Close settings"} onClick={()=>setSettings(false)}><X size={19}/></button></div>
    <fieldset className="v75-select-group"><legend>{ru?"Рынок":"Market"}</legend><div className="v75-choice">
     {(["BTC","ETH","SOL"] as const).map(m=><button type="button" key={m}
      aria-pressed={symbol===m} onClick={()=>setSymbol(m)}>{m}</button>)}</div></fieldset>
    <label><span>{ru?"Виртуальный стартовый баланс USD":"Virtual starting balance USD"}</span>
     <input type="number" min="1" max="1000000000000" inputMode="decimal" value={capital}
      onChange={e=>setCapital(e.target.value)}/></label>
    <fieldset className="v75-select-group"><legend>{ru?"Стратегия":"Strategy"}</legend><div className="v75-choice list">
      {stOptions.map(st=><button type="button" key={st} aria-pressed={strategy===st}
       onClick={()=>setStrategy(st)}>
        <span className="v75-hyp-code">{hypothesisMeta[st]?.id}</span>
        <strong>{strategies[st]}</strong>
        <small>{ru?hypothesisMeta[st]?.ruleRu:hypothesisMeta[st]?.ruleEn}</small>
       </button>)}</div></fieldset>
    <fieldset className="v75-select-group"><legend>{ru?"Уровень риска":"Risk mode"}</legend><div className="v75-choice v75-risk-choice">
      {riskOptions.map(r=><button type="button" key={r} aria-pressed={risk===r}
       onClick={()=>setRisk(r)}>
        <b>{ru?riskSummary[r]?.ru:riskSummary[r]?.en}</b>
        <small>{risks[r]} · SL {riskSummary[r]?.stop}</small>
       </button>)}</div></fieldset>
    <button type="button" className="v75-activate" disabled={!validAmount||busy||(Boolean(owner)&&readUnavailable)}
     onClick={()=>void control("START")}><Play size={17}/>{owner?(ru?"Запустить серверного бота":"Start server bot"):
      (ru?"Войти и запустить":"Sign in to start")}</button>
    <p>{ru?"Бот работает по минутному серверному расписанию. Модельные Paper-сделки не являются биржевыми исполнениями.":
     "Runs on a server schedule. Modeled Paper fills are not exchange executions."}</p>
   </section></div>}
  {authDialog&&<div className="v75-shade" onClick={()=>setAuthDialog(false)}>
   <section className="v75-login" ref={authDialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={ru?"Вход в Paper-аккаунт":"Paper account sign-in"} onClick={e=>e.stopPropagation()}>
    <button className="close" type="button" aria-label={ru?"Закрыть вход":"Close sign-in"} onClick={()=>setAuthDialog(false)}><X size={18}/></button>
    <KeyRound size={27}/><h2>{ru?"Вход в Paper-аккаунт":"Paper account sign-in"}</h2>
    <p>{controlledAccountAccess?
      (ru?"Выполните вход существующего пользователя в кабинете VETO по коду из письма. Отдельные magic-link переходы здесь временно закрыты.":
        "Use the existing-account email code in VETO's login page. Unverified magic-link redirects are disabled here."):
      mailSent?(ru?"Ссылка отправлена. Открой почту и вернись к VETO Chart.":
      "Check your email and return to VETO Chart."):(ru?
      "Для личных серверных позиций нужен вход. Одноразовая ссылка придёт на электронную почту.":
      "A one-time email link is required for your private server ledger.")}</p>
    {controlledAccountAccess?
      <button type="button" data-v134-paper-login-route
       onClick={()=>window.location.assign("/login/")}>
        <LogIn size={16}/>{ru?"Войти по email-коду":"Continue with email code"}
      </button>:
      !mailSent&&<><input type="email" placeholder="email@example.com" value={mail}
        onChange={e=>setMail(e.target.value)}/><button type="button" disabled={busy}
        onClick={()=>void sendMagicLink()}><LogIn size={16}/>{ru?"Отправить ссылку":"Send sign-in link"}</button></>}
    {error&&<small role="alert">{error}</small>}
   </section></div>}
 </div>;
}
