/** VETO V127 — read-only Watch Center for this BROWSER, not an always-on server.
 * Shares the existing validated, conflict-protected chart watch archive.
 * It never evaluates/persists watches here, so opening the account cannot
 * falsely confirm a condition while the chart isn't running.
 */
import {useCallback,useEffect,useState} from "react";
import {ArrowUpRight,BellRing,Clock3,RadioTower,ShieldAlert} from "lucide-react";
import {chartLinkForSavedWatch} from "@/domain/veto-charts-v74-market-links";
import {readWatchArchive,VETO_WATCH_STORAGE_KEY,VETO_WATCH_ARCHIVE_LIMIT,
  type WatchArchiveFailure} from "@/domain/veto-watch-archive";
import type {ScenarioWatch} from "@/domain/veto-charts-scenario-watch";

type Snapshot={kind:"loading"|"ready"|"blocked";watches:ScenarioWatch[];
  reason?:WatchArchiveFailure;checkedAt:number};
const label=(n:number)=>Number.isFinite(n)&&n>0?
  new Date(n).toLocaleString("ru-RU",{timeZone:"UTC",year:"numeric",month:"short",
    day:"numeric",hour:"2-digit",minute:"2-digit"})+" UTC":"—";
const format=(n:number)=>Number.isFinite(n)&&n>0?
  new Intl.NumberFormat("en-US",{maximumFractionDigits:n<1?8:4}).format(n):"—";

export function VetoChartsWatchCenter(){
 const [snapshot,setSnapshot]=useState<Snapshot>({kind:"loading",watches:[],checkedAt:0});
 const refresh=useCallback(()=>{
   try{
     const result=readWatchArchive(window.localStorage,VETO_WATCH_STORAGE_KEY,VETO_WATCH_ARCHIVE_LIMIT);
     setSnapshot(result.ok?{kind:"ready",watches:result.watches,checkedAt:Date.now()}:
       {kind:"blocked",watches:[],checkedAt:Date.now(),reason:result.reason});
   }catch{
     setSnapshot({kind:"blocked",watches:[],checkedAt:Date.now(),reason:"UNAVAILABLE"});
   }
 },[]);
 useEffect(()=>{
   refresh();
   const onStorage=(e:StorageEvent)=>{
     if(e.key===VETO_WATCH_STORAGE_KEY||e.key===null)refresh();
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
 },[refresh]);
 const {watches}=snapshot;
 const watching=watches.filter(w=>w.status==="WATCHING").length;
 const confirmed=watches.filter(w=>w.status==="CONFIRMED").length;
 const gaps=watches.filter(w=>w.status==="DATA_GAP").length;
 const sorted=[...watches].sort((a,b)=>b.createdAt-a.createdAt);
 return <section className="vc127-watch" aria-label="Локальный Watch Center"
   data-v127-watch-center={snapshot.kind}>
   <header className="vc127-watch-head">
     <div><small>VETO / WATCH CENTER</small><h3>Сценарии под наблюдением</h3>
       <p>Архив условий этого браузера — не облачный аккаунт и не постоянно работающий сервер.</p>
     </div>
     <a href="/veto-charts" className="vc127-open-chart">
       Открыть терминал <ArrowUpRight size={16}/>
     </a>
   </header>
   <div className="vc127-warning"><ShieldAlert size={17}/>
     <p><strong>Работает только при открытом терминале.</strong> Кабинет показывает
       сохранённые на устройстве статусы, но не проверяет новые цены в фоне.
       Локальные записи не привязаны к вашему аккаунту и могут быть видны другим
       пользователям этого браузера. Подтверждения не являются торговыми сигналами.</p>
   </div>
   {snapshot.kind==="loading"?<p className="vc127-info" role="status">Читаем сохранённые условия…</p>:
     snapshot.kind==="blocked"?<div className="vc127-info" role="alert">
       <ShieldAlert size={17}/> Архив наблюдений недоступен
       ({snapshot.reason}). Данные не изменены и не сброшены.
       Откройте терминал для проверки или экспорта исходного архива.
     </div>:<>
       <div className="vc127-watch-metrics">
         <div><span>ВСЕГО СОХРАНЕНО</span><strong>{watches.length}</strong></div>
         <div><span>ОЖИДАЮТ ПОДТВЕРЖДЕНИЯ</span><strong>{watching}</strong></div>
         <div><span>ЛОКАЛЬНО ПОДТВЕРЖДЕНЫ</span><strong>{confirmed}</strong></div>
         <div><span>ПРОПУСКИ ДАННЫХ</span><strong>{gaps}</strong></div>
       </div>
       {!watches.length?<div className="vc127-watch-empty">
         <BellRing size={26}/>
         <strong>Сохранённых наблюдений пока нет.</strong>
         <p>Откройте проверенный график, выберите условие в Decision Surface и
           настройте локальный Watch. Он появится здесь после сохранения.</p>
         <a href="/veto-charts">Перейти к графику <ArrowUpRight size={14}/></a>
       </div>:<div className="vc127-watch-rows">
         {sorted.map(w=>{
           const url=chartLinkForSavedWatch(w.symbol,w.interval);
           return <article key={w.id} data-v127-status={w.status}>
             <div className="vc127-watch-row-title">
               <div><strong>{w.symbol} / {w.interval.toUpperCase()}</strong>
                 <span>{w.levelKind==="resistance"?"Выше":"Ниже"} {format(w.threshold)}</span></div>
               <span className="vc127-watch-status">{w.status==="WATCHING"?
                 "СОХРАНЕНО / ОЖИДАНИЕ":w.status==="CONFIRMED"?
                 "ЛОКАЛЬНО ПОДТВЕРЖДЕНО":"ПРОБЕЛ В ИСТОЧНИКЕ"}</span>
             </div>
             <div className="vc127-watch-receipt">
               <span><Clock3 size={13}/> Создано: {label(w.createdAt)}</span>
               <span><RadioTower size={13}/> Подтверждений: {w.consecutiveCloses}/{w.confirmationBars}</span>
               {w.confirmedAt&&<span>Последнее локальное подтверждение: {label(w.confirmedAt)}</span>}
             </div>
             {url?<a href={url} className="vc127-chart-link">
               Проверить на графике <ArrowUpRight size={14}/></a>:
               <span className="vc127-chart-unavailable">Текущая ссылка на рынок недоступна</span>}
           </article>;
         })}
       </div>}
       <p className="vc127-watch-footnote">
         Данные сохранены только в этом браузере. Состояние не является
         независимой проверкой и может устареть, если терминал закрыт.
         Эта страница ничего не записывает и не изменяет.
       </p>
     </>}
 </section>;
}
