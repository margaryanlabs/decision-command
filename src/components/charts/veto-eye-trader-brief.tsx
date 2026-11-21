import {useMemo,useState} from "react";
import {Activity,ArrowUpRight,CalendarClock,ExternalLink,Filter,Landmark,ShieldCheck} from "lucide-react";
import type {EyeLiveContext} from "@/domain/eye-lite-context";
import type {EyeMarketLoadState,EyeMarketReport,EyeMarketSymbol} from "@/domain/eye-lite-market";
import {eyeMarketObservationLabel,eyeMarketObservationState,eyePrice,eyeUsdCompact} from "@/domain/eye-lite-market";
import {classifyEyePriority,priorityName,priorityTagName,eyePriorityReason,type EyePriority} from "@/domain/eye-lite-priority";
import {chartLinkForMarketContext} from "@/domain/veto-charts-v74-market-links";
import {localizedPublicHref} from "@/lib/veto-charts-public-seo";

type FilterValue="PRIORITY"|"ALL"|EyePriority;
const initialStoryCount = 3;
const clock=(date:number,ru:boolean)=>new Date(date).toLocaleString(ru?"ru-RU":"en-GB",
 {timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})+" UTC";
const pct=(v:number)=>Number.isFinite(v)?(v>=0?"+":"")+(v*100).toFixed(4)+"%":"—";

export function VetoEyeTraderBrief({ru,data,market,marketState,selectedMarket,onSelectMarket,onInspect,snapshotState}:{
 ru:boolean;data:EyeLiveContext;market:EyeMarketReport;
 marketState:EyeMarketLoadState;
 snapshotState?: "loading"|"ready"|"stale"|"error";
 selectedMarket:EyeMarketSymbol;onSelectMarket:(symbol:EyeMarketSymbol)=>void;
 onInspect:(id:string)=>void;
}){
 const [filter,setFilter]=useState<FilterValue>("PRIORITY");
 const [showAll,setShowAll]=useState(false);
 const articles=useMemo(()=>data.news.map(x=>classifyEyePriority(x,data.asOf||Date.now()))
   .sort((a,b)=>b.relevance-a.relevance||b.article.publishedAt-a.article.publishedAt),[data.news,data.asOf]);
 const filtered=articles.filter(x=>filter==="PRIORITY"
   ? (x.level==="FOCUS"||x.level==="WATCH") : filter==="ALL"||x.level===filter);
 const current=market.markets.find(x=>x.symbol===selectedMarket);
 const observationState=eyeMarketObservationState(market,marketState,Date.now());
 const comparisonHref=current&&chartLinkForMarketContext(current.symbol,"1h","changes");
 const availableSymbols=market.markets.length?Array.from(new Set([...(current?[selectedMarket]:[]),...market.markets.slice(0,8).map(x=>x.symbol)])).slice(0,8):[];
 const highlighted=articles.filter(x=>x.level==="FOCUS").length;
 const topicCounts=["MACRO","CRYPTO","GEOPOLITICS","ENERGY","EQUITIES"].map(topic=>({
   topic,count:articles.filter(x=>x.article.topic===topic).length
 })).filter(x=>x.count>0).sort((a,b)=>b.count-a.count).slice(0,3);
 return <section className="vel-trader-brief" id="eye-lite-priority" aria-label={ru?"Приоритетные события для трейдера":"Trader event priorities"}>
   <header className="vel-trader-heading">
     <div><span className="vel-trader-kicker"><span className="vel-trader-live-dot"/> VETO / {ru?"РЫНОЧНЫЙ КОНТЕКСТ":"MARKET CONTEXT"}</span>
       <h2>{ru?"Что важно проверить":"What deserves attention"}</h2>
       <p>{ru?"Сначала первоисточник и время. Затем — котировки, ликвидность и реакция рынка.":"Original source and timing first. Then price, liquidity and market response."}</p>
     </div>
     <span className="vel-trader-sample"><ShieldCheck size={13}/>
       {ru?"Приоритет по тематике, не торговый сигнал":"Editorial relevance, not a trade signal"}</span>
   </header>
   <div className="vel-trader-grid">
     <div className="vel-trader-news">
       <div className="vel-trader-sectionhead">
         <span><Landmark size={15}/>{ru?"События для наблюдения":"Events to watch"}</span>
         <span>{snapshotState === "stale" ? (ru ? "Снимок устарел" : "Stale snapshot") :
            (ru ? "Публикаций: " : "Publications: ") + articles.length}</span>
       </div>
       <div className="vel-trader-filters" role="group" aria-label={ru?"Фильтр важности":"Priority filter"}>
         {(["PRIORITY","ALL","FOCUS","WATCH","CONTEXT"] as FilterValue[]).map(f=><button type="button" key={f}
           aria-pressed={filter===f} onClick={()=>{setFilter(f);setShowAll(false);}}>
           {f==="PRIORITY"?(ru?"Приоритет":"Priority"):
             f==="ALL"?(ru?"Все":"All"):priorityName(f,ru)}
           <span>{f==="PRIORITY"?articles.filter(x=>x.level!=="CONTEXT").length:
             f==="ALL"?articles.length:articles.filter(x=>x.level===f).length}</span>
         </button>)}
       </div>
       <div className="vel-trader-items">
         {filtered.slice(0,showAll?filtered.length:initialStoryCount).map(({article,level,tag,official,reasons})=>
           <article className="vel-trader-story" data-level={level} key={article.id}>
             <div className="vel-trader-tags">
               <span className="vel-tier" data-tier={level}>{priorityName(level,ru)}</span>
               <span className="vel-topic-tag" data-topic={tag}>{priorityTagName(tag,ru)}</span>
               {official?<span className="vel-official-tag">{ru?"Официальный":"Official"}</span>:null}
             </div>
             <button type="button" className="vel-story-open" onClick={()=>onInspect(article.id)}
               title={ru?"Открыть полный контекст":"Inspect full context"}>
               <strong lang={article.language==="Russian"?"ru":"en"}>{article.title}</strong>
               <ArrowUpRight size={15}/>
             </button>
             <div className="vel-trader-explain" aria-label={ru?"Основания редакционного отбора":"Editorial selection reasons"}>
               <span>{ru?"Основания":"Why shown"}:</span>
               {reasons.filter(reason=>reason!=="PUBLISHER_HEADLINE").slice(0,3).map(reason=>
                 <small key={reason}>{eyePriorityReason(reason,ru)}</small>)}
             </div>
             <div className="vel-trader-meta"><span>{article.source}</span>
               <time dateTime={new Date(article.publishedAt).toISOString()}>{clock(article.publishedAt,ru)}</time>
               {article.assets.length?<small>{article.assets.join(" · ")}</small>:null}
               {article.url.startsWith("https://")?<a href={article.url} target="_blank" rel="noopener noreferrer"
                 aria-label={ru?"Первоисточник новости":"Original article source"}>
                 {ru?"Источник":"Source"} <ExternalLink size={12}/></a>:null}
             </div>
           </article>)}
         {filtered.length>initialStoryCount?<button type="button" className="vel-trader-more"
           aria-expanded={showAll} onClick={()=>setShowAll(value=>!value)}>
           {showAll?(ru?"Свернуть список":"Show fewer"):
             (ru?"Показать ещё "+(filtered.length-initialStoryCount)+" событий":"Show "+(filtered.length-initialStoryCount)+" more events")}
         </button>:null}
         {!filtered.length?<div className="vel-trader-empty">
           {articles.length?(filter==="PRIORITY"
             ? (ru?"Важных тем для проверки пока нет. Другие публикации доступны через «Все»."
               :"No priority topics to verify now. Other headlines remain under All.")
             : (ru?"В этой категории событий нет.":"No events in this priority group.")):
             (ru?"Ожидаем проверенные новости от источников.":"Waiting for verified source headlines.")}
           <button type="button" onClick={()=>setFilter("ALL")}>{ru?"Показать все":"Show all"}</button></div>:null}
       </div>
       <footer className="vel-trader-disclosure">{ru?
         "Теги отражают тему заголовка и тип источника, а не степень доказанного влияния на цену.":
         "Tags classify headlines and sources, not proven market impact."}</footer>
     </div>
     <div className="vel-trader-metrics">
       <div className="vel-trader-sectionhead">
         <span><Activity size={15}/>{ru?"Рыночная проверка":"Market verification"}</span>
         <span>Hyperliquid</span>
       </div>
       <div className="vel-trader-symbols" role="group" aria-label={ru?"Выбранный актив":"Selected asset"}>
         {!availableSymbols.length?<div className="vel-trader-unavailable" role="status">
           {eyeMarketObservationLabel(observationState,ru)}
         </div>:null}
         {availableSymbols.map(symbol=><button key={symbol}
            type="button" aria-pressed={symbol===selectedMarket} onClick={()=>onSelectMarket(symbol)}>{symbol}</button>)}
       </div>
       <div className="vel-trader-quote">
         <span>{selectedMarket} · {ru?"Маркировочная цена":"Mark price"}</span>
         <strong>{current?"$"+eyePrice(current.markPx,ru):"—"}</strong>
         {current&&<small role="status">
           {eyeMarketObservationLabel(observationState,ru)}{" · "}
           <time dateTime={new Date(current.priceObservedAt).toISOString()}>{clock(current.priceObservedAt,ru)}</time>
         </small>}
         <small>{ru?"Изменение за 24 ч":"24h change"}:
           <b data-trend={current?(current.change24hPct>=0?"up":"down"):"none"}>{current?(current.change24hPct>=0?"+":"")+current.change24hPct.toFixed(2)+"%":"—"}</b>
         </small>
       </div>
       <div className="vel-trader-metric-grid">
         <div><span>{ru?"Реализ. волатильность · 24 ч":"Realized volatility · 24h"}</span>
           <strong>{current?.realizedVol24hPct!=null?current.realizedVol24hPct.toFixed(2)+"%":"—"}</strong>
           <small>{current?.volObservedAt!=null?
             <time dateTime={new Date(current.volObservedAt).toISOString()}>{clock(current.volObservedAt,ru)}</time>:
             (ru?"Нужна полная серия свечей 1 ч":"Requires a full series of 1h closes")}</small></div>
         <div><span>{ru?"Объём · 24 ч":"Volume · 24h"}</span>
           <strong>{current?eyeUsdCompact(current.volume24hUsd,ru):"—"}</strong><small>Hyperliquid</small></div>
         <div><span>{ru?"Открытый интерес":"Open interest"}</span>
           <strong>{current?eyeUsdCompact(current.openInterestUsd,ru):"—"}</strong><small>Hyperliquid</small></div>
         <div><span>Funding</span><strong>{current?pct(current.fundingRate):"—"}</strong>
           <small>{ru?"Значение из снимка":"Rate in this snapshot"}</small></div>
       </div>
       {comparisonHref&&<div className="vel-trader-compare">
         <a className="vi-action" href={localizedPublicHref(comparisonHref,ru?"ru":"en")}>
           {ru?"Сравнить в Charts":"Compare in Charts"}
           <ArrowUpRight size={15} aria-hidden="true"/>
         </a>
         <span>{current.symbol} · Hyperliquid {ru?"перпетуал":"perpetual"} · 1H</span>
       </div>}
       <div className="vel-trader-what">
         <strong><Filter size={13}/>{ru?"Как использовать эти данные":"How to read this"}</strong>
         <p>{ru?"Сопоставьте время новости с фактической ценой. Волатильность, объём и funding описывают рынок, но не доказывают причину движения.":
           "Compare release timing with observed price. Volatility, volume and funding describe conditions, not event causality."}</p>
       </div>
       <div className="vel-trader-topics">
         <span><CalendarClock size={13}/>{ru?"Темы в полученной выборке":"Topics in retrieved sample"}</span>
         <div>{topicCounts.map(x=><span key={x.topic} data-topic={x.topic}>{x.topic} <b>{x.count}</b></span>)}</div>
       </div>
     </div>
   </div>
 </section>;
}
