import {useEffect,useMemo,useState} from "react";
import type {AssetDefinition} from "@/domain/asset-catalog";
import {ASSETS} from "@/domain/asset-catalog";
import { researchInstrument, researchInstrumentLabel } from "@/domain/veto-global-instrument-registry";
import type {ResearchInterval,ResearchReadout,ResearchSeries} from "@/domain/veto-multi-asset-research";
import "./veto-multi-asset-research.css";

type Result = {ok:true;series:ResearchSeries;readout:ResearchReadout}|{ok:false;code:string};
const SHOWCASE = ["EURUSD","GBPUSD","USDJPY","XAU","XAG","SPX","NDX","AAPL","NVDA","SPY","QQQ","WTI"] as const;
const FACTORS:Record<string,{en:string;ru:string}>={
 crypto:{en:"Spot venue flow · liquidity · derivatives basis · macro context · cross-exchange spread",
         ru:"Спотовые биржи · ликвидность · базис деривативов · макроконтекст · межбиржевой спред"},
 fx:{en:"Central-bank divergence · macro releases · London/New York sessions · rate spreads · carry",
     ru:"Дивергенция центробанков · макростатистика · сессии Лондон/Нью-Йорк · разница ставок · carry"},
 indices:{en:"Index breadth · sector leadership · earnings cycle · real yields · volatility",
          ru:"Ширина индекса · лидеры секторов · сезон отчётности · реальные ставки · волатильность"},
 stocks:{en:"Company earnings · valuation · relative strength · sector regime · corporate actions",
         ru:"Отчётность · оценка компании · относительная сила · сектор · корпоративные события"},
 commodities:{en:"USD and real yields · supply/demand · inventories · futures curve · geopolitical risk",
              ru:"Доллар и реальные ставки · спрос/предложение · запасы · фьючерсная кривая · геополитика"},
};
const ERRORS:Record<string,{en:string;ru:string}>={
 VENUE_PAIR_MISMATCH:{en:"The venue returned a different pair; no substitute was used.",ru:"Биржа вернула другую пару. Подмена данных запрещена."},
 VENUE_PAIR_NOT_LISTED:{en:"This USD spot pair is not listed on the selected exchange.",ru:"На выбранной бирже нет такой спотовой пары к USD."},
 VENUE_DIRECTORY_UNAVAILABLE:{en:"The exchange market directory is temporarily unavailable.",ru:"Каталог инструментов биржи временно недоступен."},
 VENUE_HISTORY_STALE:{en:"This venue has no sufficiently recent completed spot bars.",ru:"Нет достаточно свежих закрытых спотовых свечей на этой бирже."},
 VENUE_RATE_LIMIT:{en:"Public venue request limit reached. Please retry shortly.",ru:"Достигнут лимит запросов биржи. Повторите позже."},
 LICENSED_FEED_NOT_CONFIGURED:{
   en:"Licensed intraday / stock / index feed is not connected yet. Research metadata is available, but no prices will be invented.",
   ru:"Лицензированный источник для внутридневных, фондовых и индексных данных пока не подключён. Карточка инструмента доступна, цены не выдумываются."},
 PROVIDER_INSTRUMENT_ID_UNVERIFIED:{
   en:"Provider instrument identity could not be verified. No unrelated ticker was substituted.",
   ru:"Источник не подтвердил точный инструмент. Чужой тикер не подставляется."},
 PROVIDER_INSTRUMENT_MAPPING_REQUIRED:{
   en:"Historical data will be available after the vendor listing or contract mapping is verified.",
   ru:"История будет доступна после проверки площадки или контракта у поставщика."},
 FX_REFERENCE_NOT_SUPPORTED:{en:"ECB does not publish an approved reference series for this pair.",ru:"ЕЦБ не публикует одобренный справочный ряд для этой пары."},
 ECB_SERIES_INCOMPLETE:{en:"ECB observations are incomplete. No cross-rate is estimated from a different day.",ru:"Наблюдения ЕЦБ неполны. Кросс-курс не рассчитывается из разных дат."},
};
function numeric(value:number,asset:AssetDefinition,ru:boolean){
 const decimals=asset.assetClass==="fx"||asset.symbol==="XAU"||asset.symbol==="XAG"?5:2;
 return new Intl.NumberFormat(ru?"ru-RU":"en-US",{maximumFractionDigits:decimals}).format(value);
}
function percent(value:number|null,ru:boolean,signed=true){
 return value===null?"—":(signed&&value>0?"+":"")+new Intl.NumberFormat(ru?"ru-RU":"en-US",{maximumFractionDigits:2}).format(value)+"%";
}
function chartPath(points:ResearchSeries["points"]):string {
 if(points.length<2)return "";
 const closes=points.map(p=>p.close),low=Math.min(...closes),high=Math.max(...closes);
 const padding=Math.max((high-low)*0.12,high*0.0001);
 const floor=low-padding,span=high-low+padding*2;
 return closes.map((value,i)=> (i===0?"M":"L")+
   (30+i*640/(closes.length-1)).toFixed(2)+" "+
   (190-(value-floor)/span*160).toFixed(2)).join(" ");
}

export function VetoMultiAssetResearch({asset,ru=false,selectedVenue}:{asset:AssetDefinition;ru?:boolean;selectedVenue?:"kraken"|"coinbase"}){
 const [interval,setInterval]=useState<ResearchInterval>("1day");
 const [venue,setVenue]=useState<"kraken"|"coinbase">("kraken");
 const activeVenue=selectedVenue??venue;
 const crypto=asset.assetClass==="crypto";
 const params=new URLSearchParams({symbol:asset.symbol,interval});
 if(crypto)params.set("venue",activeVenue);
 const requestUrl=(crypto?"/api/charts-public-crypto?":"/api/charts-multi-asset?")+params.toString();
 const [result,setResult]=useState<{url:string;value:Result}|null>(null);
 const data=result?.url===requestUrl?result.value:null;
 const loading=data===null;
 useEffect(()=>{
   const controller=new AbortController();
   void fetch(requestUrl,{signal:controller.signal,headers:{Accept:"application/json"}})
     .then(async(response)=>{
       const value:unknown=await response.json();
       if(!value||typeof value!=="object"||!("ok" in value))throw Error("INVALID_RESEARCH_REPLY");
       return value as Result;
     }).then(value=>{
       if(!controller.signal.aborted)setResult({url:requestUrl,value});
     }).catch(()=>{
       if(!controller.signal.aborted)setResult({url:requestUrl,value:{ok:false,code:"RESEARCH_SOURCE_UNAVAILABLE"}});
     });
   return()=>controller.abort();
 },[requestUrl]);
 const series=data?.ok?data.series:null;
 const stats=data?.ok?data.readout:null;
 const sourceIsReference=series?.kind==="REFERENCE_CLOSE";
 const instrument=researchInstrument(asset);
 const path=useMemo(()=>series?chartPath(series.points):"",[series]);
 const issue=data&&!data.ok?ERRORS[data.code]:null;
 return <section className="vgm-research" data-veto-multi-asset={asset.symbol} aria-label={ru?"Мультиактивная аналитика":"Multi-asset research"}>
  <header className="vgm-research-head">
   <div>
    <small>VETO / GLOBAL MARKET RESEARCH</small>
    <h3>{asset.name} <span>{asset.symbol}</span></h3>
    {instrument && <p>{researchInstrumentLabel(instrument,ru)}</p>}
    {!instrument&&series?.instrument&&<p>{series.instrument.venue} · USD spot</p>}
   </div>
   {asset.assetClass==="crypto"&&!selectedVenue&&<div className="vgm-intervals" role="group" aria-label={ru?"Биржа":"Spot venue"}>
     {(["kraken","coinbase"] as const).map(item=><button key={item} type="button" aria-pressed={venue===item} onClick={()=>setVenue(item)}>
       {item==="kraken"?"Kraken":"Coinbase"}
     </button>)}
   </div>}
   <div className="vgm-intervals" role="group" aria-label={ru?"Интервал исследования":"Research interval"}>
    {(["1day","4h","1h"] as ResearchInterval[]).map(value=><button type="button" key={value} aria-pressed={interval===value} onClick={()=>setInterval(value)}>
      {value==="1day"?"1D":value.toUpperCase()}</button>)}
   </div>
  </header>
  {loading?<div className="vgm-status" role="status">{ru?"Проверяем источник и историю…":"Checking source and history…"}</div>:
   !series||!stats?<div className="vgm-status" role="status" data-research-unavailable>
    <strong>{ru?"Данные этого режима недоступны":"This data mode is unavailable"}</strong>
    <p>{issue?(ru?issue.ru:issue.en):ru?"Источник не ответил или вернул недостаточно проверенных наблюдений.":"The source is unreachable or did not return enough verified observations."}</p>
    <small>{ru?"Торговый сигнал и виртуальная цена не создаются.":"No synthetic price or trading signal is generated."}</small>
   </div>:<>
    <div className="vgm-source" data-source={series.source}>
     <span>{sourceIsReference?"ECB / DAILY REFERENCE":series.source==="KRAKEN_PUBLIC"?"KRAKEN / USD SPOT":series.source==="COINBASE_PUBLIC"?"COINBASE / USD SPOT":"TWELVE DATA / VERIFIED OHLC"}</span>
     <span>{series.providerSymbol} · {series.interval.toUpperCase()}</span>
     <span>{ru?"Последнее наблюдение":"Last observation"}: {stats.latestDate}</span>
    </div>
    <div className="vgm-price-grid">
      <div className="vgm-main-price">
       <small>{sourceIsReference?(ru?"Справочный курс ЕЦБ":"ECB reference rate"):(ru?"Последнее закрытие":"Last observed close")}</small>
       <strong>{numeric(stats.lastClose,asset,ru)}</strong>
       <span>{series.instrument.currency} · {stats.observations} {ru?"наблюдений":"observations"}</span>
      </div>
      <div><small>{ru?"Изменение за наблюдение":"1-observation move"}</small><strong>{percent(stats.oneObservationReturnPct,ru)}</strong></div>
      <div><small>{ru?"Изменение за 20 наблюдений":"20-observation return"}</small><strong>{percent(stats.twentyObservationReturnPct,ru)}</strong></div>
      <div><small>{ru?"Колеблемость за 20 наблюдений":"20-observation volatility"}</small><strong>{percent(stats.realizedVolatility20Pct,ru,false)}</strong></div>
    </div>
    <div className="vgm-chart" role="img" aria-label={(ru?"История подтверждённых наблюдений ":"Verified observation history ")+asset.symbol}>
      <svg viewBox="0 0 700 220" preserveAspectRatio="none" aria-hidden="true">
        <path d="M30 30 H670 M30 110 H670 M30 190 H670" stroke="currentColor" strokeOpacity=".1" strokeWidth="1" fill="none"/>
        <path d={path} fill="none" stroke="currentColor" strokeWidth="2.4" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round"/>
      </svg>
      <div className="vgm-chart-dates"><span>{stats.firstDate}</span><span>{stats.latestDate}</span></div>
    </div>
    <div className="vgm-analytics">
      <div><small>MA20 / MA50</small><strong>{stats.movingAverage20===null?"—":numeric(stats.movingAverage20,asset,ru)} / {stats.movingAverage50===null?"—":numeric(stats.movingAverage50,asset,ru)}</strong></div>
      <div><small>{ru?"Наблюдаемое направление":"Observed direction"}</small><strong>{stats.trend==="INSUFFICIENT"?"—":stats.trend==="RISING"?(ru?"Выше средних":"Above averages"):stats.trend==="FALLING"?(ru?"Ниже средних":"Below averages"):(ru?"Смешанное":"Mixed")}</strong></div>
      <div><small>{ru?"Максимальная просадка за 20":"20-observation drawdown"}</small><strong>{stats.maxDrawdown20Pct===null?"—":percent(stats.maxDrawdown20Pct,ru)}</strong></div>
    </div>
    <div className="vgm-disclosure">
     <p>{series.disclosure}</p>
     <p>{ru?"Часовой пояс источника":"Source timezone"}: {series.providerTimezone}
      {series.adjustment==="splits"?(ru?" · цены с поправкой на сплиты":" · split-adjusted prices"):""}</p>
     <p>{ru?"20-наблюдательная волатильность не годовая; для ЕЦБ это изменения справочных курсов, а не OHLC или внутридневной спред.":"20-observation volatility is not annualized; ECB history consists of reference rates, not OHLC or executable spreads."}</p>
     <a href={series.sourceUrl} target="_blank" rel="noreferrer noopener">{ru?"Источник данных":"Data source"}</a>
    </div>
   </>}
  <footer className="vgm-factors">
   <span>{ru?"ФАКТОРЫ РЫНКА":"MARKET DRIVERS"}</span>
   <p>{(FACTORS[asset.assetClass]??FACTORS['stocks'])![ru?"ru":"en"]}</p>
   <small>{ru?"Нет автоматических ордеров, сигналов LONG/SHORT или брокерских разрешений.":"No automated orders, LONG/SHORT trade signals or broker permissions."}</small>
  </footer>
 </section>;
}

export function VetoGlobalMarketResearchDesk({ru=false}:{ru?:boolean}){
 const [symbol,setSymbol]=useState<string>("BTC");
 const [venue,setVenue]=useState<"kraken"|"coinbase">("kraken");
 const [spotSearch,setSpotSearch]=useState("");
 const [symbols,setSymbols]=useState<string[]>([]);
 const [directoryError,setDirectoryError]=useState(false);
 const [directoryLoading,setDirectoryLoading]=useState(true);
 useEffect(()=>{
   const controller=new AbortController();
   setSymbols([]);setDirectoryError(false);setDirectoryLoading(true);
   void fetch("/api/charts-public-crypto-universe?"+new URLSearchParams({venue}),{
     signal:controller.signal,headers:{Accept:"application/json"},
   }).then(async response=>{
     const payload:unknown=await response.json();
     if(!response.ok || !payload || typeof payload!=="object" || !("ok" in payload)
        || !payload.ok || !("symbols" in payload) || !Array.isArray(payload.symbols))
       throw Error("VENUE_DIRECTORY_UNAVAILABLE");
     const valid=payload.symbols.filter((item):item is string=>typeof item==="string"&&/^[A-Z0-9]{2,20}$/.test(item));
     if(!controller.signal.aborted){setSymbols(valid);setDirectoryLoading(false);}
   }).catch(()=>{
     if(!controller.signal.aborted){setDirectoryError(true);setDirectoryLoading(false);}
   });
   return ()=>controller.abort();
 },[venue]);
 const selectedIsCrypto=ASSETS[symbol]?.assetClass==="crypto" || !ASSETS[symbol];
 useEffect(()=>{
   if(!directoryLoading && symbols.length && selectedIsCrypto && !symbols.includes(symbol))
     setSymbol(symbols.includes("BTC")?"BTC":symbols[0]!);
 },[symbols,selectedIsCrypto,symbol,directoryLoading]);
 const asset:AssetDefinition=ASSETS[symbol]??{
   symbol,name:symbol,assetClass:"crypto",coverage:"RESEARCH",
   factors:[],noteEn:"Venue-listed USD spot instrument",noteRu:"Спотовая пара USD из каталога биржи",
 };
 const matches=useMemo(()=>symbols.filter(item=>item.includes(spotSearch.trim().toUpperCase())),[symbols,spotSearch]);
 return <section className="vgm-desk" id="veto-global-research" aria-label={ru?"Глобальные рынки":"Global market research desk"}>
  <div className="vgm-desk-intro">
   <div><small>VETO / MULTI-ASSET INTELLIGENCE</small>
    <h2>{ru?"Все рынки. Одна система анализа.":"Every market. One research system."}</h2>
    <p>{ru?"Крипто, Forex, индексы, акции, ETF и металлы — с раздельными источниками, датами и границами достоверности.":"Crypto, FX, indices, stocks, ETFs and metals — with separate sources, timestamps and evidence limits."}</p>
   </div>
   <div className="vgm-world-navigation"><a href="/world-macro">{ru?"Мировая макроэкономика · страны":"World Macro · countries"}</a>
   <a href="/treasury-rates">{ru?"Облигации · доходности":"Treasury · yields"}</a>
   <a href="#veto-markets-radar">{ru?"Все инструменты":"Full instrument catalog"}</a></div>
  </div>
  <div className="vgm-spot-controls">
    <label>{ru?"Спотовая биржа":"Spot exchange"}
     <select value={venue} onChange={event=>setVenue(event.target.value as "kraken"|"coinbase")}>
      <option value="kraken">Kraken</option><option value="coinbase">Coinbase Exchange</option>
     </select>
    </label>
    <label>{ru?"Найти криптовалюту":"Search crypto"}
     <input type="search" value={spotSearch} onChange={event=>setSpotSearch(event.target.value)}
      placeholder={ru?"Тикер, например XRP":"Symbol, e.g. XRP"}/>
    </label>
    <small role="status">
     {directoryLoading?(ru?"Загружаем каталог биржи…":"Loading exchange pairs…"):
      directoryError?(ru?"Каталог биржи недоступен":"Exchange directory unavailable"):
      (ru?"USD-пар: ":"USD spot pairs: ")+symbols.length}
    </small>
  </div>
  <div className="vgm-desk-symbols" role="group" aria-label={ru?"Спотовые инструменты биржи":"Exchange spot instruments"}>
   {matches.slice(0,48).map(id=><button key={id} type="button"
     aria-pressed={symbol===id} onClick={()=>setSymbol(id)}>{id}/USD</button>)}
  </div>
  {matches.length>48&&<p className="vgm-inventory-hint">
   {ru?"Показаны первые 48. Уточните тикер в поиске.":"Showing the first 48. Search by ticker for more."}
  </p>}
  <div className="vgm-desk-symbols" role="group" aria-label={ru?"Другие рынки":"Other markets"}>
   {SHOWCASE.map(id=><button key={id} type="button" aria-pressed={symbol===id} onClick={()=>setSymbol(id)}>
    {id==="XAU"?"XAU/USD":id==="XAG"?"XAG/USD":id}
   </button>)}
  </div>
  <VetoMultiAssetResearch asset={asset} ru={ru} selectedVenue={venue}/>
 </section>;
}
