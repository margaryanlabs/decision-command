import {useEffect,useMemo,useState} from "react";
import {fetchCandles} from "@/data/market/market-intelligence";
import {Activity,ArrowUpRight,CalendarClock,ExternalLink,Filter,Landmark,ShieldCheck} from "lucide-react";
import type {EyeLiveContext} from "@/domain/eye-lite-context";
import type {EyeMarketReport,EyeMarketSymbol} from "@/domain/eye-lite-market";
import {eyePrice,eyeUsdCompact} from "@/domain/eye-lite-market";
import {classifyEyePriority,priorityName,priorityTagName,eyePriorityReason,type EyePriority} from "@/domain/eye-lite-priority";

type FilterValue="ALL"|EyePriority;
const clock=(date:number,ru:boolean)=>new Date(date).toLocaleString(ru?"ru-RU":"en-GB",
 {timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})+" UTC";
const pct=(v:number)=>Number.isFinite(v)?(v>=0?"+":"")+(v*100).toFixed(4)+"%":"—";

const reactionWindows = [5, 30, 60] as const;
const fiveMinutes = 5 * 60_000;

function EyeEventReaction({publishedAt,symbol,ru}:{
 publishedAt:number;symbol:EyeMarketSymbol;ru:boolean;
}){
 const [reaction,setReaction]=useState<{
   status:"loading"|"ready"|"unavailable";
   changes:Array<number|null>;
 }>({status:"loading",changes:[]});
 useEffect(()=>{
   const now=Date.now();
   const base=Math.floor(publishedAt/fiveMinutes)*fiveMinutes-1;
   const limit=Math.ceil((now-base)/fiveMinutes)+2;
   if(!Number.isFinite(base)||base>=now||limit>500){
     setReaction({status:"unavailable",changes:[]});
     return;
   }
   const controller=new AbortController();
   const timer=window.setTimeout(()=>controller.abort("timeout"),6500);
   let active=true;
   setReaction({status:"loading",changes:[]});
   void fetchCandles(symbol,"5m",Math.max(2,limit),controller.signal).then(rows=>{
     if(!active)return;
     const closes=new Map(rows.filter(row=>row.closeTime<now).map(row=>[row.closeTime,row.close]));
     const prior=closes.get(base);
     const changes=reactionWindows.map(minutes=>{
       if(!prior)return null;
       const steps=minutes/5;
       for(let step=1;step<=steps;step++)if(!closes.has(base+step*fiveMinutes))return null;
       const later=closes.get(base+steps*fiveMinutes);
       return later===undefined?null:(later/prior-1)*100;
     });
     setReaction({status:changes.some(value=>value!==null)?"ready":"unavailable",changes});
   }).catch(()=>{if(active)setReaction({status:"unavailable",changes:[]});})
     .finally(()=>window.clearTimeout(timer));
   return()=>{active=false;window.clearTimeout(timer);controller.abort();};
 },[publishedAt,symbol]);
 return <div className="vel-event-reaction" role="status">
   <strong>{symbol} · {ru?"движение цены рядом с публикацией":"price around publication"}</strong>
   {reaction.status==="loading"?<p>{ru?"Проверяем закрытые свечи…":"Checking closed candles…"}</p>
    :reaction.status==="unavailable"?<p>{ru?"Для этого времени нет полной последовательности закрытых свечей.":"No continuous closed-candle sample for this time."}</p>
    :<dl>{reactionWindows.map((minutes,index)=>{
      const value=reaction.changes[index];
      return <div key={minutes}><dt>+{minutes}{ru?"м":"m"}</dt>
        <dd>{value==null?"—":(value>0?"+":"")+value.toFixed(2)+"%"}</dd></div>;
    })}</dl>}
   <small>{ru?"Hyperliquid · 5м · от последнего закрытия перед публикацией. Причинная связь не установлена.":"Hyperliquid · 5m · from the last close before publication. Causality is unverified."}</small>
 </div>;
}

export function VetoEyeTraderBrief({ru,data,market,newsState,selectedMarket,onSelectMarket,onInspect}:{
 ru:boolean;data:EyeLiveContext;market:EyeMarketReport;newsState:"loading"|"ready"|"error";
 selectedMarket:EyeMarketSymbol;onSelectMarket:(symbol:EyeMarketSymbol)=>void;
 onInspect:(id:string)=>void;
}){
 const [filter,setFilter]=useState<FilterValue>("ALL");
 const [showAll,setShowAll]=useState(false);
 const [reactionId,setReactionId]=useState<string|null>(null);
 const articles=useMemo(()=>data.news.map(x=>classifyEyePriority(x,data.asOf||Date.now()))
   .sort((a,b)=>b.relevance-a.relevance||b.article.publishedAt-a.article.publishedAt),[data.news,data.asOf]);
 const filtered=articles.filter(x=>filter==="ALL"||x.level===filter);
 const current=market.markets.find(x=>x.symbol===selectedMarket);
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
         <span>{ru?"Публикаций":"Publications"}: {articles.length}</span>
       </div>
       <div className="vel-trader-filters" role="group" aria-label={ru?"Фильтр важности":"Priority filter"}>
         {(["ALL","FOCUS","WATCH","CONTEXT"] as FilterValue[]).map(f=><button type="button" key={f}
           aria-pressed={filter===f} onClick={()=>{setFilter(f);setShowAll(false);}}>
           {f==="ALL"?(ru?"Все":"All"):priorityName(f,ru)}
           <span>{f==="ALL"?articles.length:articles.filter(x=>x.level===f).length}</span>
         </button>)}
       </div>
       <div className="vel-trader-items">
         {filtered.slice(0,showAll?filtered.length:3).map(({article,level,tag,official,reasons})=>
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
             <button type="button" className="vel-story-reaction-trigger"
               aria-expanded={reactionId===article.id}
               onClick={()=>setReactionId(previous=>previous===article.id?null:article.id)}>
               {ru?"Проверить движение цены":"Check price movement"}
             </button>
             {reactionId===article.id&&<EyeEventReaction publishedAt={article.publishedAt} symbol={selectedMarket} ru={ru}/>}
           </article>)}
         {filtered.length>3?<button type="button" className="vel-trader-more"
           aria-expanded={showAll} onClick={()=>setShowAll(value=>!value)}>
           {showAll?(ru?"Свернуть список":"Show fewer"):
             (ru?"Показать ещё "+(filtered.length-3)+" событий":"Show "+(filtered.length-3)+" more events")}
         </button>:null}
         {!filtered.length?<div className="vel-trader-empty">
           {articles.length?(ru?"В этой категории событий нет.":"No events in this priority group."):
             newsState==="loading"?(ru?"Загружаем публикации…":"Loading publications…")
             :newsState==="error"||data.sources.news==="UNAVAILABLE"?(ru?"Новостные источники недоступны.":"News sources are unavailable.")
             :(ru?"Свежих публикаций пока нет.":"No recent publications.")}
           {articles.length>0&&<button type="button" onClick={()=>setFilter("ALL")}>{ru?"Показать все":"Show all"}</button>}</div>:null}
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
           {ru?"Реальные котировки временно недоступны.":"Observed market quotes are unavailable."}
         </div>:null}
         {availableSymbols.map(symbol=><button key={symbol}
            type="button" aria-pressed={symbol===selectedMarket} onClick={()=>onSelectMarket(symbol)}>{symbol}</button>)}
       </div>
       <div className="vel-trader-quote">
         <span>{selectedMarket} · {ru?"Наблюдаемые показатели":"Observed metrics"}</span>
         <strong>{current?"$"+eyePrice(current.markPx,ru):"—"}</strong>
         <small>{ru?"Изменение за 24 ч":"24h change"}:
           <b data-trend={current?(current.change24hPct>=0?"up":"down"):"none"}>{current?(current.change24hPct>=0?"+":"")+current.change24hPct.toFixed(2)+"%":"—"}</b>
         </small>
       </div>
       <div className="vel-trader-metric-grid">
         <div><span>{ru?"Реализ. волатильность · 24 ч":"Realized volatility · 24h"}</span>
           <strong>{current?.realizedVol24hPct!=null?current.realizedVol24hPct.toFixed(2)+"%":"—"}</strong>
           <small>{ru?"Закрытые свечи 1 ч":"Closed 1h candles"}</small></div>
         <div><span>{ru?"Объём · 24 ч":"Volume · 24h"}</span>
           <strong>{current?eyeUsdCompact(current.volume24hUsd,ru):"—"}</strong><small>Hyperliquid</small></div>
         <div><span>{ru?"Открытый интерес":"Open interest"}</span>
           <strong>{current?eyeUsdCompact(current.openInterestUsd,ru):"—"}</strong><small>Hyperliquid</small></div>
         <div><span>Funding</span><strong>{current?pct(current.fundingRate):"—"}</strong>
           <small>{ru?"Текущее значение источника":"Current source value"}</small></div>
       </div>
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
