import {useEffect,useState} from "react";
import {Activity,Globe2,ShieldCheck} from "lucide-react";
import {EYE_MARKETS,eyePrice,eyeUsdCompact,type EyeMarketReport,type EyeMarketSymbol} from "@/domain/eye-lite-market";

const empty:EyeMarketReport={source:"Hyperliquid",observedAt:0,status:"UNAVAILABLE",markets:[],
 disclosure:"mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive"};
export function useEyeLiteMarketReport(){
 const [report,setReport]=useState<EyeMarketReport>(empty);
 const [state,setState]=useState<"loading"|"ready"|"error">("loading");
 useEffect(()=>{
   let active=true;
   let controller:AbortController|null=null;
   const load=async()=>{
     controller?.abort();controller=new AbortController();
     try{
       const response=await fetch("/api/eye-lite-market",{signal:controller.signal,cache:"no-store"});
       if(!response.ok)throw Error("MARKET_API_"+response.status);
       const raw:unknown=await response.json();
       if(!raw||typeof raw!=="object"||!Array.isArray((raw as EyeMarketReport).markets))throw Error("MARKET_SCHEMA");
       const result=raw as EyeMarketReport;
       if(active){setReport(result);setState(result.markets.length?"ready":"error");}
     }catch{if(active&&!controller?.signal.aborted)setState("error");}
   };
   void load();const timer=window.setInterval(()=>{if(document.visibilityState==="visible")void load();},90000);
   return()=>{active=false;controller?.abort();window.clearInterval(timer);};
 },[]);
 return {report,state};
}
const percent=(v:number|null,digits=2)=>{
 if(v===null||!Number.isFinite(v))return "—";
 return (v>0?"+":"")+v.toFixed(digits)+"%";
};
const freshness=(t:number)=>Number.isFinite(t)&&t>0&&Date.now()-t<3*60_000;
export function VetoEyeMarketBar({report,selected,onSelect,ru}:{
 report:EyeMarketReport;selected:EyeMarketSymbol;onSelect:(symbol:EyeMarketSymbol)=>void;ru:boolean;
}){
 const loaded=report.markets.length>0;
 return <section className="vel-mkt-bar" aria-label={ru?"Рыночные наблюдения Hyperliquid":"Hyperliquid market observations"}>
   <div className="vel-mkt-bar-head">
     <span><Activity size={15}/>{ru?"РЫНОК / НАБЛЮДЕНИЯ":"MARKET / OBSERVATIONS"}</span>
     <small>{ru?"Источник: Hyperliquid · обновление около 90 с":"Source: Hyperliquid · roughly 90s refresh"}</small>
   </div>
   <div className="vel-mkt-assets">
     {EYE_MARKETS.map(symbol=>{
       const quote=report.markets.find(x=>x.symbol===symbol);
       return <button type="button" key={symbol} data-active={selected===symbol} onClick={()=>onSelect(symbol)}>
         <span className="vel-mkt-symbol"><span className="vel-mkt-orb" data-coin={symbol}/><strong>{symbol}</strong>
           <span className="vel-mkt-change" data-move={quote?.change24hPct!==undefined?(quote.change24hPct>=0?"up":"down"):"none"}>
             {quote?percent(quote.change24hPct):"—"}
           </span></span>
         <span className="vel-mkt-numbers">
           <b>{quote?"$"+eyePrice(quote.markPx,ru):"—"}</b>
           <small>{ru?"Волатильность · 24 ч":"Volatility · 24h"} <strong>{quote?.realizedVol24hPct!==null&&quote?.realizedVol24hPct!==undefined?
             quote.realizedVol24hPct.toFixed(2)+"%":"—"}</strong></small>
         </span>
       </button>;
     })}
   </div>
   <div className="vel-mkt-bar-foot">
     <span><ShieldCheck size={12}/>{loaded?(ru?"Фактические данные; волатильность по часовым свечам":"Observed data; volatility from hourly candles"):
       (report.observedAt===0?(ru?"Загружаем рыночные данные…":"Loading market data…"):(ru?"Котировки недоступны — значения не подставляются":"Prices unavailable — no fabricated values"))}</span>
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
