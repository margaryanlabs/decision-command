import { useEffect, useRef, useState } from "react";
import { Activity, ArrowUpRight, Compass, Radar, RefreshCw, TrendingUp } from "lucide-react";
import { getMeasuredWorldReaction } from "./world-reaction.functions";
import { eyeObservedContrast, type EyeMarketReaction, type EyeSpotSymbol } from "@/domain/eye-event-research";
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
  ru,events,feeds,refreshing,onRefresh,filter,onFilter,selectedEvent,onSelect,worldOnly=false,
}:{
  ru:boolean;events:readonly WorldEvent[];feeds:readonly WorldFeedStatus[];
  refreshing:boolean;onRefresh:()=>void;
  filter:EventCategoryFilter;onFilter:(value:EventCategoryFilter)=>void;
  selectedEvent:WorldEvent|null;onSelect:(value:WorldEvent)=>void;worldOnly?:boolean;
}){
  const [reaction,setReaction]=useState<EyeMarketReaction|null>(null);
  const [symbol,setSymbol]=useState<EyeSpotSymbol>("BTCUSDT");
  const [measuring,setMeasuring]=useState(false);
  const [unverified,setUnverified]=useState(false);
  const requested=useRef<string|null>(null);
  useEffect(()=>{
    requested.current=null;
    setReaction(null);
    setUnverified(false);
    setMeasuring(false);
  },[selectedEvent?.id,symbol]);
  const measure=async()=>{
    if(!selectedEvent || measuring)return;
    const id=selectedEvent.id;
    const requestKey=id+"|"+symbol;
    requested.current=requestKey;setMeasuring(true);setUnverified(false);
    try{
      const result=await getMeasuredWorldReaction({data:{eventId:id,symbol}});
      if(requested.current===requestKey){
        if(result)setReaction(result);
        else setUnverified(true);
      }
    }catch{
      if(requested.current===requestKey)setUnverified(true);
    }finally{
      if(requested.current===requestKey)setMeasuring(false);
    }
  };
  const contrast=reaction?eyeObservedContrast(reaction):null;
  const filtered=events.filter(e=>filter==="all" || e.category===filter);
  const loading=feeds.every(f=>f.state==="loading");
  const failed=feeds.every(f=>f.state==="error");
  const degraded=feeds.some(f=>f.state==="error");
  const lastCheckedAt=Math.max(0,...feeds.map(f=>f.fetchedAt??0));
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
          {lastCheckedAt>0?<small>{ru?"Последняя проверка: ":"Last source check: "}{observedUtc(lastCheckedAt,ru)}</small>:null}
          <button className="veto-world-events__reload" type="button" disabled={refreshing}
            onClick={onRefresh} aria-label={ru?"Обновить NASA и USGS":"Refresh NASA and USGS"}>
            <RefreshCw size={14} className={refreshing?"animate-spin":undefined} aria-hidden="true"/>
            {refreshing?(ru?"Обновляем…":"Refreshing…"):(ru?"Обновить источники":"Refresh sources")}
          </button>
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
                  <small>{ru?"Экономическая зависимость не доказана. Даже измеренное движение цены после события не означает причинности или торгового разрешения.":"A measured price movement after an event never proves causality or grants trading permission."}</small>
                </div>
                {!worldOnly ? <div className="veto-world-events__impact" id="veto-eye-market-impact" role="region" aria-label={ru?"Измеренные рыночные реакции":"Measured market reaction"}>
                  <span><Activity size={15} aria-hidden="true"/> MARKET IMPACT EXPLORER · {symbol==="BTCUSDT"?"BTC/USDT":"ETH/USDT"}</span>
                  <p>{ru
                    ?"Проверим цену выбранного актива после времени, когда источник зарегистрировал событие. Это не проверка причинности."
                    :"Compare observed exchange prices after the official observation timestamp. This is not a causality test."}</p>
                  <div className="veto-world-events__asset-tabs" role="group" aria-label={ru?"Выбор рынка":"Select market"}>
                    {(["BTCUSDT","ETHUSDT"] as const).map(next=>(
                      <button key={next} type="button" aria-pressed={symbol===next}
                        onClick={()=>setSymbol(next)}>
                        {next==="BTCUSDT"?"BTC / USDT":"ETH / USDT"}
                      </button>
                    ))}
                  </div>
                  {unverified?<small role="status">{ru?"Не удалось заново проверить событие или получить котировки. Значения не подставляются.":"Official event verification or historical quotes unavailable. No values invented."}</small>:null}
                  {reaction ? (
                    <div className="veto-world-events__impact-grid" role="list">
                      {reaction.rows.map(row=>(
                        <div key={row.windowMinutes} role="listitem" data-status={row.status}>
                          <small>{row.windowMinutes===15?"15 MIN":row.windowMinutes===60?"1 HOUR":"24 HOURS"}</small>
                          {row.status==="OBSERVED"&&row.changePct!==null?(
                            <>
                              <strong data-direction={row.changePct>=0?"up":"down"}>{row.changePct>=0?"+":""}{row.changePct.toFixed(2)}%</strong>
                              <small>{ru?"Проверенные свечи":"Observed candles"}</small>
                              {row.startPrice!==null && row.endPrice!==null &&
                               row.firstCandleAt!==null && row.lastCandleAt!==null ? (
                                <div className="veto-world-events__impact-evidence">
                                  <span>{ru?"Старт":"Start"} · {observedUtc(row.firstCandleAt,ru)}</span>
                                  <b>${row.startPrice.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})}</b>
                                  <span>{ru?"Конец":"End"} · {observedUtc(row.lastCandleAt,ru)}</span>
                                  <b>${row.endPrice.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})}</b>
                                </div>
                              ) : null}
                            </>
                          ):(
                            <><strong>—</strong><small>{ru?"Не измерено":"Not measured"}</small></>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {reaction ? (
                    <div className="veto-world-events__contrast" role="group" aria-label={ru?"Сравнение цены за час до и после":"Pre/post observed return comparison"}>
                      <span>{ru?"ДО / ПОСЛЕ НАБЛЮДЕНИЯ · РЕАЛЬНЫЕ СВЕЧИ":"BEFORE / AFTER OBSERVATION · SPOT CANDLES"}</span>
                      {contrast ? (
                        <>
                          {([
                            {name:ru?"Час до (−60 → 0)":"Hour before (−60 → 0)",value:contrast.beforePct},
                            {name:ru?"Час после (0 → +60)":"Hour after (0 → +60)",value:contrast.afterPct},
                          ] as const).map((sample,index)=>(
                            <div className="veto-world-events__contrast-row" key={index}>
                              <small>{sample.name}</small>
                              <div className="veto-world-events__contrast-track" aria-hidden="true">
                                <i className="veto-world-events__contrast-zero"/>
                                <i className="veto-world-events__contrast-fill" data-direction={sample.value>=0?"up":"down"}
                                  style={{
                                    left:(sample.value>=0?50:50-50*Math.abs(sample.value)/contrast.axisPct)+"%",
                                    width:(50*Math.abs(sample.value)/contrast.axisPct)+"%",
                                  }}/>
                              </div>
                              <strong data-direction={sample.value>=0?"up":"down"}>
                                {sample.value>=0?"+":""}{sample.value.toFixed(2)}%
                              </strong>
                            </div>
                          ))}
                          <small>{ru
                            ?"Оба окна используют один рынок и сопоставимую длительность. Это описание цены, не оценка влияния события."
                            :"Equal-length windows on the same exchange. This is descriptive price context, not event attribution."}</small>
                        </>
                      ):(
                        <small>{ru
                          ?"Сравнение недоступно: для одного из часовых окон нет проверенных свечей."
                          :"Comparison unavailable: at least one hour lacks validated candle prices."}</small>
                      )}
                    </div>
                  ) : null}
                  {reaction ? (
                    <div className="veto-world-events__baseline" role="group"
                      aria-label={ru?"Контекст цены до события":"Pre-observation price context"}
                      data-status={reaction.baseline60m.status}>
                      <div className="veto-world-events__baseline-head">
                        <span>{ru?"ЗА 1 ЧАС ДО НАБЛЮДЕНИЯ":"1 HOUR BEFORE OBSERVATION"}</span>
                        <small>{ru?"Сравни с 1H после":"Compare with 1H after"}</small>
                      </div>
                      {reaction.baseline60m.status==="OBSERVED" && reaction.baseline60m.changePct!==null ? (
                        <>
                          <strong data-direction={reaction.baseline60m.changePct>=0?"up":"down"}>
                            {reaction.baseline60m.changePct>=0?"+":""}{reaction.baseline60m.changePct.toFixed(2)}%
                          </strong>
                          {reaction.baseline60m.startPrice!==null &&
                           reaction.baseline60m.endPrice!==null &&
                           reaction.baseline60m.firstCandleAt!==null &&
                           reaction.baseline60m.lastCandleAt!==null ? (
                            <div className="veto-world-events__baseline-audit">
                              <span>{observedUtc(reaction.baseline60m.firstCandleAt,ru)} ·
                                ${reaction.baseline60m.startPrice.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})}</span>
                              <span><ArrowUpRight size={12} aria-hidden="true"/>
                                {observedUtc(reaction.baseline60m.lastCandleAt,ru)} ·
                                ${reaction.baseline60m.endPrice.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})}</span>
                            </div>
                          ) : null}
                        </>
                      ) : <p>{ru?"Не измерено — предыдущая цена недоступна.":"Not measured — preceding price unavailable."}</p>}
                      <p>{ru
                        ?"Движение до события могло начаться независимо от него. Сравнение окон не доказывает причинность."
                        :"Movement may have started before the observation. Before/after returns cannot prove causation."}</p>
                    </div>
                  ) : null}
                  <button type="button" disabled={measuring} onClick={()=>{void measure();}}>
                    <TrendingUp size={16} aria-hidden="true"/>
                    {measuring?(ru?"Проверяем источник и цены…":"Verifying source & prices…"):
                      (symbol==="BTCUSDT"?"BTC":"ETH")+(ru?" · до 1ч / после 15м, 1ч, 24ч":" · pre 1h / post 15m, 1h, 24h")}
                  </button>
                  {reaction ? (
                    <div className="veto-world-events__reaction-audit">
                      <span>{ru?"ПРОВЕРКА ИСТОЧНИКА":"EVIDENCE CHAIN"} · {reaction.exchange}</span>
                      <small>{ru?"Время события":"Event timestamp"}: {observedUtc(reaction.observedAt,ru)}</small>
                      <small>{ru?"Проверенный ID":"Verified source ID"}: {reaction.eventId}</small>
                    </div>
                  ) : null}
                  <small>{ru
                    ?"Показано изменение выбранной цены ПОСЛЕ времени наблюдения, а не экономический эффект события. Только Binance Spot; недоступные свечи не заменяются оценками."
                    :"These are spot-price movements AFTER the observation timestamp, not proven economic effects. Binance Spot only; missing candles are never estimated."}</small>
                </div> : null}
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
