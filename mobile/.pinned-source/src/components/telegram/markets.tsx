import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownUp, Check, ChevronDown, Expand, Minimize, RefreshCw, Search, SlidersHorizontal, Star } from "lucide-react";
import { VetoChartsCanvas } from "@/components/charts/veto-charts-canvas";
import { analyzeAutoChart, AUTO_CHART_INTERVALS } from "@/domain/auto-chart-analysis";
import type { ChartViewport } from "@/domain/chart-viewport";
import { formatVetoPrice } from "@/domain/veto-price-format";
import { marketTimeframes, telegramMarkets, type TelegramChart, type TelegramMarket, type TelegramQuote, type TelegramTimeframe } from "@/domain/veto-telegram-markets";
import { words, type Lang } from "./client";

import {marketPref,persistMarketPref,useMarketFeed} from "./market-feed";

const noop=()=>{};
const currency=(value:number)=>"$"+formatVetoPrice(value);
const time=(at:number,lang:Lang)=>new Date(at).toLocaleString(lang,{dateStyle:"medium",timeStyle:"short",timeZone:"UTC"})+" UTC";

export function SuperMarkets({lang,theme,quotes,full,onFull}:{lang:Lang;theme:"dark"|"light";quotes:TelegramQuote[];full:boolean;onFull:(next:boolean)=>void}){
  const [market,setMarket]=useState<TelegramMarket>(telegramMarkets[0]);
  const [interval,setInterval]=useState<TelegramTimeframe>("1h");
  const [fav,setFav]=useState<string[]>([]);
  const [favoritesOnly,setFavoritesOnly]=useState(false);
  const [query,setQuery]=useState("");
  const [ema,setEma]=useState(false);
  const [clock,setClock]=useState(0);
  const [viewport,setViewport]=useState<ChartViewport>({count:42,endTime:null});
  const picker=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    setMarket(telegramMarkets.find(m=>m.id===marketPref<string>("veto-tg-selected-market",""))??telegramMarkets[0]);
    const span=marketTimeframes.find(i=>i===marketPref<string>("veto-tg-timeframe",""));
    if(span)setInterval(span);
    const list=marketPref<unknown>("veto-tg-watchlist",[]);
    if(Array.isArray(list))setFav(list.filter(id=>telegramMarkets.some(m=>m.id===id)));
    setClock(Date.now());
    const timer=setIntervalForClock();
    function setIntervalForClock(){return window.setInterval(()=>{if(!document.hidden)setClock(Date.now());},10_000);}
    return ()=>clearInterval(timer);
  },[]);
  const feed=useMarketFeed<TelegramChart>("instrument="+market.id+"&interval="+interval);
  const chart=feed.value;
  const now=Math.max(clock,chart?.observedAt??0);
  const result=useMemo(()=>analyzeAutoChart(chart?.rows??[],interval,chart?.observedAt??0),[chart,interval]);
  const quote=quotes.find(item=>item.id===market.id);
  const closed=result.rows.at(-1);
  const old=!!chart&&(chart.stale||feed.failed||now-chart.observedAt>145_000);
  const cadence=full?66:42;
  const updateFrame=(next:TelegramTimeframe)=>{
    setInterval(next);persistMarketPref("veto-tg-timeframe",next);setViewport({count:cadence,endTime:null});
  };
  const choose=(next:TelegramMarket)=>{
    setMarket(next);persistMarketPref("veto-tg-selected-market",next.id);
    setViewport({count:cadence,endTime:null});picker.current?.close();
  };
  const lastGap=!!closed&&(chart?.observedAt??0)-closed.closeTime>AUTO_CHART_INTERVALS[interval]*2;
  const freshForming=chart?.forming&&!old&&chart.forming.closeTime>=now?{row:chart.forming,source:"snapshot" as const}:null;
  const filtered=telegramMarkets.filter(m=> (!favoritesOnly||fav.includes(m.id))&&
    (m.name+" "+m.symbol+" "+m.venue+" "+m.pair).toLowerCase().includes(query.trim().toLowerCase()));
  function toggle(){
    const next=fav.includes(market.id)?fav.filter(id=>id!==market.id):[...fav,market.id];
    setFav(next);persistMarketPref("veto-tg-watchlist",next);
  }
  return <section className="tg-market-screen" data-full={full||undefined}>
    <div className="tg-heading tg-market-controls">
      <button className="tg-control tg-market-picker" onClick={()=>{setQuery("");picker.current?.showModal();}}><span className="tg-symbol-avatar">{market.symbol[0]}</span>
        <span><b>{market.symbol} / USD</b><small>{market.venue} · {market.pair}</small></span><ChevronDown size={16}/></button>
      <div className="tg-actions">
        <button className="tg-icon" aria-label={words(lang,"Favorite","Избранное")} aria-pressed={fav.includes(market.id)} onClick={toggle}><Star size={18} fill={fav.includes(market.id)?"currentColor":"none"}/></button>
        <button className="tg-icon" aria-label={full?words(lang,"Exit fullscreen chart","Свернуть график"):words(lang,"Fullscreen chart","График на весь экран")}
          onClick={()=>{onFull(!full);setViewport(v=>({...v,count:full?42:66}));}}>{full?<Minimize size={18}/>:<Expand size={18}/>}</button>
      </div>
    </div>
    <div className="tg-price-line"><strong>{quote?currency(quote.price):"—"}</strong>
      <div><small>{words(lang,"Pool price · USD","Цена пула · USD")}</small>
        {quote?.change24h!=null&&<span data-direction={quote.change24h>=0?"up":"down"}>{quote.change24h>0?"+":""}{quote.change24h.toFixed(2)}% <small>24h</small></span>}</div>
      {quote&&(quote.stale||now-quote.observedAt>145_000)&&<span className="tg-status">{words(lang,"Delayed","Задержка")}</span>}
    </div>
    <div className="tg-chart-frame">
      <div className="tg-chart-settings">
        <div className="tg-segment" role="group" aria-label={words(lang,"Timeframe","Таймфрейм")}>
          {marketTimeframes.map(tf=><button key={tf} aria-pressed={interval===tf} onClick={()=>updateFrame(tf)}>{tf}</button>)}
        </div>
        <button className="tg-icon" aria-label="EMA 20 / 50" title="EMA 20 / 50" aria-pressed={ema} onClick={()=>setEma(v=>!v)}><SlidersHorizontal size={16}/></button>
      </div>
      <div className="tg-veto-chart" data-theme={theme}>
        <VetoChartsCanvas key={market.id+interval} result={result} openCandle={freshForming}
          liveMidPrice={null} interval={interval} objects={[]} selectedId={null} onSelect={noop}
          viewport={viewport} onViewport={setViewport} ema={ema} drawings={[]} drawingTool="cursor"
          onDrawingTool={noop} onUndoDrawing={noop} canUndoDrawing={false} onShowDrawings={noop}
          onCreateDrawing={noop} onMoveDrawingAnchor={noop} canEditDrawings={false}
          selectedDrawingId={null} onSelectDrawing={noop} ru={lang==="ru"} waiting={!chart&&!feed.failed}
          sourceFailed={feed.failed} replaying={false} scenario={null} scenarios={[]} scenarioEvidenceObject={null}
          onScenarioSelect={noop} onScenarioEvidence={noop} onScenarioDismiss={noop}
          onCandleReplay={noop} replayAvailable={false} focused={full} layout="mini-app" theme={theme}/>
      </div>
      <div className="tg-chart-source"><span className="tg-status">{old||lastGap?words(lang,"Delayed","Задержка"):chart?words(lang,"REST snapshot","Снимок REST"):words(lang,"Data unavailable","Нет данных")}</span>
        <small>GeckoTerminal · {market.venue}</small>
        <button className="tg-icon" aria-label={words(lang,"Refresh market","Обновить график")} onClick={feed.retry}><RefreshCw size={15}/></button></div>
    </div>
    <div className="tg-market-evidence tg-panel">
      <h2>{words(lang,"Market evidence","Рыночные наблюдения")}</h2>
      <dl className="tg-dl"><dt>{words(lang,"Last closed bar","Последняя закрытая свеча")}</dt><dd>{closed?currency(closed.close):"—"}</dd>
        <dt>{words(lang,"Candle close time","Время закрытия свечи")}</dt><dd>{closed?time(closed.closeTime,lang):"—"}</dd>
        <dt>{words(lang,"Chart fetched","График получен")}</dt><dd>{chart?time(chart.observedAt,lang):"—"}</dd>
        <dt>{words(lang,"Pool quote fetched","Цена пула получена")}</dt><dd>{quote?time(quote.observedAt,lang):"—"}</dd>
        <dt>{words(lang,"RSI 14 / closed bars","RSI 14 / закрытые свечи")}</dt><dd>{result.rsi14?.toFixed(1)??"—"}</dd></dl>
      <p>{words(lang,"Candles and volume are in USD. Pool price is a separate observation from the candle close.","Свечи и объём показаны в USD. Цена пула и закрытие свечи получены отдельно.")}</p>
    </div>
    <dialog ref={picker} className="tg-sheet" aria-label={words(lang,"Choose market","Выбрать рынок")} onClick={e=>{if(e.target===e.currentTarget)picker.current?.close();}}>
      <div className="tg-sheet-inner">
        <div className="tg-heading"><h2>{words(lang,"Markets","Рынки")}</h2><button className="tg-control" onClick={()=>picker.current?.close()}>{words(lang,"Close","Закрыть")}</button></div>
        <label className="tg-search"><Search size={17}/><input aria-label={words(lang,"Search market","Поиск рынка")} placeholder="TON, NOT…" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <button className="tg-control" aria-pressed={favoritesOnly} onClick={()=>setFavoritesOnly(v=>!v)}><Star size={15}/>{words(lang,"Watchlist","Избранное")}</button>
        {filtered.map(m=><button className="tg-market-row" key={m.id} onClick={()=>choose(m)}>
          <span className="tg-symbol-avatar">{m.symbol[0]}</span><span><b>{m.symbol} / USD</b><small>{m.venue} · {m.pair}</small></span>
          {m.id===market.id?<Check size={18}/>:<ArrowDownUp size={15}/>}</button>)}
        {!filtered.length&&<p>{words(lang,"No matching markets","Рынки не найдены")}</p>}
      </div>
    </dialog>
  </section>;
}
