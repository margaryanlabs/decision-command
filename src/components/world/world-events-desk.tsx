import { ArrowUpRight, Compass, Radar } from "lucide-react";
import "./world-events-desk.css";
import { eventMarketResearchLens, type WorldEvent, type WorldEventCategory, type WorldFeedStatus } from "./use-world-events";

export type EventCategoryFilter = "all" | WorldEventCategory;
export const EVENT_FILTERS: readonly EventCategoryFilter[] = ["all","earthquake","storm","wildfire","volcano","flood","other"];
export const EVENT_LABELS: Record<EventCategoryFilter,[string,string]> = {
  all:["Все","All"],earthquake:["Землетрясения","Earthquakes"],storm:["Штормы","Storms"],
  wildfire:["Пожары","Wildfires"],volcano:["Вулканы","Volcanoes"],flood:["Наводнения","Floods"],other:["Прочее","Other"],
};
export const EVENT_COLORS: Record<WorldEventCategory,string> = {
  earthquake:"#eec28c",storm:"#8dcbf6",wildfire:"#f58d70",
  volcano:"#d9b1ef",flood:"#85dabe",other:"#d4c69a",
};
export const observedUtc = (value:number,ru:boolean)=>new Date(value).toLocaleString(ru?"ru-RU":"en-US",{
  timeZone:"UTC",year:"numeric",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit",
})+" UTC";

export function WorldEventsDesk({
  ru,events,feeds,filter,onFilter,selectedEvent,onSelect,
}:{
  ru:boolean;events:readonly WorldEvent[];feeds:readonly WorldFeedStatus[];
  filter:EventCategoryFilter;onFilter:(value:EventCategoryFilter)=>void;
  selectedEvent:WorldEvent|null;onSelect:(value:WorldEvent)=>void;
}){
  const filtered=events.filter(e=>filter==="all" || e.category===filter);
  const loading=feeds.every(f=>f.state==="loading");
  const failed=feeds.every(f=>f.state==="error");
  const degraded=feeds.some(f=>f.state==="error");
  return (
    <section className="veto-world-events" aria-label={ru?"Реальные события на глобусе":"Official world observations"}>
      <header className="veto-world-events__heading">
        <div>
          <span className="veto-world-eye__kicker"><Radar size={15} aria-hidden="true"/> NASA EONET / USGS</span>
          <h3>{ru?"События с проверяемыми координатами":"Geolocated world observations"}</h3>
          <p>{ru
            ?"Каждая точка имеет дату и первоисточник. Событие не доказывает движения цены и не разрешает сделку."
            :"Every observation has a timestamp and source. Events do not prove price movement or authorize trades."}</p>
        </div>
        <div className="veto-world-events__feed-state" role="status" aria-live="polite">
          <strong>{loading?(ru?"Загружаем источники":"Loading sources"):failed?(ru?"Источники недоступны":"Sources unavailable"):
            (ru?"Наблюдения":"Observations")+" · "+events.length}</strong>
          <small>{feeds.map(f=>f.source+": "+(f.state==="ready"?f.count:f.state==="loading"?"…":"OFFLINE")).join(" · ")}</small>
          {degraded?<em>{ru?"Недоступные источники не заменяются примерами.":"Unavailable feeds are never replaced by mock events."}</em>:null}
        </div>
      </header>
      <div className="veto-world-events__filters" role="group" aria-label={ru?"Тип событий":"Event type"}>
        {EVENT_FILTERS.map(type=>(
          <button key={type} type="button" aria-pressed={filter===type} onClick={()=>onFilter(type)}>
            {EVENT_LABELS[type][ru?0:1]}
            <span>{type==="all"?events.length:events.filter(e=>e.category===type).length}</span>
          </button>
        ))}
      </div>
      {loading?(
        <div className="veto-world-events__empty" role="status">{ru?"Загружаем официальные наблюдения NASA и USGS…":"Loading NASA and USGS observations…"}</div>
      ):filtered.length===0?(
        <div className="veto-world-events__empty" role="status">
          {failed?(ru?"Источники не ответили. Неподтверждённые точки не показываются.":"Feeds did not respond. No unverified points are shown."):
            (ru?"За выбранный период подходящих наблюдений нет.":"No qualifying observations in the current window.")}
        </div>
      ):(
        <div className="veto-world-events__layout">
          <div className="veto-world-events__list" aria-label={ru?"Список наблюдений":"Observation list"}>
            {filtered.slice(0,25).map(event=>(
              <article key={event.id} className="veto-world-events__event" data-active={selectedEvent?.id===event.id}>
                <button type="button" onClick={()=>onSelect(event)} aria-pressed={selectedEvent?.id===event.id}
                  title={ru?"Найти на глобусе":"Locate on globe"}>
                  <span className="veto-world-events__dot" style={{backgroundColor:EVENT_COLORS[event.category]}} aria-hidden="true"/>
                  <span className="veto-world-events__event-copy">
                    <strong>{event.title}</strong>
                    <small>{event.source} · {observedUtc(event.observedAt,ru)}
                      {event.magnitude!==null?" · M"+event.magnitude.toFixed(1):""}</small>
                  </span>
                  <Compass size={16} aria-hidden="true"/>
                </button>
              </article>
            ))}
            {filtered.length>25?<p className="veto-world-events__more">
              {(ru?"Последние 25 из ":"Newest 25 of ")+filtered.length+
                (ru?" · остальные видны на глобусе.":" · others remain on the globe.")}
            </p>:null}
          </div>
          <div className="veto-world-events__detail">
            {selectedEvent?(
              <>
                <span className="veto-world-events__eyebrow">{EVENT_LABELS[selectedEvent.category][ru?0:1]} · {selectedEvent.source}</span>
                <strong>{selectedEvent.title}</strong>
                <div className="veto-world-events__meta">
                  <span>{ru?"Наблюдалось":"Observed"}: {observedUtc(selectedEvent.observedAt,ru)}</span>
                  <span>{selectedEvent.latitude.toFixed(2)}°, {selectedEvent.longitude.toFixed(2)}°</span>
                </div>
                <a href={selectedEvent.sourceUrl} target="_blank" rel="noopener noreferrer">
                  {ru?"Официальный источник":"Official source"} <ArrowUpRight size={16} aria-hidden="true"/>
                </a>
                <div className="veto-world-events__hypothesis">
                  <span>{ru?"ГИПОТЕЗА ДЛЯ ИССЛЕДОВАНИЯ · НЕ ПРОГНОЗ":"RESEARCH LENS · NOT A FORECAST"}</span>
                  <p>{eventMarketResearchLens(selectedEvent.category,ru)}</p>
                  <small>{ru?"Причинная связь и движение цены не измерены. Для торгового решения требуются независимые рыночные доказательства и Risk Gate.":"No measured price impact or causal link. Trading requires independent market evidence and Risk Gate checks."}</small>
                </div>
              </>
            ):(
              <div className="veto-world-events__prompt">
                <Compass size={24} aria-hidden="true"/>
                <strong>{ru?"Выберите наблюдение":"Select an observation"}</strong>
                <p>{ru?"Нажмите на событие, чтобы повернуть Землю и изучить первоисточник.":"Select an event to rotate Earth and inspect its official source."}</p>
              </div>
            )}
          </div>
        </div>
      )}
      <p className="veto-world-events__boundary">
        {ru?"Подключены только NASA EONET и USGS. Геополитические новости, потоки капитала и доказанные корреляции с ценами пока не подключены."
          :"Only NASA EONET and USGS are connected. Geopolitical reporting, capital flows and validated market correlations are not yet connected."}
      </p>
    </section>
  );
}
