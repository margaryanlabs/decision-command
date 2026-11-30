import { useState } from "react";
import { Activity, ArrowUpRight, CalendarDays, Clock3, Radar, ShieldCheck } from "lucide-react";
import type { WorldEvent } from "./use-world-events";
import type { PolicyPublication } from "@/domain/world-policy-evidence";
import {
  eyeRadarItems,eyeReplayDays,eyeReplayWindow,
  type EyeReplaySelection,
} from "@/domain/eye-event-research";
import { EyeWarningCenter } from "./eye-warning-center";
import { EyeEventTimeMachine } from "./eye-event-time-machine";
import "./eye-event-radar.css";

type Filter="all"|"world"|"policy";
const formatUtc=(at:number,ru:boolean)=>
  new Date(at).toLocaleString(ru?"ru-RU":"en-US",{
    timeZone:"UTC",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit",
  })+" UTC";
/** The radar is a time-scoped UI over data returned by the real official
 * feeds. Replay shows events reported in the current 7-day source window;
 * it is not an immutable historical data warehouse. */
export function EyeEventRadar({
  ru,events,publications,selectedPeriod,onPeriod,onWorld,onPolicy,
}:{
  ru:boolean;
  events:readonly WorldEvent[];
  publications:readonly PolicyPublication[];
  selectedPeriod:EyeReplaySelection;
  onPeriod:(selection:EyeReplaySelection)=>void;
  onWorld:(event:WorldEvent)=>void;
  onPolicy:(record:PolicyPublication)=>void;
}){
  const [filter,setFilter]=useState<Filter>("all");
  const window=eyeReplayWindow(selectedPeriod);
  const list=eyeRadarItems(events,publications,window)
    .filter(item=>filter==="all"||(filter==="world"&&item.kind==="observation")||
      (filter==="policy"&&item.kind==="publication"));
  const clock=Date.now();
  const days=eyeReplayDays(clock);
  const visibleTotal=eyeRadarItems(events,publications,window,150).length;
  const latestAt=eyeRadarItems(events,publications,null,1)[0]?.observedAt??null;
  return (
    <section className="veto-eye-radar" id="veto-eye-radar" aria-label={ru?"Обзор проверенных событий":"Sourced event radar"}>
      <header className="veto-eye-radar__top">
        <div>
          <span className="veto-eye-radar__kicker"><Radar size={15} aria-hidden="true"/> VETO EYE / EVENT RADAR</span>
          <h3>{ru?"События мира — единая временная шкала":"World events · one timeline"}</h3>
          <p>{ru
            ?"NASA / USGS и официальные публикации регуляторов по времени. Нажми на запись, чтобы перейти к точке на Земле."
            :"NASA / USGS and official regulator publications, ordered in time. Select an entry to locate it on Earth."}</p>
        </div>
        <div className="veto-eye-radar__stats" role="status">
          <strong>{visibleTotal}</strong>
          <span>{ru?"Событий в окне":"Items in window"}</span>
          <small>{latestAt!==null?(ru?"Последнее: ":"Latest: ")+formatUtc(latestAt,ru):(ru?"Нет доступных наблюдений":"No observations available")}</small>
        </div>
      </header>
      <div className="veto-eye-radar__bar">
        <div className="veto-eye-radar__days" role="group" aria-label={ru?"Временной период UTC":"UTC replay period"}>
          <span><CalendarDays size={14} aria-hidden="true"/> UTC</span>
          <button type="button" aria-pressed={selectedPeriod==="recent"} onClick={()=>onPeriod("recent")}>
            {ru?"7 дней":"7 days"}
          </button>
          {days.map((day,i)=>(
            <button key={day} type="button" aria-pressed={selectedPeriod===day} onClick={()=>onPeriod(day)}
              title={new Date(day).toISOString().slice(0,10)}>
              {i===0?(ru?"Сегодня":"Today"):new Date(day).toLocaleDateString(ru?"ru-RU":"en-US",{timeZone:"UTC",month:"short",day:"numeric"})}
            </button>
          ))}
        </div>
        <div className="veto-eye-radar__types" role="group" aria-label={ru?"Фильтры источников":"Source filters"}>
          {(["all","world","policy"] as const).map(type=>(
            <button type="button" key={type} aria-pressed={filter===type} onClick={()=>setFilter(type)}>
              {type==="all"?(ru?"Все":"All"):type==="world"?"NASA / USGS":ru?"Экономика":"Policy"}
            </button>
          ))}
        </div>
      </div>
      {list.length===0?(
        <div className="veto-eye-radar__empty">
          {ru?"Нет подтверждённых записей для выбранного периода и источника. Ничего не подставляем вручную.":"No sourced records in this window. No fabricated entries are added."}
        </div>
      ):(
        <div className="veto-eye-radar__stream">
          {list.slice(0,12).map(item=>{
            const policy=item.kind==="publication";
            const title=policy?item.publication.title:item.event.title;
            const origin=policy?(item.publication.source==="FED_MONETARY"?"FED":"EU EC"):
              item.event.source;
            const url=policy?item.publication.sourceUrl:item.event.sourceUrl;
            return (
              <article key={item.id} className="veto-eye-radar__item">
                <button type="button" onClick={()=>policy?onPolicy(item.publication):onWorld(item.event)}
                  title={ru?"Показать на глобусе":"Locate on the globe"}>
                  <span className="veto-eye-radar__origin" data-kind={item.kind}>{origin}</span>
                  <strong>{title}</strong>
                  <small><Clock3 size={12} aria-hidden="true"/>{formatUtc(item.observedAt,ru)}</small>
                </button>
                <a href={url} target="_blank" rel="noopener noreferrer" title={ru?"Первоисточник":"Primary source"} aria-label={(ru?"Открыть источник: ":"Open source: ")+title}>
                  <ArrowUpRight size={16} aria-hidden="true"/>
                </a>
              </article>
            );
          })}
        </div>
      )}
      <div className="veto-eye-research-workspace" aria-label={ru?"Исследовательские инструменты":"Research workspace"}>
        <header className="veto-eye-research-workspace__heading"><span>{ru?"ИССЛЕДОВАТЕЛЬСКИЙ ЦЕНТР":"RESEARCH DESK"}</span><small>{ru?"Наблюдения · История":"Observations · History"}</small></header>
        <div className="veto-eye-research-workspace__tools">
          <EyeWarningCenter ru={ru}/>
          <EyeEventTimeMachine ru={ru}/>
        </div>
      </div>
      <footer className="veto-eye-radar__foot">
        <span><ShieldCheck size={14} aria-hidden="true"/>{ru?"Только доступные проверяемые источники":"Auditable sources only"}</span>
        <span><Activity size={14} aria-hidden="true"/>{ru?"Исторический обзор ограничен окнами исходных лент; это не архив снимков VETO на тот момент.":"Replay is bounded by current source feeds, not a point-in-time VETO decision archive."}</span>
      </footer>
    </section>
  );
}
