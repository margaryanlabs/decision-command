import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import type { VetoMarket } from "@/domain/veto-market-catalog";
import { extendedIntervals, extendedSpan, extendedVenue, type ExtendedInterval } from "@/domain/chart-extended-view";
import { marketDisplayName } from "@/domain/veto-market-catalog";
import { useExtendedChartFeed } from "./use-extended-chart-feed";
import {VetoObservedPriceMarks} from "./veto-observed-price-marks";
import {v79BatchCandlePaths} from "@/domain/veto-charts-v79-svg-batch";
import {chartPriceScale,chartClosePaths,chartOhlcPaths,observationPlotWindow,heikinAshiDisplay,type ChartScaleMode,type ChartPlotType} from "@/domain/chart-display-geometry";
import "./veto-extended-chart.css";

export function VetoExtendedChart({ market, initial, ru, onClose }: {
  market: VetoMarket; initial: ExtendedInterval; ru: boolean; onClose: () => void;
}) {
  const [interval,setInterval]=useState(initial);
  const [count,setCount]=useState(80);
  const [scaleMode,setScaleMode]=useState<ChartScaleMode>("linear");
  const [plotType,setPlotType]=useState<ChartPlotType>("candles");
  const [cursor,setCursor]=useState<number|null>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const title=useId();
  const feed=useExtendedChartFeed(market,interval);
  const available=extendedIntervals(market);
  const venue=extendedVenue(market);
  const span=venue?extendedSpan(venue,interval):null;
  useEffect(()=>{
    const node=dialog.current;
    if(!node)return;
    node.showModal();
    return()=>{if(node.open)node.close();};
  },[]);
  const {closed,forming,start,slots}=useMemo(()=>observationPlotWindow(feed.rows,feed.forming,span??0,count),[feed.rows,feed.forming,span,count]);
  const visible=forming?[...closed,forming]:closed;
  const last=visible.at(-1);
  const haRows=useMemo(()=>plotType==="heikin-ashi"?heikinAshiDisplay(feed.rows,span??0):[],[plotType,feed.rows,span]);
  const displayClosed=plotType==="heikin-ashi"?haRows.filter(row=>row.openTime>=start):closed;
  const displayForming=forming?(plotType==="heikin-ashi"?heikinAshiDisplay([...feed.rows,forming],span??0).at(-1)??null:forming):null;
  const extent=[...visible,...displayClosed,...(displayForming?[displayForming]:[])];
  const low=Math.min(...extent.map(row=>row.low)),high=Math.max(...extent.map(row=>row.high));

  const px=720,py=350,left=14,right=84,plot=px-left-right;
  const step=plot/Math.max(1,Math.min(count,slots));
  const x=(time:number)=>left+((time-start)/(span??1)+.5)*step;
  const scale=chartPriceScale({low,high,top:14,bottom:py-32,zoom:1,mode:scaleMode,reference:closed[0]?.close??(scaleMode!=="percent"?forming?.open??NaN:NaN)});
  const y=(price:number)=>scale?.y(price)??0;
  const batch=scale?v79BatchCandlePaths(displayClosed,{x:i=>x(displayClosed[i]!.openTime),y,firstIndex:0,bar:Math.max(1,step*.64),volumeBottom:py-32,volumeHeight:0,maxVolume:Math.max(1,...closed.map(row=>row.volume))}):null;
  const closePaths=scale&&span&&(plotType==="line"||plotType==="area")?chartClosePaths(closed,span,0,i=>x(closed[i]!.openTime),y,py-32):null;
  const ohlcPaths=scale&&plotType==="bars"?chartOhlcPaths(closed,0,i=>x(closed[i]!.openTime),y,Math.max(1,step*.64)):null;
  const format=(price:number)=>Number.isFinite(price)?price.toLocaleString("en-US",{maximumSignificantDigits:8}):"—";
  const date=(time:number)=>new Date(time).toLocaleString(ru?"ru-RU":"en-GB",{timeZone:"UTC",...(span&&span>=3600000?{month:"short",day:"numeric"}:{}),hour12:false,hour:"2-digit",minute:"2-digit",second:interval.endsWith("s")?"2-digit":undefined});
  const active=visible.find(row=>row.openTime===cursor)??last;
  const phase={loading:ru?"Загрузка":"Loading",snapshot:ru?"Снимок данных":"Snapshot",live:ru?"Поток подключён":"Stream connected",reconnecting:ru?"Переподключение":"Reconnecting",unavailable:ru?"Источник недоступен":"Source unavailable",stale:ru?"История устарела":"History stale"}[feed.phase];
  const derived=interval.endsWith("s")&&interval!=="1s";
  return <dialog ref={dialog} className="vcp-extended-dialog" aria-labelledby={title}
    onCancel={event=>{event.preventDefault();event.stopPropagation();onClose();}}
    onKeyDown={event=>{if(event.key==="Escape")event.stopPropagation();}}>
    <div className="vcp-extended-shell">
      <header>
        <div><small>{ru?"Расширенные таймфреймы · Наблюдение":"Extended intervals · Observation"}</small>
          <h2 id={title}>{market.base}/{market.quote} <span>{market.venue} · {market.kind==="spot"?"Spot":"Perpetual"}</span></h2>
          <small>{marketDisplayName(market)}</small>
        </div>
        <button type="button" aria-label={ru?"Закрыть график":"Close chart"} onClick={onClose}><X size={20}/></button>
      </header>
      <div className="vcp-extended-controls" role="group" aria-label={ru?"Интервалы":"Intervals"}>
        {available.map(tf=><button key={tf} type="button" aria-pressed={interval===tf} onClick={()=>{setInterval(tf);setCursor(null);}}>{tf}</button>)}
      </div>
      <div className="vcp-display-controls"><label>{ru?"Тип":"Type"} <select aria-label={ru?"Тип графика":"Chart type"} value={plotType} onChange={e=>setPlotType(e.target.value as ChartPlotType)}><option value="candles">{ru?"Свечи":"Candles"}</option><option value="bars">OHLC</option><option value="line">{ru?"Линия":"Line"}</option><option value="area">{ru?"Область":"Area"}</option><option value="heikin-ashi">Heikin Ashi</option></select></label><label>{ru?"Шкала":"Scale"} <select aria-label={ru?"Ценовая шкала":"Price scale"} value={scaleMode} onChange={e=>setScaleMode(e.target.value as ChartScaleMode)}><option value="linear">{ru?"Линейная":"Linear"}</option><option value="log">Log</option><option value="percent">%</option></select></label>{plotType==="heikin-ashi"&&<small>{ru?"Синтетические свечи · реальные OHLCV выше.":"Synthetic candles · actual OHLCV above."}</small>}{scaleMode==="percent"&&scale&&<small>0% · {format(scale.reference)}</small>}</div>
      <div className="vcp-extended-status" role="status">
        <span>{phase}</span><span>{feed.receivedAt?date(feed.receivedAt)+" UTC":"—"}</span>
        <span>{derived?(ru?"Из закрытых свечей 1s":"From closed 1s bars"):(ru?"Нативные свечи":"Native candles")}</span>
      </div>
      {feed.phase==="stale"&&<p role="status">{ru?"Последняя закрытая свеча не подтверждена. Показана доступная история, не актуальная котировка.":"The latest settled candle is missing. Showing available history, not a current quote."}</p>}
      {active&&<div className="vcp-extended-ohlcv">
        <strong>{format(active.close)}</strong>
        <span>O {format(active.open)}</span><span>H {format(active.high)}</span><span>L {format(active.low)}</span>
        <span>C {format(active.close)}</span><span>V {format(active.volume)}</span>
        <small>{date(active.openTime)} UTC · {forming?.openTime===active.openTime?(ru?"Формируется":"Forming"):(ru?"Закрыта":"Closed")}</small>
      </div>}
      <div className="vcp-extended-plot">
      {visible.length>0&&span&&scale?<svg viewBox={`0 0 ${px} ${py}`} role="img" aria-label={ru?"Свечной график наблюдаемых данных":"Observed candlestick chart"}>
        {scale.ticks.map((price,i)=><g key={i}>
          <line x1={left} x2={px-right} y1={y(price)} y2={y(price)} stroke="currentColor" opacity=".12"/>
          <text x={px-right+6} y={y(price)+4} fill="currentColor" fontSize="10">{scaleMode==="percent"?scale.percent(price).toFixed(2)+"%":format(price)}</text>
        </g>)}
        <VetoObservedPriceMarks plotType={plotType} batch={batch} closePaths={closePaths} ohlcPaths={ohlcPaths} bull="var(--v19-ink-bull,#61BDA9)" bear="var(--v19-ink-bear,#D4828B)" neutral="currentColor"/>
        {displayForming&&(()=>{const forming=displayForming;const cx=x(forming.openTime),ink=forming.close>=forming.open?"var(--v19-ink-bull,#61BDA9)":"var(--v19-ink-bear,#D4828B)",prior=closed.at(-1);
          return <g opacity=".65" strokeDasharray="2 2" data-forming-bar>
            {plotType==="line"||plotType==="area"?(prior&&prior.openTime+span===forming.openTime?<line x1={x(prior.openTime)} x2={cx} y1={y(prior.close)} y2={y(forming.close)} stroke="currentColor"/>:<circle cx={cx} cy={y(forming.close)} r="2" fill="currentColor"/>):<>
             <line x1={cx} x2={cx} y1={y(forming.high)} y2={y(forming.low)} stroke={ink}/>
             {plotType==="bars"?<path d={`M${cx-step*.32},${y(forming.open)} H${cx} M${cx},${y(forming.close)} H${cx+step*.32}`} stroke={ink} fill="none"/>:<rect x={cx-step*.32} y={Math.min(y(forming.open),y(forming.close))} width={step*.64} height={Math.max(1,Math.abs(y(forming.open)-y(forming.close)))} fill={ink} stroke={ink}/>}
            </>}
          </g>;
        })()}
        {visible.map(row=><g key={row.openTime} onPointerEnter={()=>setCursor(row.openTime)} onPointerDown={()=>setCursor(row.openTime)}>
          <rect x={x(row.openTime)-step/2} y="0" width={step} height={py-22} fill="transparent"/>
          {cursor===row.openTime&&<line x1={x(row.openTime)} x2={x(row.openTime)} y1="14" y2={py-32} stroke="currentColor" strokeDasharray="3 4" opacity=".6"/>}
        </g>)}
        {[0,1,2,3].map(i=>{const time=start+Math.round((Math.min(count,slots)-1)*i/3)*span;return <text key={i} x={x(time)} y={py-8} textAnchor="middle" fill="currentColor" fontSize="10">{date(time)}</text>;})}
      </svg>:<p role="status">{feed.phase==="loading"?(ru?"Получаем свечи…":"Fetching candles…"):(ru?"Нет подтверждённых свечей для отображения.":"No verified candles to display.")}</p>}
      </div>
      <footer><span>{ru?"Только наблюдение. Decision Engine, Paper Bot и HELIX используют прежние проверенные интервалы.":"Observation only. Decision Engine, Paper Bot and HELIX retain their existing verified intervals."}</span>
        <div><button type="button" aria-label={ru?"Уменьшить масштаб":"Zoom out"} disabled={count>=120} onClick={()=>setCount(n=>Math.min(120,n+20))}><Minus size={17}/></button>
          <button type="button" aria-label={ru?"Увеличить масштаб":"Zoom in"} disabled={count<=20} onClick={()=>setCount(n=>Math.max(20,n-20))}><Plus size={17}/></button></div>
      </footer>
    </div>
  </dialog>;
}
