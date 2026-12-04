/** VETO V127 — read-only Watch Center for this BROWSER, not an always-on server.
 * Shares the existing validated, conflict-protected chart watch archive.
 * It never evaluates/persists watches here, so opening the account cannot
 * falsely confirm a condition while the chart isn't running.
 */
import {useCallback,useEffect,useState} from "react";
import {ArrowUpRight,BellRing,Clock3,RadioTower,ShieldAlert} from "lucide-react";
import {chartLinkForSavedWatch} from "@/domain/veto-charts-v74-market-links";
import {readWatchArchive,watchArchiveKey,VETO_WATCH_ARCHIVE_LIMIT,
  type WatchArchiveFailure} from "@/domain/veto-watch-archive";
import type {ScenarioWatch} from "@/domain/veto-charts-scenario-watch";
import {AUTO_CHART_INTERVALS} from "@/domain/auto-chart-analysis";
import {watchObservationOverdue} from "@/domain/veto-pcc-risk-attention";
import {useOptionalI18n, type Locale} from "@/lib/i18n";
import {WATCH_CENTER_COPY} from "@/lib/veto-watch-center-copy";
import {localizedPublicHref} from "@/lib/veto-charts-public-seo";

type Snapshot={kind:"loading"|"ready"|"blocked";watches:ScenarioWatch[];
  reason?:WatchArchiveFailure;checkedAt:number};
const label=(n:number,locale:Locale)=>Number.isFinite(n)&&n>0?
  new Date(n).toLocaleString(locale,{timeZone:"UTC",year:"numeric",month:"short",
    day:"numeric",hour:"2-digit",minute:"2-digit"})+" UTC":"—";
const format=(n:number,locale:Locale)=>Number.isFinite(n)&&n>0?
  new Intl.NumberFormat(locale,{maximumFractionDigits:n<1?8:4}).format(n):"—";

export function VetoChartsWatchCenter({owner}:{owner:string}){
 return <ScopedWatchCenter key={watchArchiveKey(owner)} owner={owner}/>;
}
function ScopedWatchCenter({owner}:{owner:string}){
 const storageKey=watchArchiveKey(owner);
 const locale=useOptionalI18n()?.locale??"en";
 const copy=WATCH_CENTER_COPY[locale];
 const ru=locale==="ru";
 const [now,setNow]=useState(()=>Date.now());
 useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),15000);return()=>window.clearInterval(timer);},[]);
 const [snapshot,setSnapshot]=useState<Snapshot>({kind:"loading",watches:[],checkedAt:0});
 const refresh=useCallback(()=>{
   try{
     const result=readWatchArchive(window.localStorage,storageKey,VETO_WATCH_ARCHIVE_LIMIT);
     setSnapshot(result.ok?{kind:"ready",watches:result.watches,checkedAt:Date.now()}:
       {kind:"blocked",watches:[],checkedAt:Date.now(),reason:result.reason});
   }catch{
     setSnapshot({kind:"blocked",watches:[],checkedAt:Date.now(),reason:"UNAVAILABLE"});
   }
 },[storageKey]);
 useEffect(()=>{
   refresh();
   const onStorage=(e:StorageEvent)=>{
     if(e.key===storageKey||e.key===null)refresh();
   };
   const onVisible=()=>{if(document.visibilityState==="visible")refresh();};
   window.addEventListener("focus",refresh);
   window.addEventListener("storage",onStorage);
   document.addEventListener("visibilitychange",onVisible);
   return()=>{
     window.removeEventListener("focus",refresh);
     window.removeEventListener("storage",onStorage);
     document.removeEventListener("visibilitychange",onVisible);
   };
 },[refresh,storageKey]);
 const {watches}=snapshot;
 const watching=watches.filter(w=>w.status==="WATCHING").length;
 const confirmed=watches.filter(w=>w.status==="CONFIRMED").length;
 const gaps=watches.filter(w=>w.status==="DATA_GAP").length;
 const overdue=(w:ScenarioWatch)=>watchObservationOverdue(w.status,w.lastEvaluatedAt,AUTO_CHART_INTERVALS[w.interval],now);
 const overdueCount=watches.filter(overdue).length;
 const sorted=[...watches].sort((a,b)=>Number(b.status==="DATA_GAP")-Number(a.status==="DATA_GAP")||Number(overdue(b))-Number(overdue(a))||b.createdAt-a.createdAt);
 return <section className="vc127-watch" aria-label={copy.title}
   data-v127-watch-center={snapshot.kind}>
   <header className="vc127-watch-head">
     <div><small>VETO / WATCH CENTER</small><h3>{copy.title}</h3>
       <p>{copy.description}</p>
     </div>
     <a href={localizedPublicHref("/veto-charts",locale)} className="vc127-open-chart">
       {copy.openTerminal} <ArrowUpRight size={16}/>
     </a>
   </header>
   <div className="vc127-warning"><ShieldAlert size={17}/>
     <p><strong>{copy.warningLead}</strong> {copy.warningBody}</p>
   </div>
   {snapshot.kind==="loading"?<p className="vc127-info" role="status">{copy.loading}</p>:
     snapshot.kind==="blocked"?<div className="vc127-info" role="alert">
       <ShieldAlert size={17}/> {copy.blocked}
       ({snapshot.reason}). {copy.blockedDetail}
     </div>:<>
       <div className="vc127-watch-metrics">
         <div><span>{copy.total}</span><strong>{watches.length}</strong></div>
         <div><span>{copy.watching}</span><strong>{watching}</strong></div>
         <div><span>{copy.confirmed}</span><strong>{confirmed}</strong></div>
         <div><span>{copy.gaps}</span><strong>{gaps}</strong></div>
       </div>
       <p data-pcc-local-watch-attention role="status">{ru?"Ожидают нового закрытия, но срок наблюдения прошёл:":"Pending watches overdue for a new close:"} <strong>{overdueCount}</strong>. {ru?"Это не подтверждение и не новый DATA_GAP.":"This is not confirmation or a new DATA_GAP."}</p>
       {!watches.length?<div className="vc127-watch-empty">
         <BellRing size={26}/>
         <strong>{copy.emptyTitle}</strong>
         <p>{copy.emptyBody}</p>
         <a href={localizedPublicHref("/veto-charts",locale)}>{copy.goChart} <ArrowUpRight size={14}/></a>
       </div>:<div className="vc127-watch-rows">
         {sorted.map(w=>{
           const url=chartLinkForSavedWatch(w.symbol,w.interval);
           return <article key={w.id} data-v127-status={w.status}>
             <div className="vc127-watch-row-title">
               <div><strong>{w.symbol} / {w.interval.toUpperCase()}</strong>
                 <span>{w.levelKind==="resistance"?copy.above:copy.below} {format(w.threshold,locale)}</span></div>
               <span className="vc127-watch-status">{w.status==="WATCHING"?copy.statusWatching:w.status==="CONFIRMED"?copy.statusConfirmed:copy.statusGap}</span>
             </div>
             <div className="vc127-watch-receipt">
               <span><Clock3 size={13}/> {copy.created}: {label(w.createdAt,locale)}</span>
               <span><RadioTower size={13}/> {copy.confirmations}: {w.consecutiveCloses}/{w.confirmationBars}</span>
               <span>{ru?"Последняя проверенная свеча":"Last evaluated close"}: {label(w.lastEvaluatedAt,locale)}</span>
               {w.confirmedAt&&<span>{copy.lastConfirmed}: {label(w.confirmedAt,locale)}</span>}
               {overdue(w)&&<span data-pcc-watch-overdue>{ru?"Требуется обновление в Charts":"Needs update in Charts"}</span>}
             </div>
             {url?<a href={localizedPublicHref(url,locale)} className="vc127-chart-link">
               {copy.review} <ArrowUpRight size={14}/></a>:
               <span className="vc127-chart-unavailable">{copy.unavailable}</span>}
           </article>;
         })}
       </div>}
       <p className="vc127-watch-footnote">{copy.footnote}</p>
     </>}
 </section>;
}
