import {lazy,Suspense,useEffect,useMemo,useState} from "react";
import {VetoChartStudies} from "./veto-chart-studies";
import type {ChartStudy} from "@/domain/chart-studies";
import type {VetoMarket} from "@/domain/veto-market-catalog";
import {analyzeNativeFixedChart,MIN_AUTO_CHART_READY_BARS,type AutoChartInterval} from "@/domain/auto-chart-analysis";
import {buildNativeChartEvidence,nativeEvidenceMatchesClose} from "@/domain/chart-renderer-evidence";
import {v60VisualMode,v60VisualPreset} from "@/domain/veto-charts-v60-display";
import {chartObjectLabel,visibleChartObjects,type ChartMode,type ChartLayer} from "@/domain/chart-intelligence";
import {buildNativeFixedReplayWindow,freezeChartReplayCandles} from "@/domain/auto-chart-replay";
import {isChartCloseCurrent,isChartSourceFetchRecent} from "@/domain/chart-source-receipt";
import {workspaceMarketVenue,type WorkspaceInterval} from "@/domain/chart-workspace";
import type {ChartCandleVenue} from "@/domain/chart-native-intervals";
import {researchViewportPreference,sameChartViewport,type ChartViewport} from "@/domain/chart-viewport";
import type {Candle} from "@/data/market/market-intelligence";
import {formatVetoPrice} from "@/domain/veto-price-format";
import {VetoChartsCanvas} from "./veto-charts-canvas";
import {useComparisonCandles} from "./veto-chart-workspace";
import {VetoProfessionalTimeframes} from "./veto-professional-timeframes";

const NativeChart=lazy(()=>import("./veto-terminal-native-preview"));
const noop=()=>{};
type Presentation={mode:ChartMode;layers:ChartLayer[];studies:ChartStudy[];viewport:ChartViewport;researchRenderer?:"svg"|"canvas"};
type ResearchProps={
 presentation:Presentation;onPresentation:(patch:Partial<Presentation>)=>void;
 market:VetoMarket|null;interval:WorkspaceInterval;onInterval:(tf:WorkspaceInterval)=>void;onTerminalInterval:(tf:AutoChartInterval)=>void;onExit:()=>void;ru:boolean;theme:"dark"|"light";
};
export function VetoExtendedTimeframeResearch(props:ResearchProps){
 const {market,interval,ru,onExit}=props;
 const venue=workspaceMarketVenue(market);
 if(!market||!venue)return <section className="vcp-extended-research" data-vcp-extended-research={interval} data-research-trade-authorized="false">
   <header className="vcp-extended-header"><span role="status">{ru?"Источник не подтверждён":"Source not verified"}</span><button type="button" onClick={onExit}>{ru?"Вернуться в терминал":"Return to terminal"}</button></header>
 </section>;
 // Source revalidation/removal and exact venue changes must discard local
 // evidence, selected objects, viewport and frozen Replay before rendering.
 return <VerifiedResearch key={JSON.stringify([venue,market.coin,interval])} {...props} market={market} venue={venue}/>;
}
function VerifiedResearch({market,venue,interval,onInterval,onTerminalInterval,onExit,ru,theme,presentation,onPresentation}:ResearchProps&{market:VetoMarket;venue:ChartCandleVenue}){
 const snapshot=useComparisonCandles(market.coin,interval,true,240);
 const [clock,setClock]=useState(()=>Date.now());
 const [viewport,setViewport]=useState<ChartViewport>(()=>researchViewportPreference(presentation.viewport));
 const {mode,layers,studies}=presentation;
 const [selected,setSelected]=useState<string|null>(null);
 const renderer=presentation.researchRenderer??"svg";
 const setRenderer=(next:"svg"|"canvas")=>onPresentation({researchRenderer:next});

 const [replay,setReplay]=useState<{rows:Candle[];fetchedAt:number;index:number}|null>(null);
 const updateViewport=(next:ChartViewport)=>{
   setViewport(v=>sameChartViewport(v,next)?v:next);
   if(replay)return;
   const preference=researchViewportPreference(next);
   if(!sameChartViewport(researchViewportPreference(presentation.viewport),preference))onPresentation({viewport:preference});
 };
 useEffect(()=>{const t=window.setInterval(()=>setClock(Date.now()),5000);return()=>window.clearInterval(t)},[]);
 const now=Math.max(clock,snapshot.fetchedAt??0);
 const current=!!market&&snapshot.status==="current"&&isChartSourceFetchRecent(snapshot.fetchedAt??0,now)&&isChartCloseCurrent(snapshot.rows.at(-1)?.closeTime??null,interval,now);
 const historical=useMemo(()=>replay?buildNativeFixedReplayWindow(replay.rows,replay.index,replay.fetchedAt,venue,interval):null,[replay,venue,interval]);
 const raw=historical?.candles??snapshot.rows;
 const asOf=historical?.asOf??now;
 const result=useMemo(()=>analyzeNativeFixedChart(raw,venue,interval,asOf),[raw,venue,interval,asOf]);
 const expectedClose=replay?replay.rows[replay.index]?.closeTime:snapshot.rows.at(-1)?.closeTime;
 const verified=(replay?historical!==null&&historical.cursor===replay.index:current)&&nativeEvidenceMatchesClose(result,expectedClose,asOf,!!replay);
 const evidence=useMemo(()=>verified&&market?buildNativeChartEvidence(raw,market.coin,venue,interval,asOf):null,[verified,market,raw,venue,interval,asOf]);
 const objects=useMemo(()=>visibleChartObjects(evidence?.objects??[],mode,[...layers],selected),[evidence,mode,layers,selected]);
 const focused=evidence?.objects.find(o=>o.id===selected);
 const sliceKey=useMemo(()=>evidence?JSON.stringify([evidence.context,!!replay,evidence.result.rows]):"",[evidence,!!replay]);
 const canReplayAt=(stamp:number)=>!!evidence&&evidence.result.rows.findIndex(row=>row.closeTime===stamp)>=MIN_AUTO_CHART_READY_BARS-1;
 const plotResult=evidence?.result??{...result,status:result.rows.length?"STALE" as const:"INSUFFICIENT" as const};
 function startReplay(stamp:number){
   if(!evidence)return;
   // Freeze the exact contiguous, validated closed prefix actually used by
   // Intelligence, not the wider transport response or malformed older rows.
   const rows=replay?.rows??evidence.result.rows, fetchedAt=replay?.fetchedAt??snapshot.fetchedAt??0;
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
   <VetoProfessionalTimeframes ru={ru} interval={interval} onChange={onTerminalInterval} onResearch={onInterval}/>
   <div role="group" aria-label={ru?"Режим графика":"Chart mode"}>{([["clean","Clean"],["smart","Smart"],["pro","Pro"]] as const).map(([value,label])=><button type="button" key={value} aria-pressed={v60VisualMode(mode)===value} onClick={()=>{onPresentation(v60VisualPreset(value));setSelected(null)}}>{label}</button>)}</div>
   {!replay&&<button type="button" data-vcp-research-replay-start disabled={!evidence||evidence.result.rows.length<=MIN_AUTO_CHART_READY_BARS} onClick={()=>{const stamp=evidence?.result.rows.at(-2)?.closeTime;if(stamp!==undefined)startReplay(stamp)}}>Replay</button>}
   <span role="status" data-vcp-extended-state={evidence?(replay?"replay":"ready"):snapshot.status==="loading"?"loading":"withheld"}>{evidence?(replay?"Replay":ru?"Свечи подтверждены":"Closed bars verified"):snapshot.status==="loading"?(ru?"Загрузка":"Loading"):(ru?"Данные не подтверждены":"Data unverified")}</span>
  </div>
  <div className="vcp-extended-controls" role="group" aria-label={ru?"Движок графика":"Chart renderer"}>
    <button type="button" data-vcp-research-renderer="svg" aria-pressed={renderer==="svg"} onClick={()=>setRenderer("svg")}>SVG</button>
    <button type="button" data-vcp-research-renderer="canvas" aria-pressed={renderer==="canvas"} disabled={!evidence} onClick={()=>setRenderer("canvas")}>Canvas · Preview</button>
  </div>
  <VetoChartStudies studies={studies} onChange={next=>onPresentation({studies:next})} ru={ru}/>
  {renderer==="canvas"&&evidence?<Suspense fallback={<p role="status">{ru?"Загрузка Canvas…":"Loading Canvas…"}</p>}>
    <NativeChart result={evidence.result} objects={objects} registry={evidence.objects} context={evidence.context} sliceKey={sliceKey}
      viewport={viewport} onViewport={updateViewport} selectedId={selected} onEvidence={setSelected}
      studies={studies} ru={ru} drawings={[]} selectedDrawingId={null} scenario={null} replaying={!!replay}
      liveMidPrice={null} openCandle={null} ema={mode!=="clean"&&layers.includes("ema")} theme={theme} interactive={true}
      canEditDrawings={false} canAddDrawing={false} magnet={false} drawingTool="cursor" onDrawingTool={noop}
      onCreateDrawing={noop} onDrawingMove={noop} onDrawingSelect={noop} onScenarioDismiss={noop}
      planPrices={null} helixMarker={null} onPlanPrice={noop} onHelixMarker={noop} canReplayAt={canReplayAt} onReplay={startReplay}/>
  </Suspense>:<VetoChartsCanvas result={plotResult} openCandle={null} liveMidPrice={null} interval={interval}
    objects={objects} selectedId={selected} onSelect={setSelected} viewport={viewport} onViewport={updateViewport}
    ema={mode!=="clean"&&layers.includes("ema")} studies={studies} drawings={[]} drawingTool="cursor" canAddDrawing={false} canEditDrawings={false}
    onDrawingTool={noop} onUndoDrawing={noop} canUndoDrawing={false} onShowDrawings={noop} onCreateDrawing={noop} onMoveDrawingAnchor={noop}
    selectedDrawingId={null} onSelectDrawing={noop} ru={ru} waiting={!replay&&snapshot.status==="loading"} sourceFailed={!replay&&snapshot.status==="unavailable"}
    replaying={!!replay} scenario={null} scenarios={[]} scenarioEvidenceObject={null} onScenarioSelect={noop} onScenarioEvidence={noop} onScenarioDismiss={noop}
    onCandleReplay={startReplay} replayAvailable={!!evidence&&evidence.result.rows.length>=MIN_AUTO_CHART_READY_BARS} focused={false} theme={theme}/> }
  {replay&&<div className="vcp-extended-controls" data-vcp-extended-replay>
    <button type="button" disabled={replay.index<=MIN_AUTO_CHART_READY_BARS-1} onClick={()=>startReplay(replay.rows[replay.index-1]!.closeTime)}>−1</button>
    <input aria-label="Replay" type="range" min={MIN_AUTO_CHART_READY_BARS-1} max={replay.rows.length-1} value={replay.index} onChange={e=>startReplay(replay.rows[Number(e.target.value)]!.closeTime)}/>
    <button type="button" disabled={replay.index>=replay.rows.length-1} onClick={()=>startReplay(replay.rows[replay.index+1]!.closeTime)}>+1</button>
    <button type="button" onClick={()=>{setReplay(null);setSelected(null);setViewport(v=>({...v,endTime:null}))}}>{ru?"Выйти из Replay":"Exit Replay"}</button>
  </div>}
  {evidence&&<div className="vcp-extended-context"><span>RSI 14 · {result.rsi14?.toFixed(1)??"—"}</span><span>ATR 14 · {formatVetoPrice(result.atr14)}</span><span>{ru?"Свечей":"Bars"} · {result.rows.length}</span><span>{ru?"Закрытие":"Last close"} · <time dateTime={new Date(evidence.context.asOf-1).toISOString()}>{new Date(evidence.context.asOf-1).toISOString().slice(0,19).replace("T"," ")} UTC</time></span></div>}
  {focused&&<aside className="vcp-extended-context" data-vcp-extended-object={focused.id}><strong>{chartObjectLabel(focused,ru)} · {formatVetoPrice(focused.price)}</strong><span>{focused.source} · {focused.interval.toUpperCase()}</span><span>{ru?"Подтверждение":"Confirmed"} · {new Date(focused.confirmedAt).toISOString()}</span><span>{ru?"Свечей доказательства":"Evidence candles"}: {focused.candleRefs.length}</span><button type="button" onClick={()=>setSelected(null)}>{ru?"Закрыть":"Close"}</button></aside>}
 </section>;
}
