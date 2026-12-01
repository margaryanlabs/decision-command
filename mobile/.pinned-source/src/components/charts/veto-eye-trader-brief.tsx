import {useMemo,useState} from "react";
import {Activity,ArrowUpRight,CalendarClock,ExternalLink,Filter,Landmark,ShieldCheck} from "lucide-react";
import type {EyeLiveContext} from "@/domain/eye-lite-context";
import type {EyeMarketLoadState,EyeMarketReport,EyeMarketSymbol} from "@/domain/eye-lite-market";
import {eyeMarketObservationLabel,eyeMarketObservationState,eyePrice,eyeUsdCompact} from "@/domain/eye-lite-market";
import {classifyEyePriority,priorityTagName,eyePriorityReason,type EyePriority} from "@/domain/eye-lite-priority";
import {chartLinkForMarketContext} from "@/domain/veto-charts-v74-market-links";
import {localizedPublicHref} from "@/lib/veto-charts-public-seo";
import {useOptionalI18n, type Locale} from "@/lib/i18n";
import {EYE_TRADER_COPY} from "@/lib/veto-eye-trader-copy";

type FilterValue="PRIORITY"|"ALL"|EyePriority;
const initialStoryCount = 3;
const clock=(date:number,locale:Locale)=>new Date(date).toLocaleString(locale,
 {timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})+" UTC";
const pct=(v:number)=>Number.isFinite(v)?(v>=0?"+":"")+(v*100).toFixed(4)+"%":"—";

export function VetoEyeTraderBrief({ru,data,market,marketState,selectedMarket,onSelectMarket,onInspect,snapshotState}:{
 ru:boolean;data:EyeLiveContext;market:EyeMarketReport;
 marketState:EyeMarketLoadState;
 snapshotState?: "loading"|"ready"|"stale"|"error";
 selectedMarket:EyeMarketSymbol;onSelectMarket:(symbol:EyeMarketSymbol)=>void;
 onInspect:(id:string)=>void;
}){
 const locale=useOptionalI18n()?.locale??(ru?"ru":"en");
 const copy=EYE_TRADER_COPY[locale];
 const priorityLabel=(level:EyePriority)=>level==="FOCUS"?copy.focus:level==="WATCH"?copy.watch:copy.other;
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
 return <section className="vel-trader-brief" id="eye-lite-priority" aria-label={copy.region}>
   <header className="vel-trader-heading">
     <div><span className="vel-trader-kicker"><span className="vel-trader-live-dot"/> VETO / {copy.context}</span>
       <h2>{copy.title}</h2>
       <p>{copy.intro}</p>
     </div>
     <span className="vel-trader-sample"><ShieldCheck size={13}/>
       {copy.disclosure}</span>
   </header>
   <div className="vel-trader-grid">
     <div className="vel-trader-news">
       <div className="vel-trader-sectionhead">
         <span><Landmark size={15}/>{copy.events}</span>
         <span>{snapshotState==="stale"?copy.stale:`${copy.publications}: ${articles.length}`}</span>
       </div>
       <div className="vel-trader-filters" role="group" aria-label={copy.filter}>
         {(["PRIORITY","ALL","FOCUS","WATCH","CONTEXT"] as FilterValue[]).map(f=><button type="button" key={f}
           aria-pressed={filter===f} onClick={()=>{setFilter(f);setShowAll(false);}}>
           {f==="PRIORITY"?copy.priority:f==="ALL"?copy.all:priorityLabel(f)}
           <span>{f==="PRIORITY"?articles.filter(x=>x.level!=="CONTEXT").length:
             f==="ALL"?articles.length:articles.filter(x=>x.level===f).length}</span>
         </button>)}
       </div>
       <div className="vel-trader-items">
         {filtered.slice(0,showAll?filtered.length:initialStoryCount).map(({article,level,tag,official,reasons})=>
           <article className="vel-trader-story" data-level={level} key={article.id}>
             <div className="vel-trader-tags">
               <span className="vel-tier" data-tier={level}>{priorityLabel(level)}</span>
               <span className="vel-topic-tag" data-topic={tag}>{priorityTagName(tag,ru)}</span>
               {official?<span className="vel-official-tag">{copy.official}</span>:null}
             </div>
             <button type="button" className="vel-story-open" onClick={()=>onInspect(article.id)}
               title={copy.inspect}>
               <strong lang={article.language==="Russian"?"ru":"en"}>{article.title}</strong>
               <ArrowUpRight size={15}/>
             </button>
             <div className="vel-trader-explain" aria-label={copy.why}>
               <span>{copy.why}:</span>
               {reasons.filter(reason=>reason!=="PUBLISHER_HEADLINE").slice(0,3).map(reason=>
                 <small key={reason}>{eyePriorityReason(reason,ru)}</small>)}
             </div>
             <div className="vel-trader-meta"><span>{article.source}</span>
               <time dateTime={new Date(article.publishedAt).toISOString()}>{clock(article.publishedAt,locale)}{article.timestampBasis==="INDEX_FIRST_SEEN"? (ru?" · первая индексация":" · first indexed") : ""}</time>
               {article.assets.length?<small>{article.assets.join(" · ")}</small>:null}
               {article.url.startsWith("https://")?<a href={article.url} target="_blank" rel="noopener noreferrer"
                 aria-label={copy.source}>
                 {copy.source} <ExternalLink size={12}/></a>:null}
             </div>
           </article>)}
         {filtered.length>initialStoryCount?<button type="button" className="vel-trader-more"
           aria-expanded={showAll} onClick={()=>setShowAll(value=>!value)}>
           {showAll?copy.fewer:`${copy.more}: ${filtered.length-initialStoryCount}`}
         </button>:null}
         {!filtered.length?<div className="vel-trader-empty">
           {articles.length?(filter==="PRIORITY"?copy.noPriority:copy.noEvents):copy.waiting}
           <button type="button" onClick={()=>setFilter("ALL")}>{copy.showAll}</button></div>:null}
       </div>
       <footer className="vel-trader-disclosure">{copy.tagNote}</footer>
     </div>
     <div className="vel-trader-metrics">
       <div className="vel-trader-sectionhead">
         <span><Activity size={15}/>{copy.marketCheck}</span>
         <span>Hyperliquid</span>
       </div>
       <div className="vel-trader-symbols" role="group" aria-label={copy.selectedAsset}>
         {!availableSymbols.length?<div className="vel-trader-unavailable" role="status">
           {eyeMarketObservationLabel(observationState,ru)}
         </div>:null}
         {availableSymbols.map(symbol=><button key={symbol}
            type="button" aria-pressed={symbol===selectedMarket} onClick={()=>onSelectMarket(symbol)}>{symbol}</button>)}
       </div>
       <div className="vel-trader-quote">
         <span>{selectedMarket} · {copy.markPrice}</span>
         <strong>{current?"$"+eyePrice(current.markPx,ru):"—"}</strong>
         {current&&<small role="status">
           {eyeMarketObservationLabel(observationState,ru)}{" · "}
           <time dateTime={new Date(current.priceObservedAt).toISOString()}>{clock(current.priceObservedAt,locale)}</time>
         </small>}
         <small>{copy.change24}:
           <b data-trend={current?(current.change24hPct>=0?"up":"down"):"none"}>{current?(current.change24hPct>=0?"+":"")+current.change24hPct.toFixed(2)+"%":"—"}</b>
         </small>
       </div>
       <div className="vel-trader-metric-grid">
         <div><span>{copy.vol24}</span>
           <strong>{current?.realizedVol24hPct!=null?current.realizedVol24hPct.toFixed(2)+"%":"—"}</strong>
           <small>{current?.volObservedAt!=null?
             <time dateTime={new Date(current.volObservedAt).toISOString()}>{clock(current.volObservedAt,locale)}</time>:
             copy.needCloses}</small></div>
         <div><span>{copy.volume24}</span>
           <strong>{current?eyeUsdCompact(current.volume24hUsd,ru):"—"}</strong><small>Hyperliquid</small></div>
         <div><span>{copy.openInterest}</span>
           <strong>{current?eyeUsdCompact(current.openInterestUsd,ru):"—"}</strong><small>Hyperliquid</small></div>
         <div><span>Funding</span><strong>{current?pct(current.fundingRate):"—"}</strong>
           <small>{copy.snapshotRate}</small></div>
       </div>
       {comparisonHref&&<div className="vel-trader-compare">
         <a className="vi-action" href={localizedPublicHref(comparisonHref,locale)}>
           {copy.compare}
           <ArrowUpRight size={15} aria-hidden="true"/>
         </a>
         <span>{current.symbol} · Hyperliquid {copy.perpetual} · 1H</span>
       </div>}
       <div className="vel-trader-what">
         <strong><Filter size={13}/>{copy.how}</strong>
         <p>{copy.howBody}</p>
       </div>
       <div className="vel-trader-topics">
         <span><CalendarClock size={13}/>{copy.topics}</span>
         <div>{topicCounts.map(x=><span key={x.topic} data-topic={x.topic}>{x.topic} <b>{x.count}</b></span>)}</div>
       </div>
     </div>
   </div>
 </section>;
}
