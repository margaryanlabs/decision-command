import {useEffect,useState} from "react";
import {Activity,ArrowUpRight,CalendarClock,CheckCircle2,Clock3,Database,ExternalLink,Info,ShieldCheck} from "lucide-react";
import {verifyEyeOfficialMacroDesk,type EyeOfficialMacroDesk} from "@/domain/eye-official-macro";
import type {EyeMacroMetric} from "@/domain/eye-macro-statistics";
import "./veto-eye-official-macro.css";

const utc=(at:number,ru:boolean)=>new Date(at).toLocaleString(ru?"ru-RU":"en-GB",{
  timeZone:"UTC",year:"numeric",month:"short",day:"2-digit",hour:"2-digit",minute:"2-digit"
})+" UTC";
const eastern=(at:number,ru:boolean)=>new Date(at).toLocaleString(ru?"ru-RU":"en-US",{
  timeZone:"America/New_York",year:"numeric",month:"short",day:"2-digit",hour:"2-digit",minute:"2-digit"
})+" ET";
const month=(at:number,ru:boolean)=>new Date(at).toLocaleString(ru?"ru-RU":"en-GB",{
  timeZone:"UTC",year:"numeric",month:"long"
});
const fmt=(metric:EyeMacroMetric)=>{
  if(metric.id==="NONFARM_PAYROLL_CHANGE_SA")
    return (metric.value>=0?"+":"")+metric.value.toFixed(0)+"k";
  return metric.value.toFixed(metric.id==="UNEMPLOYMENT_SA"?1:2)+"%";
};
function MetricCard({metric,ru}:{metric:EyeMacroMetric;ru:boolean}){
  return <article className="vel-macro-metric">
    <div className="vel-macro-metric-top">
      <span>{metric.id.replaceAll("_"," ")}</span>
      <span>{metric.adjustment==="SEASONALLY_ADJUSTED"?"SA":"NSA"}</span>
    </div>
    <strong className="vel-macro-value">{fmt(metric)}</strong>
    <h4>{ru?metric.titleRu:metric.titleEn}</h4>
    <p>{month(metric.periodAt,ru)} · {ru?"Последняя доступная версия BLS":"Latest retrieved BLS series vintage"}</p>
    <a href={metric.sourceUrl} target="_blank" rel="noopener noreferrer">
      {ru?"Официальный ряд BLS":"Official BLS series"}
      <ExternalLink size={12} aria-hidden="true"/>
    </a>
  </article>;
}
export function VetoEyeOfficialMacro({
  ru,exploreRevision=0
}:{ru:boolean;exploreRevision?:number}){
  const [open,setOpen]=useState(false);
  const [revision,setRevision]=useState(0);
  const [status,setStatus]=useState<"idle"|"loading"|"ready"|"error">("idle");
  const [data,setData]=useState<EyeOfficialMacroDesk|null>(null);
  useEffect(()=>{if(exploreRevision>0)setOpen(true);},[exploreRevision]);
  useEffect(()=>{
    if(!open){setData(null);setStatus("idle");return;}
    let active=true;
    const controller=new AbortController();
    setStatus("loading");setData(null);
    void (async()=>{
      try{
        const response=await fetch("/api/eye-official-macro",{
          cache:"no-store",signal:AbortSignal.any([
            controller.signal,AbortSignal.timeout(11000)
          ])
        });
        if(!response.ok)throw Error("OFFICIAL_MACRO_UNAVAILABLE");
        const raw:unknown=await response.json();
        const result=verifyEyeOfficialMacroDesk(raw,Date.now());
        if(active&&!controller.signal.aborted){
          setData(result);
          setStatus(result?"ready":"error");
        }
      }catch{
        if(active&&!controller.signal.aborted)setStatus("error");
      }
    })();
    return()=>{active=false;controller.abort();};
  },[open,revision]);
  const calendar=data?.calendar;
  const stats=data?.statistics;
  const upcoming=calendar?.releases.filter(item=>item.state==="UPCOMING").slice(0,6)??[];
  const recent=calendar?.releases.filter(item=>item.state==="RECENTLY_SCHEDULED").slice(-3)??[];
  return <section id="eye-official-macro" className="vel-macro-root"
    aria-label={ru?"Официальные макроэкономические публикации":"Official macroeconomic releases"}>
    <header className="vel-macro-header">
      <div>
        <span className="vel-macro-eyebrow">
          <CalendarClock size={15} aria-hidden="true"/> VETO / MACRO RELEASE DESK
        </span>
        <h3>{ru?"Макрособытия: расписание, факты и ожидания":"Macro releases: schedule, facts & expectations"}</h3>
        <p>{ru?"Первоисточник BLS — календарь США и опубликованные статистические ряды. Даты событий, показатели и ожидания не смешиваются.":"US BLS primary sources: official release calendar and published data series, with event times, observations and market expectations kept separate."}</p>
      </div>
      <button type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)} className="vel-macro-toggle">
        {open?(ru?"Свернуть":"Collapse"):(ru?"Открыть макрокалендарь":"Open macro desk")}
        <ArrowUpRight size={14} aria-hidden="true"/>
      </button>
    </header>
    {open?<div className="vel-macro-body">
      {status==="loading"?<div role="status" className="vel-macro-state">
        <Activity size={14} aria-hidden="true"/>
        {ru?"Проверяем официальный календарь и статистические ряды BLS…":"Checking official BLS calendar and statistics…"}
      </div>:null}
      {status==="error"?<div role="status" className="vel-macro-state">
        {ru?"Не удалось проверить данные первоисточника. Числа не подставляются.":"Unable to verify the official source. No substitute figures are displayed."}
        <button type="button" onClick={()=>setRevision(x=>x+1)}>{ru?"Повторить":"Retry"}</button>
      </div>:null}
      {status==="ready"&&data?<>
        <div className="vel-macro-sourcebar">
          <span><CheckCircle2 size={13} aria-hidden="true"/>
            {ru?"Источник: US Bureau of Labor Statistics":"Source: US Bureau of Labor Statistics"}
          </span>
          <span><Clock3 size={13} aria-hidden="true"/>
            {utc(data.fetchedAt,ru)}</span>
        </div>
        <div className="vel-macro-columns">
          <article className="vel-macro-column">
            <div className="vel-macro-column-heading">
              <strong><CalendarClock size={14} aria-hidden="true"/>
                {ru?"Официальное расписание":"Official release schedule"}</strong>
              <span>{calendar?.state==="READY"?(ru?"Подтверждён календарь":"Calendar available"):
                (ru?"Нет подтверждённого расписания":"Calendar unavailable")}</span>
            </div>
            {upcoming.map(item=><div className="vel-macro-release" key={item.id}>
              <div>
                <strong>{ru?item.titleRu:item.titleEn}</strong>
                <small>{ru?"Запланировано · не факт публикации":"Scheduled · not a confirmed publication"}</small>
              </div>
              <time dateTime={new Date(item.scheduledAt).toISOString()}>
                {eastern(item.scheduledAt,ru)}
                <small>{utc(item.scheduledAt,ru)}</small>
              </time>
              <a href={item.releaseUrl} target="_blank" rel="noopener noreferrer">
                {ru?"Календарь BLS":"BLS release schedule"}
                <ArrowUpRight size={13} aria-hidden="true"/>
              </a>
            </div>)}
            {upcoming.length===0?<p className="vel-macro-empty">
              {ru?"Нет подтверждённых ближайших событий в текущем календаре.":"No verified upcoming events in the current calendar."}
            </p>:null}
            {recent.length>0?<details className="vel-macro-recent">
              <summary>{ru?"Недавно запланированные релизы":"Recently scheduled releases"}</summary>
              {recent.map(item=><div key={item.id}>
                <span>{ru?item.titleRu:item.titleEn}</span>
                <time dateTime={new Date(item.scheduledAt).toISOString()}>
                  {eastern(item.scheduledAt,ru)}
                </time>
              </div>)}
              <p>{ru?"Прошедшее время календаря не подтверждает, что релиз состоялся.":"An elapsed schedule time does not prove a publication occurred."}</p>
            </details>:null}
          </article>
          <article className="vel-macro-column">
            <div className="vel-macro-column-heading">
              <strong><Database size={14} aria-hidden="true"/>
                {ru?"Последние официальные значения":"Latest official observations"}</strong>
              <span>{stats?.status==="OBSERVED"?(ru?"Данные BLS":"BLS data"):
                stats?.status==="PARTIAL"?(ru?"Часть рядов доступна":"Partial series"):
                  (ru?"Статистика недоступна":"Not available")}</span>
            </div>
            <div className="vel-macro-metrics">
              {stats?.metrics.map(item=><MetricCard key={item.id} metric={item} ru={ru}/>)}
            </div>
            {!stats?.metrics.length?<p className="vel-macro-empty">
              {ru?"Невозможно проверить значения BLS. Показатели скрыты.":"BLS observations could not be verified. Values are not displayed."}
            </p>:null}
            <div className="vel-macro-vintage-note">
              <Info size={14} aria-hidden="true"/>
              <p>{ru?"Статистика показана в текущей доступной версии API, которая может включать пересмотры. Это НЕ исходные значения на дату первой публикации. Значения не привязаны автоматически к дате события в календаре.":"Current API retrieval may contain revisions. These are NOT first-release data vintages; series observations are not automatically tied to specific calendar event timestamps."}</p>
            </div>
          </article>
        </div>
        <div className="vel-macro-consensus">
          <div className="vel-macro-consensus-head">
            <strong>{ru?"Консенсус и экономический сюрприз":"Market consensus & economic surprise"}</strong>
            <span>{ru?"НЕТ ПРОВЕРЕННЫХ ДАННЫХ":"NOT VERIFIED"}</span>
          </div>
          <div className="vel-macro-consensus-grid">
            <div><span>{ru?"Ожидание до релиза":"Pre-release consensus"}</span><strong>—</strong></div>
            <div><span>{ru?"Факт − ожидание":"Actual − consensus"}</span><strong>—</strong></div>
            <div><span>{ru?"Историческая первоначальная публикация":"First-release historical vintage"}</span><strong>—</strong></div>
          </div>
          <p>{ru?"Нужен независимый проверенный поставщик ожиданий с временем фиксации ДО публикации и архивом первоначальных значений. BLS не предоставляет рыночный консенсус. Пока эти поля намеренно пусты.":"Requires a separately verified consensus provider with a BEFORE-release timestamp, plus an immutable first-release vintage archive. BLS does not provide market consensus; these fields intentionally remain blank."}</p>
        </div>
      </>:null}
      <p className="vel-macro-disclosure"><ShieldCheck size={15} aria-hidden="true"/>
        {ru?"Официальные источники: BLS iCalendar / BLS Public Data API v1. Это наблюдения, не причинные оценки влияния CPI/NFP на криптовалюты и не торговые сигналы HELIX.":"Official BLS iCalendar / Public Data API v1. Observations only, not verified CPI/NFP-to-crypto causal effects or HELIX trade signals."}
      </p>
    </div>:null}
  </section>;
}
