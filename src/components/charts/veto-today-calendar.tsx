import {useEffect,useState} from "react";
import {CalendarClock,ArrowUpRight,ChevronDown} from "lucide-react";
import {verifyEyeOfficialMacroDesk,type EyeOfficialMacroDesk} from "@/domain/eye-official-macro";
import {projectTodayCalendar} from "@/domain/veto-today-calendar";
import type {EyeMacroRelease} from "@/domain/eye-macro-calendar";

export function VetoTodayCalendar({ru}:{ru:boolean}){
 const [open,setOpen]=useState(false),[revision,setRevision]=useState(0);
 const [data,setData]=useState<EyeOfficialMacroDesk|null>(null);
 const [status,setStatus]=useState<"idle"|"loading"|"ready"|"error">("idle");
 const [now,setNow]=useState(()=>Date.now());
 useEffect(()=>{
  if(!open){setData(null);setStatus("idle");return;}
  let active=true;
  const controller=new AbortController();
  const deadline=AbortSignal.timeout(11000);
  const signal=AbortSignal.any([controller.signal,deadline]);
  setData(null);setStatus("loading");setNow(Date.now());
  const timeout=()=>{if(active){setData(null);setStatus("error");}};
  deadline.addEventListener("abort",timeout,{once:true});
  void (async()=>{
   try{
    const response=await fetch("/api/eye-official-macro",{cache:"no-store",signal});
    if(!response.ok)throw Error("MACRO_UNAVAILABLE");
    const raw:unknown=await response.json();
    const time=Date.now(),verified=verifyEyeOfficialMacroDesk(raw,time);
    if(active&&!signal.aborted){setNow(time);setData(verified);setStatus(verified?"ready":"error");}
   }catch{if(active&&!controller.signal.aborted){setData(null);setStatus("error");}}
   finally{deadline.removeEventListener("abort",timeout);}
  })();
  const tick=window.setInterval(()=>setNow(Date.now()),30000);
  return()=>{active=false;controller.abort();deadline.removeEventListener("abort",timeout);window.clearInterval(tick);};
 },[open,revision]);
 const view=projectTodayCalendar(data?.calendar??null,now);
 const format=(at:number,zone:string)=>new Intl.DateTimeFormat(ru?"ru-RU":"en-GB",{timeZone:zone,year:"numeric",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}).format(at);
 const row=(event:EyeMacroRelease)=><li key={event.id}>
  <a href={event.releaseUrl} target="_blank" rel="noopener noreferrer">
   <span><strong>{ru?event.titleRu:event.titleEn}</strong><span>{ru?"Расписание BLS":"BLS schedule"}</span></span>
   <span><time dateTime={new Date(event.scheduledAt).toISOString()}>{format(event.scheduledAt,"America/New_York")} ET</time><small>{format(event.scheduledAt,"UTC")} UTC</small></span>
   <ArrowUpRight size={15} aria-hidden="true"/>
  </a>
 </li>;
 return <details className="ve-market-brief" open={open} onToggle={e=>setOpen(e.currentTarget.open)} data-today-economic-calendar>
  <summary><span><CalendarClock size={17} aria-hidden="true"/>{ru?"Экономический календарь":"Economic calendar"}</span><span>US BLS · CPI / PPI / Jobs <ChevronDown size={15} aria-hidden="true"/></span></summary>
  {open&&<div className="ve-market-brief-body">
   <p>{ru?"Официальное расписание США. Не подтверждает выход публикации, прогноз или рыночный консенсус.":"Official US schedule. Not confirmation of publication, forecast or market consensus."}</p>
   {status==="loading"&&<p role="status">{ru?"Проверяем расписание BLS…":"Checking BLS schedule…"}</p>}
   {status==="error"&&<p role="status">{ru?"Официальный источник недоступен.":"Official source unavailable."}</p>}
   {status==="ready"&&<>
    {view.status==="STALE"&&<p role="status">{ru?"Снимок расписания устарел. Обновите календарь.":"Schedule snapshot expired. Refresh the calendar."}</p>}
    {view.status==="UNAVAILABLE"&&<p role="status">{ru?"Расписание не подтверждено.":"Schedule could not be verified."}</p>}
    {view.fetchedAt!==null&&<p>{ru?"Получено":"Retrieved"}: <time dateTime={new Date(view.fetchedAt).toISOString()}>{format(view.fetchedAt,"UTC")} UTC</time></p>}
    {view.status==="EMPTY"&&<p>{ru?"Нет событий в отображаемом окне (30 дней вперёд, 7 назад).":"No events in the displayed window (30 days ahead, 7 back)."}</p>}
    {view.upcoming.length>0&&<><h4>{ru?"Ближайшие запланированные":"Upcoming scheduled releases"}</h4><ul className="ve-changes-list">{view.upcoming.map(row)}</ul></>}
    {view.elapsed.length>0&&<><h4>{ru?"Недавно запланированные · факт выхода не подтверждён":"Recently scheduled · publication not confirmed"}</h4><ul className="ve-changes-list">{view.elapsed.map(row)}</ul></>}
   </>}
   <button className="vi-action" type="button" disabled={status==="loading"} onClick={()=>setRevision(x=>x+1)}>{ru?"Обновить календарь":"Refresh calendar"}</button>
   <a className="vi-action" href="https://www.bls.gov/schedule/" target="_blank" rel="noopener noreferrer">US BLS <ArrowUpRight size={14} aria-hidden="true"/></a>
  </div>}
 </details>;
}
