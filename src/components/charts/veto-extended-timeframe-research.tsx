import {useEffect,useMemo,useState} from "react";
import type {VetoMarket} from "@/domain/veto-market-catalog";
import {analyzeNativeFixedChart,MIN_AUTO_CHART_READY_BARS} from "@/domain/auto-chart-analysis";
import {buildNativeChartEvidence} from "@/domain/chart-renderer-evidence";
import {chartObjectLabel,visibleChartObjects,type ChartMode} from "@/domain/chart-intelligence";
import {buildNativeFixedReplayWindow,freezeChartReplayCandles} from "@/domain/auto-chart-replay";
import {isChartCloseCurrent,isChartSourceFetchRecent} from "@/domain/chart-source-receipt";
import {isTerminalTimeframe} from "@/domain/chart-timeframe-preferences";
import {WORKSPACE_INTERVALS,type WorkspaceInterval} from "@/domain/chart-workspace";
import {sameChartViewport,type ChartViewport} from "@/domain/chart-viewport";
import type {Candle} from "@/data/market/market-intelligence";
import {formatVetoPrice} from "@/domain/veto-price-format";
import {VetoChartsCanvas} from "./veto-charts-canvas";
import {useComparisonCandles} from "./veto-chart-workspace";

const noop=()=>{};
const layers=["levels","ema","fibonacci","pivots","trendlines","structure"] as const;
export function VetoExtendedTimeframeResearch({market,interval,onInterval,onExit,ru,theme}:{
 market:VetoMarket|null;interval:WorkspaceInterval;onInterval:(tf:WorkspaceInterval)=>void;onExit:()=>void;ru:boolean;theme:"dark"|"light";
}){
 const venue=market?.venue==="Binance"?(market.binanceMarket==="spot"?"binance-spot":"binance-usdm"):"hyperliquid";
 const snapshot=useComparisonCandles(market?.coin??null,interval,!!market,240);
 const [clock,setClock]=useState(()=>Date.now());
 const [viewport,setViewport]=useState<ChartViewport>({count:84,endTime:null});
 const [mode,setMode]=useState<ChartMode>("intelligence");
 const [selected,setSelected]=useState<string|null>(null);
 const [replay,setReplay]=useState<{rows:Candle[];fetchedAt:number;index:number}|null>(null);
 useEffect(()=>{const t=window.setInterval(()=>setClock(Date.now()),5000);return()=>window.clearInterval(t)},[]);
 const now=Math.max(clock,snapshot.fetchedAt??0);
 const current=!!market&&snapshot.status==="current"&&isChartSourceFetchRecent(snapshot.fetchedAt??0,now)&&isChartCloseCurrent(snapshot.rows.at(-1)?.closeTime??null,interval,now);
 const historical=useMemo(()=>replay?buildNativeFixedReplayWindow(replay.rows,replay.index,replay.fetchedAt,venue,interval):null,[replay,venue,interval]);
 const raw=historical?.candles??snapshot.rows;
 const asOf=historical?.asOf??now;
 const result=useMemo(()=>analyzeNativeFixedChart(raw,venue,interval,asOf),[raw,venue,interval,asOf]);
 const verified=!!market&&(replay?historical?.cursor!==-1:current)&&result.status==="READY";
 const evidence=useMemo(()=>verified&&market?buildNativeChartEvidence(raw,market.coin,venue,interval,asOf):null,[verified,market,raw,venue,interval,asOf]);
 const objects=useMemo(()=>visibleChartObjects(evidence?.objects??[],mode,[...layers],selected),[evidence,mode,selected]);
 const focused=evidence?.objects.find(o=>o.id===selected);
 const plotResult=evidence?.result??{...result,status:result.rows.length?"STALE" as const:"INSUFFICIENT" as const};
 function startReplay(stamp:number){
   const rows=replay?.rows??snapshot.rows, fetchedAt=replay?.fetchedAt??snapshot.fetchedAt??0;
   const index=rows.findIndex(row=>row.closeTime===stamp);
   if(index<MIN_AUTO_CHART_READY_BARS-1||(!replay&&!current)||buildNativeFixedReplayWindow(rows,index,fetchedAt,venue,interval).cursor<0)return;
   setReplay({rows:replay?.rows??freezeChartReplayCandles(rows),fetchedAt,index});
   setSelected(null);setViewport(v=>({...v,endTime:null}));
 }
 return <section className="vcp-extended-research" data-vcp-extended-research={interval} data-research-trade-authorized="false">
  <header className="vcp-extended-header">
   <div><strong>{market?market.base+"/"+market.quote: "—"} · {interval.toUpperCase()}</strong><small>{market?.venue??"—"} · {ru?"Исследование · закрытые свечи":"Research · closed candles"}</small></div>
   <button type="button" onClick={onExit}>{ru?"Вернуться в терминал":"Return to terminal"}</button>
  </header>
  <p role="note">{ru?"Расширенные интервалы: анализ и Replay. Торговые сценарии, ордера и сохранение рисунков пока недоступны.":"Extended intervals: analysis and Replay. Trading scenarios, orders and saved drawings are not available yet."}</p>
  <div className="vcp-extended-controls">
   <label>{ru?"Интервал":"Timeframe"} <select aria-label={ru?"Расширенный интервал":"Extended timeframe"} value={interval} onChange={e=>{const tf=WORKSPACE_INTERVALS.find(x=>x===e.target.value);if(tf)onInterval(tf);}}>{WORKSPACE_INTERVALS.filter(tf=>!isTerminalTimeframe(tf)).map(tf=><option key={tf} value={tf}>{tf.toUpperCase()}</option>)}</select></label>
   <div role="group" aria-label={ru?"Режим графика":"Chart mode"}>{([["clean","Clean"],["intelligence","Smart"],["forensic","Pro"]] as const).map(([value,label])=><button type="button" key={value} aria-pressed={mode===value} onClick={()=>{setMode(value);setSelected(null)}}>{label}</button>)}</div>
   <span role="status" data-vcp-extended-state={evidence?(replay?"replay":"ready"):snapshot.status==="loading"?"loading":"withheld"}>{evidence?(replay?"Replay":ru?"Свечи подтверждены":"Closed bars verified"):snapshot.status==="loading"?(ru?"Загрузка":"Loading"):(ru?"Данные не подтверждены":"Data unverified")}</span>
  </div>
  <VetoChartsCanvas result={plotResult} openCandle={null} liveMidPrice={null} interval={interval}
    objects={objects} selectedId={selected} onSelect={setSelected} viewport={viewport} onViewport={next=>setViewport(v=>sameChartViewport(v,next)?v:next)}
    ema={mode!=="clean"} drawings={[]} drawingTool="cursor" canAddDrawing={false} canEditDrawings={false}
    onDrawingTool={noop} onUndoDrawing={noop} canUndoDrawing={false} onShowDrawings={noop} onCreateDrawing={noop} onMoveDrawingAnchor={noop}
    selectedDrawingId={null} onSelectDrawing={noop} ru={ru} waiting={!replay&&snapshot.status==="loading"} sourceFailed={!replay&&snapshot.status==="unavailable"}
    replaying={!!replay} scenario={null} scenarios={[]} scenarioEvidenceObject={null} onScenarioSelect={noop} onScenarioEvidence={noop} onScenarioDismiss={noop}
    onCandleReplay={startReplay} replayAvailable={(!!replay||current)&&raw.length>=MIN_AUTO_CHART_READY_BARS} focused={false} theme={theme}/>
  {replay&&<div className="vcp-extended-controls" data-vcp-extended-replay>
    <button type="button" disabled={replay.index<=MIN_AUTO_CHART_READY_BARS-1} onClick={()=>startReplay(replay.rows[replay.index-1]!.closeTime)}>−1</button>
    <input aria-label="Replay" type="range" min={MIN_AUTO_CHART_READY_BARS-1} max={replay.rows.length-1} value={replay.index} onChange={e=>startReplay(replay.rows[Number(e.target.value)]!.closeTime)}/>
    <button type="button" disabled={replay.index>=replay.rows.length-1} onClick={()=>startReplay(replay.rows[replay.index+1]!.closeTime)}>+1</button>
    <button type="button" onClick={()=>{setReplay(null);setSelected(null);setViewport(v=>({...v,endTime:null}))}}>{ru?"Выйти из Replay":"Exit Replay"}</button>
  </div>}
  {evidence&&<div className="vcp-extended-context"><span>RSI 14 · {result.rsi14?.toFixed(1)??"—"}</span><span>ATR 14 · {formatVetoPrice(result.atr14)}</span><span>{ru?"Свечей":"Bars"} · {result.rows.length}</span><time dateTime={new Date(evidence.context.asOf).toISOString()}>{new Date(evidence.context.asOf).toISOString().slice(0,16).replace("T"," ")} UTC</time></div>}
  {focused&&<aside className="vcp-extended-context" data-vcp-extended-object={focused.id}><strong>{chartObjectLabel(focused,ru)} · {formatVetoPrice(focused.price)}</strong><span>{focused.source} · {focused.interval.toUpperCase()}</span><span>{ru?"Подтверждение":"Confirmed"} · {new Date(focused.confirmedAt).toISOString()}</span><span>{ru?"Свечей доказательства":"Evidence candles"}: {focused.candleRefs.length}</span><button type="button" onClick={()=>setSelected(null)}>{ru?"Закрыть":"Close"}</button></aside>}
 </section>;
}
