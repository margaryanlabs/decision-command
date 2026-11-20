import {useEffect,useMemo,useRef,useState} from "react";
import {Activity,Globe2,ShieldCheck,Search,Star,ChevronDown,ChevronUp,ChevronLeft,ChevronRight} from "lucide-react";
import {EYE_MARKETS,eyePrice,eyeUsdCompact,parseVerifiedEyeMarketReport,type EyeMarketReport,type EyeMarketSymbol} from "@/domain/eye-lite-market";

const empty:EyeMarketReport={source:"Hyperliquid",observedAt:0,status:"UNAVAILABLE",markets:[],
 disclosure:"mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive"};
export function useEyeLiteMarketReport(selected?:EyeMarketSymbol){
 const [report,setReport]=useState<EyeMarketReport>(empty);
 const [state,setState]=useState<"loading"|"ready"|"error">("loading");
 const [revision,setRevision]=useState(0);
 // Preserve a real observed snapshot only, and for a strict 3-minute bound.
 const lastVerified=useRef<EyeMarketReport|null>(null);
 useEffect(()=>{
   let active=true;
   let controller:AbortController|null=null;
   let enrichmentTimer:number|null=null;
   let enrichmentRetried=false;
   const load=async()=>{
     controller?.abort();
     const request=new AbortController();
     controller=request;
     const recover=()=>{
       if(!active||request.signal.aborted)return;
       const prior=lastVerified.current;
       const age=prior?Date.now()-prior.observedAt:Infinity;
       if(prior&&prior.markets.length&&age>=-60_000&&age<=180_000){
         // Keep source timestamp unchanged; never claim a failed request is fresh.
         setReport({...prior,status:"PARTIAL",upstreamStatus:"LAST_GOOD_UPSTREAM_UNAVAILABLE"});
         setState("ready");
       }else{setReport(empty);setState("error");}
     };
     try{
       const response=await fetch("/api/eye-lite-market"+(selected?"?symbol="+encodeURIComponent(selected):""),{signal:AbortSignal.any([request.signal,AbortSignal.timeout(8500)]),cache:"no-store"});
       if(!response.ok)throw Error("MARKET_API_"+response.status);
       const raw:unknown=await response.json();
       const result=parseVerifiedEyeMarketReport(raw);
       if(!result)throw Error("MARKET_SCHEMA");
       if(active&&!request.signal.aborted){
         if(result.status==="UNAVAILABLE"){recover();return;}
         setReport(result);
         setState("ready");
         if(result.upstreamStatus==="CURRENT")lastVerified.current=result;
         // Optional 1h volatility may arrive after source-verified prices.
         // Retry once, not every render or on every empty response.
         if(selected&&result.upstreamStatus==="CURRENT"&&!enrichmentRetried&&result.markets.some(item=>
           item.symbol===selected&&item.realizedVol24hPct===null)){
           enrichmentRetried=true;
           enrichmentTimer=window.setTimeout(()=>{
             enrichmentTimer=null;
             if(active&&document.visibilityState==="visible")void load();
           },5500);
         }
       }
     }catch{recover();}
   };
   void load();const timer=window.setInterval(()=>{if(document.visibilityState==="visible")void load();},90000);
   return()=>{active=false;controller?.abort();window.clearInterval(timer);
     if(enrichmentTimer!==null)window.clearTimeout(enrichmentTimer);};
 },[selected,revision]);
 return {report,state,reload:()=>{setState("loading");setRevision(n=>n+1);}};
}
const percent=(v:number|null,digits=2)=>{
 if(v===null||!Number.isFinite(v))return "—";
 return (v>0?"+":"")+v.toFixed(digits)+"%";
};
const freshness=(t:number)=>Number.isFinite(t)&&t>0&&Date.now()-t<3*60_000;
export function VetoEyeMarketBar({report,selected,onSelect,ru,marketState,onRetry}:{
 report:EyeMarketReport;selected:EyeMarketSymbol;onSelect:(symbol:EyeMarketSymbol)=>void;ru:boolean;
 marketState:"loading"|"ready"|"error";onRetry:()=>void;
}){
 const [expanded,setExpanded]=useState(false);
 const [query,setQuery]=useState("");
 const [view,setView]=useState<"volume"|"gainers"|"losers"|"favorites">("volume");
 const [favorites,setFavorites]=useState<string[]>([]);
 const tapeRef=useRef<HTMLDivElement|null>(null);
 const [tapeEdges,setTapeEdges]=useState({left:false,right:false});
 useEffect(()=>{try{
   const raw=JSON.parse(window.localStorage.getItem("veto-eye-market-favorites")||"[]");
   if(Array.isArray(raw))setFavorites(raw.filter(x=>typeof x==="string").slice(0,30));
 }catch{/* no storage */}},[]);
 const toggleFavorite=(symbol:string)=>{
   setFavorites(previous=>{
     const next=previous.includes(symbol)?previous.filter(x=>x!==symbol):[...previous,symbol].slice(0,30);
     try{window.localStorage.setItem("veto-eye-market-favorites",JSON.stringify(next));}catch{/* private mode */}
     return next;
   });
 };
 // Show up to 12 genuine contracts: favorite blue-chips and volume leaders.
 // No ghost tiles when the API is offline. All observed markets remain searchable.
 const featured=useMemo(()=>{
   const live=report.markets.filter(x=>Number.isFinite(x.markPx)&&x.markPx>0);
   const preferred=EYE_MARKETS.filter(symbol=>live.some(x=>x.symbol===symbol));
   const leaders=[...live].sort((a,b)=>b.volume24hUsd-a.volume24hUsd).map(x=>x.symbol);
   return [...new Set([...preferred,...leaders])].slice(0,12);
 },[report.markets]);
 const visibleFeatured=featured; // Genuine-only market-universe contract.
 useEffect(()=>{
   const node=tapeRef.current;
   if(!node)return;
   const measure=()=>{
     const left=node.scrollLeft>5;
     const right=node.scrollWidth-node.clientWidth-node.scrollLeft>5;
     setTapeEdges(previous=>previous.left===left&&previous.right===right?previous:{left,right});
   };
   measure();
   node.addEventListener("scroll",measure,{passive:true});
   const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(measure):null;
   observer?.observe(node);
   window.addEventListener("resize",measure);
   return()=>{node.removeEventListener("scroll",measure);observer?.disconnect();window.removeEventListener("resize",measure);};
 },[featured.length]);
 const moveTape=(direction:-1|1)=>{
   const node=tapeRef.current;
   if(!node)return;
   node.scrollBy({left:direction*Math.max(node.clientWidth*.72,150),
     behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
 };
 const observationAge=report.observedAt>0?Date.now()-report.observedAt:Infinity;
 const recent=marketState==="ready"&&observationAge>=-300_000&&observationAge<=180_000;
 const lastGood=report.upstreamStatus==="LAST_GOOD_UPSTREAM_UNAVAILABLE";
 const marketStatus=marketState==="error"?"offline":marketState==="loading"?"loading":
   lastGood?"stale":recent?(report.status==="PARTIAL"?"partial":"recent"):"stale";
 const observedClock=report.observedAt>0?new Date(report.observedAt).toLocaleTimeString(ru?"ru-RU":"en-GB",
   {timeZone:"UTC",hour:"2-digit",minute:"2-digit"})+" UTC":"";
 const markets=useMemo(()=>{
   const q=query.trim().toLowerCase();
   const chosen=report.markets.filter(x=>(!q||x.symbol.toLowerCase().includes(q))&&
     (view!=="favorites"||favorites.includes(x.symbol)));
   return [...chosen].sort((a,b)=>view==="gainers"?b.change24hPct-a.change24hPct:
     view==="losers"?a.change24hPct-b.change24hPct:b.volume24hUsd-a.volume24hUsd);
 },[report.markets,query,view,favorites]);
 return <section className="vel-mkt-bar" data-view="market-tape" id="eye-lite-markets"
    aria-label={ru?"Рынки Hyperliquid":"Hyperliquid markets"}>
   <div className="vel-mkt-bar-head">
     <span><Activity size={15}/>{ru?"РЫНОЧНАЯ ЛЕНТА / HYPERLIQUID":"MARKET TAPE / HYPERLIQUID"}</span>
     <div className="vel-tape-actions">
       <span className="vel-tape-state" role="status" aria-live="polite" data-state={marketStatus}>
         <i aria-hidden="true"/>
         {marketStatus==="loading"?(ru?"Загрузка":"Loading"):
           marketStatus==="offline"?(ru?"Нет соединения":"Unavailable"):
           marketStatus==="stale"?(lastGood?
             (ru?"Сохранённый снимок · источник недоступен":"Cached observation · source unavailable"):
             (ru?"Данные устарели":"Stale observation")):
           marketStatus==="partial"?(ru?"Частичные данные":"Partial data"):
           (ru?"Недавний снимок":"Recent snapshot")}
         {observedClock?<time> · {observedClock}</time>:null}
       </span>
       {(marketState==="error"||marketStatus==="stale")?<button type="button" className="vel-tape-retry"
         onClick={onRetry}>{ru?"Повторить":"Retry"}</button>:null}
       <div className="vel-tape-arrows" aria-label={ru?"Прокрутка рыночной ленты":"Market tape navigation"}>
         <button type="button" onClick={()=>moveTape(-1)} disabled={!tapeEdges.left}
           aria-label={ru?"Рынки влево":"Scroll markets left"}><ChevronLeft size={15}/></button>
         <button type="button" onClick={()=>moveTape(1)} disabled={!tapeEdges.right}
           aria-label={ru?"Рынки вправо":"Scroll markets right"}><ChevronRight size={15}/></button>
       </div>
     </div>
   </div>
   <div className="vel-mkt-assets" ref={tapeRef} aria-label={ru?"Наблюдаемые контракты":"Observed contracts"} tabIndex={visibleFeatured.length>0?0:undefined}>
     {!visibleFeatured.length?<div className="vel-market-unavailable" role="status">
       {marketState==="loading"
         ?(ru?"Получаем котировки Hyperliquid…":"Loading Hyperliquid quotes…"):
          (ru?"Котировки недоступны. Примерные цены не подставляются.":"Quotes unavailable. No estimated prices are shown.")}
     </div>:null}
     {visibleFeatured.map(symbol=>{
       const quote=report.markets.find(x=>x.symbol===symbol);
       return <button type="button" key={symbol} data-active={selected===symbol}
         disabled={!quote} aria-pressed={selected===symbol} onClick={()=>onSelect(symbol)}>
         <span className="vel-mkt-symbol"><span className="vel-mkt-orb" data-coin={symbol}/><strong>{symbol}</strong>
           <span className="vel-mkt-change" data-move={quote?(quote.change24hPct>=0?"up":"down"):"none"}>
             {quote?percent(quote.change24hPct):"—"}
           </span></span>
         <span className="vel-mkt-numbers">
           <b>{quote?"$"+eyePrice(quote.markPx,ru):"—"}</b>
           <small>{ru?"Вол. 24 ч":"Vol. 24h"} <strong>{quote?.realizedVol24hPct!=null?
             quote.realizedVol24hPct.toFixed(2)+"%":"—"}</strong></small>
         </span>
       </button>;
     })}
   </div>
   <div className="vel-market-browser-trigger">
     <span><strong>{report.markets.length}</strong> {ru?"доступных контрактов в выборке":"listed contracts in sample"}</span>
     <button type="button" aria-expanded={expanded} aria-controls="vel-market-browser"
       onClick={()=>setExpanded(x=>!x)}>
       {expanded?(ru?"Скрыть сканер":"Hide scanner"):(ru?"Открыть сканер рынков":"Open market scanner")}
       {expanded?<ChevronUp size={16}/>:<ChevronDown size={16}/>}
     </button>
   </div>
   <section hidden={!expanded} className="vel-market-browser vi-market-scanner" id="vel-market-browser"
      aria-labelledby="vi-market-scanner-title">
      {expanded&&<>
      <h2 id="vi-market-scanner-title">{ru?"Сканер рынков":"Market scanner"}</h2>
      <div className="vel-market-filters">
        <label><Search size={16}/><input type="search" value={query} onChange={e=>setQuery(e.target.value)}
          placeholder={ru?"Поиск: BTC, HYPE, XRP…":"Search: BTC, HYPE, XRP…"} aria-label={ru?"Поиск актива":"Search asset"}/></label>
        <select value={view} onChange={e=>setView(e.target.value as typeof view)}
          aria-label={ru?"Сортировка рынков":"Sort markets"}>
          <option value="volume">{ru?"Объём 24 ч":"24h volume"}</option>
          <option value="gainers">{ru?"Лидеры роста":"Top gainers"}</option>
          <option value="losers">{ru?"Лидеры падения":"Top losers"}</option>
          <option value="favorites">{ru?"Избранное":"Favorites"}</option>
        </select>
      </div>
      <div className="vel-market-directory-head">
        <span>{ru?"Контракт":"Contract"}</span><span>{ru?"Цена":"Price"}</span>
        <span>{ru?"24 ч":"24h"}</span><span>{ru?"Объём":"Volume"}</span>
      </div>
      <div className="vel-market-directory">
        {markets.map(item=><div className="vel-market-directory-row" data-active={selected===item.symbol} key={item.symbol}>
          <button type="button" className="vel-market-favorite" aria-label={(favorites.includes(item.symbol)?
            (ru?"Убрать из избранного ":"Remove from favorites "):(ru?"В избранное ":"Add to favorites "))+item.symbol}
            aria-pressed={favorites.includes(item.symbol)} onClick={()=>toggleFavorite(item.symbol)}>
            <Star size={15} fill={favorites.includes(item.symbol)?"currentColor":"none"}/></button>
          <button type="button" className="vel-market-select" aria-pressed={selected===item.symbol} onClick={()=>onSelect(item.symbol)}>
            <strong>{item.symbol}</strong><span>{"$"+eyePrice(item.markPx,ru)}</span>
            <span data-move={item.change24hPct>=0?"up":"down"}>{percent(item.change24hPct)}</span>
            <span>{eyeUsdCompact(item.volume24hUsd,ru)}</span>
          </button>
        </div>)}
      </div>
      {markets.length===0&&<div className="vel-market-empty" role="status">
       {marketState==="loading"?(ru?"Получаем рынки…":"Loading markets…"):
         marketState==="error"?(ru?"Источник рынков недоступен.":"Market data unavailable."):
         (ru?"Совпадений нет. Попробуйте другой фильтр.":"No matches. Try another filter.")}
      </div>}
      <p className="vel-market-directory-note">{ru?
        "До 60 реальных контрактов, отобранных по обороту. Это рынок бессрочных фьючерсов Hyperliquid, не все мировые активы.":
        "Up to 60 real contracts selected by turnover. Hyperliquid perpetuals, not all global assets."}</p>
      </>}
    </section>
   <div className="vel-mkt-bar-foot">
     <span><ShieldCheck size={12}/>{report.markets.length?
        (ru?"Реальные котировки; волатильность — по закрытым свечам при наличии":"Observed prices; volatility uses closed candles where available"):
        (marketState==="loading"?(ru?"Получаем котировки…":"Loading quotes…"):(ru?"Источник недоступен":"Source unavailable"))}</span>
     <span>{ru?"Не прогноз · не торговый сигнал":"Not a forecast · not a trading signal"}</span>
   </div>
 </section>;
}
export function VetoEyeMarketLens({report,selected,ru}:{
 report:EyeMarketReport;selected:EyeMarketSymbol;ru:boolean;
}){
 const market=report.markets.find(x=>x.symbol===selected);
 const fresh=market&&freshness(market.priceObservedAt);
 return <div className="vel-market-lens" aria-label={ru?"Рыночная линза глобуса":"Globe market lens"}>
   <div className="vel-market-lens-head"><span className="vel-signal-dot" data-fresh={!!fresh}/>
     <span>{ru?"РЫНОЧНАЯ ЛИНЗА":"MARKET LENS"}</span><strong>{selected} / USD</strong></div>
   {market?<div className="vel-market-lens-body">
     <div className="vel-market-lens-quote">
       <strong>{"$"+eyePrice(market.markPx,ru)}</strong>
       <span data-move={market.change24hPct>=0?"up":"down"}>{percent(market.change24hPct)}</span>
     </div>
     <div className="vel-market-lens-stats">
       <span>{ru?"Реализ. вол. / 24ч":"Realized vol / 24h"}<b>{market.realizedVol24hPct!==null?market.realizedVol24hPct.toFixed(2)+"%":"—"}</b></span>
       <span>{ru?"Объём / 24ч":"Volume / 24h"}<b>{eyeUsdCompact(market.volume24hUsd,ru)}</b></span>
       <span>{ru?"Открытый интерес":"Open interest"}<b>{eyeUsdCompact(market.openInterestUsd,ru)}</b></span>
       <span>{ru?"Фандинг":"Funding"}<b>{(market.fundingRate*100).toFixed(4)}%</b></span>
     </div>
     <small>{fresh?(ru?"Подтверждённый снимок Hyperliquid":"Hyperliquid snapshot"):(ru?"Обновление данных…":"Refreshing observation…")}</small>
   </div>:<p>{report.observedAt===0?(ru?"Получаем котировки…":"Loading quotes…"):(ru?"Котировки недоступны.":"Quotes unavailable.")}</p>}
 </div>;
}
export function VetoEyeHubLens({name,description,publisherCount,ru}:{
 name:string;description:string;publisherCount:number;ru:boolean;
}){
 return <div className="vel-geo-lens" aria-live="polite">
   <div><Globe2 size={14}/><span>{ru?"ВЫБРАННАЯ ТОЧКА":"SELECTED LOCATION"}</span></div>
   <strong>{name}</strong>
   <p>{description}</p>
   <span>{ru?"Публикаций регуляторов":"Regulator publications"}: <b>{publisherCount}</b></span>
   <small>{ru?"Ориентир — не движение капитала":"Geographical reference, not capital flow"}</small>
 </div>;
}
