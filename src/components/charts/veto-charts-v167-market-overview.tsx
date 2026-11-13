/** Verified cross-venue technical summary beneath the candle chart.
 * It never borrows a Hyperliquid Decision/Paper state for Binance or HIP-3. */
import {Activity,ArrowDownRight,ArrowRight,ArrowUpRight,BookOpen,Clock3,Compass,Layers3,ShieldCheck} from "lucide-react";
import {chartObjectLabel,type ChartContext} from "@/domain/chart-intelligence";
import type {ChartVenueCapabilities} from "@/domain/chart-venue-capabilities";
import {formatVetoPrice} from "@/domain/veto-price-format";

type OverviewDestination="ask"|"scenarios"|"memory";
export function VetoChartsVenueOverview({
 context,capabilities,ru,onOpen,onInspect,onTop,
}:{
 context:ChartContext;capabilities:ChartVenueCapabilities;ru:boolean;
 onOpen:(tab:OverviewDestination)=>void;
 onInspect:(id:string)=>void;
 onTop:()=>void;
}){
 const {result,symbol,interval,objects}=context;
 const close=result.lastCloseTime;
 const ready=capabilities.technical&&result.status==="READY";
 const status=result.direction==="UP"?(ru?"Рост":"Rising"):
   result.direction==="DOWN"?(ru?"Снижение":"Falling"):
   result.direction==="RANGE"?(ru?"Диапазон":"Range"):(ru?"Не определена":"Unavailable");
 const evidence=ready&&close!==null ? objects.filter(o=>
   o.symbol===symbol&&o.interval===interval&&o.source===capabilities.candleSource&&
   o.confirmedAt<=close&&o.anchors.every(a=>a.confirmedAt<=close)&&
   (o.state==="ACTIVE"||o.state==="CONFIRMED")&&
   ["support_zone","resistance_zone","structure_event","fibonacci"].includes(o.kind)
 ).sort((a,b)=>b.priority.score-a.priority.score||b.confirmedAt-a.confirmedAt).slice(0,6):[];
 const last=result.latestPrice!=null&&Number.isFinite(result.latestPrice)&&result.latestPrice>0?
   formatVetoPrice(result.latestPrice):"—";
 const change=result.lastChangePct!=null&&Number.isFinite(result.lastChangePct)?
   `${result.lastChangePct>0?"+":""}${result.lastChangePct.toFixed(2)}%`:"—";
 const closeUtc=close!=null&&Number.isFinite(close)?
   new Date(close).toISOString().slice(0,16).replace("T"," ")+" UTC":"—";
 const atr=result.atr14!=null&&Number.isFinite(result.atr14)?formatVetoPrice(result.atr14):"—";
 const rsi=result.rsi14!=null&&Number.isFinite(result.rsi14)?result.rsi14.toFixed(1):"—";
 return <section className="vc167-overview" id="vc167-market-overview"
  aria-label={ru?"Технический обзор выбранного рынка":"Selected market technical overview"}
  data-v167-market-overview data-v167-venue={capabilities.venue}
  data-v167-data={ready?"verified":"unavailable"}>
  <header className="vc167-overview-header">
   <div className="vc167-overview-heading">
    <span><Activity size={14} aria-hidden="true"/> VETO / {ru?"РЫНОЧНЫЙ ОБЗОР":"MARKET OVERVIEW"}</span>
    <h2>{ru?"Что показывает график":"What the chart shows"}</h2>
    <p>{symbol} · {interval.toUpperCase()} · {capabilities.candleSource}</p>
   </div>
   <button type="button" onClick={onTop} className="vc167-overview-top">
    {ru?"К свечам":"Back to candles"} <ArrowUpRight size={15} aria-hidden="true"/>
   </button>
  </header>
  <div className="vc167-market-facts">
   <article>
    <small>{ru?"Последняя закрытая свеча":"Last confirmed close"}</small>
    <strong>{ready?last:"—"}</strong>
    <span>{ready?change:(ru?"Проверка данных":"Checking market data")}</span>
    <time>{closeUtc}</time>
   </article>
   <article>
    <small>{ru?"Рыночная структура":"Market structure"}</small>
    <strong>{ready?status:(ru?"Недоступна":"Unavailable")}</strong>
    <span>{ru?"Наблюдение, не прогноз":"Observation, not a forecast"}</span>
    <time>{result.rows.length} {ru?"закрытых свечей":"closed candles"}</time>
   </article>
   <article>
    <small>RSI 14</small>
    <strong>{ready?rsi:"—"}</strong>
    <span>{ru?"Импульс по закрытым свечам":"Closed-candle momentum"}</span>
   </article>
   <article>
    <small>ATR 14</small>
    <strong>{ready?atr:"—"}</strong>
    <span>{ru?"Наблюдаемая волатильность":"Observed volatility"}</span>
   </article>
  </div>
  <div className="vc167-overview-body">
   <div className="vc167-verified-levels">
    <div className="vc167-overview-subheading">
      <div><Layers3 size={17}/><strong>{ru?"Подтверждённые структуры":"Confirmed structures"}</strong></div>
      <small>{ru?"По выбранным свечам · без будущих данных":"Current candle source · no future data"}</small>
    </div>
    {!ready?<p className="vc167-overview-empty" role="status">
     {ru?"Данные инструмента ещё не подтверждены. Проверь источник или обнови свечи; уровни другого рынка не подставляются.":
      "Instrument data is not yet verified. Recheck the source; no other market's levels are substituted."}
    </p>:evidence.length===0?<p className="vc167-overview-empty">
     {ru?"На текущем срезе нет подтверждённых уровней. Мы не создаём их искусственно.":
      "No confirmed levels in this slice. We don't invent any."}
    </p>:<div className="vc167-overview-level-list">
      {evidence.map(o=><button type="button" key={o.id}
        data-v167-evidence={o.kind} onClick={()=>onInspect(o.id)}
        aria-label={`${chartObjectLabel(o,ru)} ${formatVetoPrice(o.price)}`}>
        <span className="vc167-level-kind">
         <i data-side={o.side} aria-hidden="true"/>
         <strong>{chartObjectLabel(o,ru)}</strong>
         <small>{o.state==="ACTIVE"?(ru?"Активен":"Active"):(ru?"Подтверждён":"Confirmed")}</small>
        </span>
        <span className="vc167-level-price">{formatVetoPrice(o.price)} <ArrowUpRight size={13}/></span>
       </button>)}
     </div>}
   </div>
   <aside className="vc167-overview-tools">
     <div className="vc167-overview-subheading">
       <div><Compass size={17}/><strong>{ru?"Продолжить исследование":"Explore this market"}</strong></div>
     </div>
     <p>{ru?"Разделы работают по конкретному инструменту и бирже. Откроются ниже графика.":
       "These sections use the selected instrument and its original venue; they open below the chart."}</p>
     <div className="vc167-research-links">
       <button type="button" onClick={()=>onOpen("scenarios")}>
         <ArrowUpRight size={17}/><span>{ru?"Сценарии":"Scenarios"}</span><ArrowRight size={14}/>
       </button>
       <button type="button" onClick={()=>onOpen("ask")}>
         <BookOpen size={17}/><span>Ask VETO</span><ArrowRight size={14}/>
       </button>
       <button type="button" onClick={()=>onOpen("memory")}>
         <Clock3 size={17}/><span>{ru?"Наблюдения":"Observations"}</span><ArrowRight size={14}/>
       </button>
     </div>
   </aside>
  </div>
  <footer className="vc167-overview-disclaimer">
   <ShieldCheck size={14}/>
   <span>{ru?"Проверенные закрытые свечи — не поток live-цен. Это техническое исследование, не торговый сигнал. Полный VETO Decision, серверная Memory и Paper Bot на этом рынке пока не подключены.":
     "Verified closed candles are not a live quote. Technical research only, not a trading signal. Full VETO Decision, server Memory and Paper Bot are not yet connected for this venue."}</span>
  </footer>
 </section>;
}
