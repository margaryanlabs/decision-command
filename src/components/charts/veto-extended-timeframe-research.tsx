import {lazy,Suspense,useEffect,useId,useMemo,useRef,useState,type ReactNode} from "react";
import {Activity,ChartCandlestick,TrendingUp,X} from "lucide-react";
import {VetoResearchCockpit} from "./veto-research-cockpit";
import {VetoChartTechnicalEvidence} from "./veto-chart-technical-evidence";
import {chartWindow} from "@/domain/chart-viewport";
import {VetoChartStudies} from "./veto-chart-studies";
import type {ChartStudy} from "@/domain/chart-studies";
import {DRAWING_TOOLS,MAX_DRAWINGS_PER_MARKET,applyDrawingHistoryAction,createResearchDrawing,type SharedDrawingAction,type ManualChartDrawing,type DrawingTool,type DrawingKind,type DrawingPoint} from "@/domain/chart-drawings";
import type {VetoMarket} from "@/domain/veto-market-catalog";
import {analyzeNativeFixedChart,MIN_AUTO_CHART_READY_BARS,type AutoChartInterval} from "@/domain/auto-chart-analysis";
import {buildNativeChartEvidence,nativeEvidenceMatchesClose,chartTechnicalEvidenceReceipt} from "@/domain/chart-renderer-evidence";
import {v60VisualMode,v60VisualPreset,V60_LAYER_OPTIONS,toggleV60Layer} from "@/domain/veto-charts-v60-display";
import {chartObjectLabel,chartObjectLayer,visibleChartObjects,type ChartMode,type ChartLayer} from "@/domain/chart-intelligence";
import {buildNativeFixedReplayWindow,freezeChartReplayCandles} from "@/domain/auto-chart-replay";
import {isChartCloseCurrent,isChartSourceFetchRecent} from "@/domain/chart-source-receipt";
import {workspaceMarketVenue,type WorkspaceInterval} from "@/domain/chart-workspace";
import type {ChartCandleVenue} from "@/domain/chart-native-intervals";
import {researchViewportPreference,sameChartViewport,type ChartViewport} from "@/domain/chart-viewport";
import type {Candle} from "@/data/market/market-intelligence";
import {formatVetoPrice} from "@/domain/veto-price-format";
import {VetoChartsCanvas} from "./veto-charts-canvas";
import {VetoSmartHighlightSettings} from "./veto-chart-highlight-preference";
import {useResearchDrawings} from "./veto-chart-research-drawings";
import {VetoChartsErrorBoundary} from "./veto-charts-error-boundary";
import {useComparisonCandles} from "./veto-chart-workspace";
import {VetoProfessionalTimeframes} from "./veto-professional-timeframes";

const NativeChart=lazy(()=>import("./veto-terminal-native-preview"));
const noop=()=>{};
type Presentation={mode:ChartMode;layers:ChartLayer[];studies:ChartStudy[];viewport:ChartViewport;researchRenderer?:"svg"|"canvas"};
type ChartStyle="candles"|"line"|"area"|"bars";
type ResearchProps={
 chartStyle?:ChartStyle;onChartStyle?:(style:ChartStyle)=>void;
 professionalShell?:boolean;rendererLab?:boolean;marketPicker?:ReactNode;
 section?:"chart"|"intelligence"|"decisions";onSectionChange?:(section:"chart"|"intelligence"|"decisions")=>void;
 timeframeOpen?:boolean;onTimeframeOpenChange?:(open:boolean)=>void;showPriceGrid?:boolean;showTimeGrid?:boolean;
 settingsOpen?:boolean;onSettingsOpenChange?:(open:boolean)=>void;onPriceGridChange?:(show:boolean)=>void;onTimeGridChange?:(show:boolean)=>void;
 presentation:Presentation;onPresentation:(patch:Partial<Presentation>)=>void;
 market:VetoMarket|null;interval:WorkspaceInterval;onInterval:(tf:WorkspaceInterval)=>void;onTerminalInterval:(tf:AutoChartInterval)=>void;onExit:()=>void;ru:boolean;theme:"dark"|"light";
};
export function VetoExtendedTimeframeResearch(props:ResearchProps){
 const {market,interval,ru,onExit}=props;
 const venue=workspaceMarketVenue(market);
 if(!market||!venue)return <section className="vcp-extended-research" data-vcp-extended-research={interval} data-research-trade-authorized="false">
   <header className="vcp-extended-header">{props.marketPicker&&<div className="v18-market vcd-research-market" data-v18-market><div className="v18-market-hero">{props.marketPicker}</div></div>}<span role="status">{ru?"Источник не подтверждён":"Source not verified"}</span><button type="button" onClick={onExit}>{ru?"Вернуться в терминал":"Return to terminal"}</button></header>
 </section>;
 // Source revalidation/removal and exact venue changes must discard local
 // evidence, selected objects, viewport and frozen Replay before rendering.
 return <VerifiedResearch key={JSON.stringify([venue,market.coin,interval])} {...props} market={market} venue={venue}/>;
}
function VerifiedResearch({chartStyle,onChartStyle,market,venue,interval,onInterval,onTerminalInterval,onExit,ru,theme,presentation,onPresentation,professionalShell=false,rendererLab=false,marketPicker,section="chart",onSectionChange,timeframeOpen,onTimeframeOpenChange,showPriceGrid=true,showTimeGrid=true,settingsOpen=false,onSettingsOpenChange,onPriceGridChange,onTimeGridChange}:ResearchProps&{market:VetoMarket;venue:ChartCandleVenue}){
 const panelId=useId();
 const settingsDialog=useRef<HTMLDialogElement>(null);
 const settingsTrigger=useRef<HTMLButtonElement>(null);
 const modalSettings=professionalShell&&!!onSettingsOpenChange;
 useEffect(()=>{
   const dialog=settingsDialog.current;
   if(!modalSettings||!settingsOpen||!dialog)return;
   const before=document.body.style.overflow;
   if(!dialog.open)dialog.showModal();
   document.body.style.overflow="hidden";
   return()=>{if(dialog.open)dialog.close();document.body.style.overflow=before;};
 },[modalSettings,settingsOpen]);
 const closeSettings=()=>{onSettingsOpenChange?.(false);requestAnimationFrame(()=>settingsTrigger.current?.focus({preventScroll:true}));};
 const sectionChange=(next:"chart"|"intelligence"|"decisions")=>{onSectionChange?.(next);};
 const unifiedSections=professionalShell&&!!onSectionChange;
 const panelNav=useRef<HTMLElement>(null);
 const closeSection=()=>{sectionChange("chart");requestAnimationFrame(()=>panelNav.current?.querySelector<HTMLButtonElement>('[data-vcd-research-section="chart"]')?.focus({preventScroll:true}));};
 const snapshot=useComparisonCandles(market.coin,interval,true,240);
 const [clock,setClock]=useState(()=>Date.now());
 const [viewport,setViewport]=useState<ChartViewport>(()=>researchViewportPreference(presentation.viewport));
 const {mode,layers,studies}=presentation;
 const [selected,setSelected]=useState<string|null>(null);
 const selectChartEvidence=(id:string|null)=>{setSelected(id);if(id&&unifiedSections)sectionChange("intelligence");};
 const renderer=professionalShell&&!rendererLab?"svg":presentation.researchRenderer??"svg";
 const [rendererFailed,setRendererFailed]=useState(false);
 const setRenderer=(next:"svg"|"canvas")=>{setRendererFailed(false);onPresentation({researchRenderer:next});};
 const restoreSvg=()=>{setRendererFailed(true);onPresentation({researchRenderer:"svg"});};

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
 const visibleClose=evidence?chartWindow(evidence.result.rows,viewport).rows.at(-1)?.closeTime??null:null;
 const focusedReceipt=evidence&&selected?chartTechnicalEvidenceReceipt({result:evidence.result,context:evidence.context,registry:evidence.objects,selectedId:selected,visibleClose,trusted:verified}):null;
 const sliceKey=useMemo(()=>evidence?JSON.stringify([evidence.context,!!replay,evidence.result.rows]):"",[evidence,!!replay]);
 const canReplayAt=(stamp:number)=>!!evidence&&evidence.result.rows.findIndex(row=>row.closeTime===stamp)>=MIN_AUTO_CHART_READY_BARS-1;
 const drawingStore=useResearchDrawings(market.coin,interval);
 const [drawingTool,setDrawingTool]=useState<DrawingTool>("cursor");
 const [selectedDrawingId,setSelectedDrawingId]=useState<string|null>(null);
 const [magnet,setMagnet]=useState(false);
 const canEdit=!!evidence&&!replay&&drawingStore.ready&&!drawingStore.failed;
 const canAdd=canEdit&&drawingStore.history.present.length<MAX_DRAWINGS_PER_MARKET;
 const drawings=replay?[]:drawingStore.history.present;
 const observed=new Set(evidence?.result.rows.map(row=>row.closeTime)??[]);
 const selectDrawing=(id:string)=>{if(canEdit&&drawings.some(d=>d.id===id&&!d.hidden))setSelectedDrawingId(id);};
 const selectDrawingTool=(tool:DrawingTool)=>{if(tool!=="cursor"&&!canAdd)return;if(tool!=="cursor")setSelectedDrawingId(null);setDrawingTool(tool);};
 const mutateDrawing=(action:SharedDrawingAction)=>{
   if(!canEdit)return;
   drawingStore.mutate(old=>applyDrawingHistoryAction(old,market.coin,interval,observed,action,true));
 };
 const undoDrawing=()=>{mutateDrawing({kind:"undo"});setSelectedDrawingId(null);};
 const redoDrawing=()=>{mutateDrawing({kind:"redo"});setSelectedDrawingId(null);};
 const createDrawing=(kind:DrawingKind,points:DrawingPoint[])=>{
   if(!canAdd)return;
   const drawing=createResearchDrawing(market.coin,interval,kind,points,crypto.randomUUID(),observed);
   if(!drawing)return;
   mutateDrawing({kind:"create",drawing});
   setSelectedDrawingId(drawing.id);setDrawingTool("cursor");
 };
 const moveDrawing=(id:string,index:number,point:DrawingPoint)=>{
   if(!canEdit)return;
   mutateDrawing({kind:"anchor",id,index,point});
 };
 const translateDrawing=(original:ManualChartDrawing,timeDelta:number,priceDelta:number)=>{mutateDrawing({kind:"translate",original,timeDelta,priceDelta});};
 const plotResult=evidence?.result??{...result,status:result.rows.length?"STALE" as const:"INSUFFICIENT" as const};
 function startReplay(stamp:number){
   if(!evidence)return;
   // Freeze the exact contiguous, validated closed prefix actually used by
   // Intelligence, not the wider transport response or malformed older rows.
   const rows=replay?.rows??evidence.result.rows, fetchedAt=replay?.fetchedAt??snapshot.fetchedAt??0;
   const index=rows.findIndex(row=>row.closeTime===stamp);
   if(index<MIN_AUTO_CHART_READY_BARS-1||(!replay&&!current)||buildNativeFixedReplayWindow(rows,index,fetchedAt,venue,interval).cursor<0)return;
   setReplay({rows:replay?.rows??freezeChartReplayCandles(rows),fetchedAt,index});
   setSelected(null);setSelectedDrawingId(null);setDrawingTool("cursor");setViewport(v=>({...v,endTime:null}));
 }
 const settingsContent=(<div className="vcd-research-settings">
  {professionalShell&&<details className="vcp-extended-controls" data-vcd-research-appearance><summary>{ru?"Внешний вид":"Appearance"}</summary><VetoSmartHighlightSettings ru={ru}/></details>}
  {modalSettings&&onPriceGridChange&&onTimeGridChange&&<details className="vcp-extended-controls" data-vcp-research-grid><summary>{ru?"Шкалы и сетка":"Scales & Grid"}</summary><label><input type="checkbox" checked={showPriceGrid} onChange={e=>onPriceGridChange(e.currentTarget.checked)}/>{ru?"Горизонтальная сетка цен":"Horizontal price grid"}</label><label><input type="checkbox" checked={showTimeGrid} onChange={e=>onTimeGridChange(e.currentTarget.checked)}/>{ru?"Вертикальная сетка времени":"Vertical time grid"}</label></details>}
  <details className="vcp-extended-controls vcp-research-layers" data-vcp-research-layers>
    <summary>{ru?"Аналитические слои":"Analysis layers"} · {mode==="clean"?0:layers.length}</summary>
    {V60_LAYER_OPTIONS.map(({id,ru:labelRu,en:labelEn})=><label key={id}>
      <input type="checkbox" data-vcp-layer={id} checked={mode!=="clean"&&layers.includes(id)} onChange={()=>{
        const patch=toggleV60Layer({mode,layers:mode==="clean"?[]:layers,selectedId:selected},id,focused?chartObjectLayer(focused):null,evidence?.objects.find(o=>o.kind==="fibonacci")?.id??null);
        onPresentation({mode:patch.mode,layers:patch.layers});setSelected(patch.selectedId);
      }}/>
      {ru?labelRu:labelEn}
    </label>)}
  </details>
  <VetoChartStudies studies={studies} onChange={next=>onPresentation({studies:next})} ru={ru}/>
  <details className="vcp-extended-controls" data-vcp-research-drawings>
    <summary>{ru?"Рисунки":"Drawings"} · {drawings.length}</summary>
    {drawingStore.failed&&<p role="status">{ru?"Хранилище рисунков недоступно. Данные не перезаписаны.":"Drawing storage unavailable. Data was not overwritten."}</p>}
    <label>{ru?"Инструмент":"Tool"} <select value={canAdd?drawingTool:"cursor"} disabled={!canAdd} onChange={e=>{const tool=e.target.value;if(tool==="cursor"||Object.hasOwn(DRAWING_TOOLS,tool)){selectDrawingTool(tool as DrawingTool);if(modalSettings&&tool!=="cursor")closeSettings();}}}>
      <option value="cursor">{ru?"Курсор":"Cursor"}</option>
      {Object.entries(DRAWING_TOOLS).map(([id,item])=><option key={id} value={id}>{item[ru?"ru":"en"]}</option>)}
    </select></label>
    <label><input type="checkbox" checked={magnet} onChange={e=>setMagnet(e.target.checked)}/>{ru?"Магнит":"Magnet"}</label>
    <button type="button" disabled={!canEdit||!drawingStore.history.past.length} onClick={undoDrawing}>{ru?"Отменить":"Undo"}</button>
    <button type="button" disabled={!canEdit||!drawingStore.history.future.length} onClick={redoDrawing}>{ru?"Повторить":"Redo"}</button>
    {drawings.map(d=><div key={d.id}>
      <button type="button" aria-pressed={selectedDrawingId===d.id} disabled={d.hidden} onClick={()=>selectDrawing(d.id)}>{DRAWING_TOOLS[d.kind][ru?"ru":"en"]} · {formatVetoPrice(d.points[0]!.price)}</button>
      <button type="button" disabled={!canEdit} onClick={()=>mutateDrawing({kind:"flag",id:d.id,flag:"locked"})}>{d.locked?(ru?"Разблокировать":"Unlock"):(ru?"Блокировать":"Lock")}</button>
      <button type="button" disabled={!canEdit} onClick={()=>{mutateDrawing({kind:"flag",id:d.id,flag:"hidden"});setSelectedDrawingId(null);}}>{d.hidden?(ru?"Показать":"Show"):(ru?"Скрыть":"Hide")}</button>
      <button type="button" disabled={!canEdit||d.locked} onClick={()=>{mutateDrawing({kind:"delete",id:d.id});setSelectedDrawingId(null);}}>{ru?"Удалить":"Delete"}</button>
    </div>)}
  </details>
  </div>);
 return <section className="vcp-extended-research" data-vcp-extended-research={interval} data-vcd-research-professional={professionalShell?"true":undefined} data-research-trade-authorized="false">
  <header className="vcp-extended-header" data-vcd-research-header={professionalShell?"true":undefined}>
   {marketPicker?<div className="v18-market vcd-research-market" data-v18-market><div className="v18-market-hero">{marketPicker}</div><small data-vcd-research-identity>{market.base}/{market.quote} · {market.venue} · {interval.toUpperCase()}</small><small>{ru?"Исследование · закрытые свечи":"Research · closed candles"}</small></div>:<div><strong>{market?market.base+"/"+market.quote: "—"} · {interval.toUpperCase()}</strong><small>{market?.venue??"—"} · {ru?"Исследование · закрытые свечи":"Research · closed candles"}</small></div>}
   <button type="button" onClick={onExit}>{ru?"Вернуться в терминал":"Return to terminal"}</button>
  </header>
  <details className="vcp-extended-admission" open={unifiedSections?undefined:true}><summary>{ru?"Закрытые свечи · ограничения":"Closed bars · limitations"}</summary><p role="note">{ru?"Расширенные интервалы: анализ и Replay. Рисунки сохраняются на этом устройстве. LIVE, торговые сценарии и ордера пока недоступны.":"Extended intervals: analysis and Replay. Drawings are saved on this device. LIVE, trading scenarios and orders are not available yet."}</p></details>
  <div className="vcp-extended-controls" data-vcd-research-command={professionalShell?"true":undefined}>
   <VetoProfessionalTimeframes ru={ru} interval={interval} onChange={onTerminalInterval} onResearch={onInterval} {...(timeframeOpen!==undefined&&onTimeframeOpenChange?{controlledOpen:timeframeOpen,onOpenChange:onTimeframeOpenChange}:{})}/>
   {onChartStyle&&<select aria-label={ru?"Тип графика":"Chart type"} value={chartStyle} onChange={e=>onChartStyle(e.target.value as ChartStyle)}>
    <option value="candles">{ru?"Свечи":"Candles"}</option><option value="line">{ru?"Линия":"Line"}</option>
    <option value="area">{ru?"Область":"Area"}</option><option value="bars">OHLC</option></select>}
   <div role="group" aria-label={ru?"Режим графика":"Chart mode"}>{([["clean",ru?"Цена":"Price"],["smart",ru?"Структура":"Structure"],["pro",ru?"Анализ":"Research"]] as const).map(([value,label])=><button type="button" key={value} aria-pressed={v60VisualMode(mode)===value} onClick={()=>{onPresentation(v60VisualPreset(value));setSelected(null)}}>{label}</button>)}</div>
   {modalSettings&&<button ref={settingsTrigger} type="button" data-vcp-research-settings aria-haspopup="dialog" aria-expanded={settingsOpen} onClick={()=>onSettingsOpenChange?.(true)}>{ru?"Настройки":"Settings"}</button>}
   {!replay&&<button type="button" data-vcp-research-replay-start disabled={!evidence||evidence.result.rows.length<=MIN_AUTO_CHART_READY_BARS} onClick={()=>{const stamp=evidence?.result.rows.at(-2)?.closeTime;if(stamp!==undefined)startReplay(stamp)}}>Replay</button>}
   <span role="status" data-vcp-extended-state={evidence?(replay?"replay":"ready"):snapshot.status==="loading"?"loading":"withheld"}>{evidence?(replay?"Replay":ru?"Свечи подтверждены":"Closed bars verified"):snapshot.status==="loading"?(ru?"Загрузка":"Loading"):(ru?"Данные не подтверждены":"Data unverified")}</span>
  </div>
  {(!professionalShell||rendererLab)&&<div className="vcp-extended-controls" role="group" aria-label={ru?"Движок графика":"Chart renderer"}>
    <button type="button" data-vcp-research-renderer="svg" aria-pressed={renderer==="svg"} onClick={()=>setRenderer("svg")}>SVG</button>
    <button type="button" data-vcp-research-renderer="canvas" aria-pressed={renderer==="canvas"} disabled={!evidence} onClick={()=>setRenderer("canvas")}>Canvas · Preview</button>
  </div>}
  {rendererFailed&&(!professionalShell||rendererLab)&&<p role="status" data-vcp-research-renderer-fallback>{ru?"Canvas недоступен. Восстановлен SVG.":"Canvas unavailable. SVG restored."}</p>}
  {modalSettings?<dialog ref={settingsDialog} className="vcd-research-settings-dialog" data-vcp-research-settings-dialog aria-label={ru?"Настройки графика":"Chart settings"} onCancel={event=>{event.preventDefault();closeSettings();}} onClick={event=>{if(event.target===event.currentTarget)closeSettings();}}>
    <div className="vcd-research-settings-inner"><header><strong>{ru?"Настройки графика":"Chart settings"}</strong><button type="button" onClick={closeSettings} aria-label={ru?"Закрыть настройки":"Close settings"}>×</button></header>{settingsContent}</div>
  </dialog>:settingsContent}
  {renderer==="canvas"&&evidence?<VetoChartsErrorBoundary key="research-native" ru={ru} onRendererError={restoreSvg}><Suspense fallback={<p role="status">{ru?"Загрузка Canvas…":"Loading Canvas…"}</p>}>
    <NativeChart onRendererError={restoreSvg} result={evidence.result} objects={objects} registry={evidence.objects} context={evidence.context} sliceKey={sliceKey}
      viewport={viewport} onViewport={updateViewport} selectedId={selected} onEvidence={selectChartEvidence}
      studies={studies} ru={ru} drawings={drawings} selectedDrawingId={selectedDrawingId} scenario={null} replaying={!!replay}
      liveMidPrice={null} openCandle={null} ema={mode!=="clean"&&layers.includes("ema")} theme={theme} interactive={true}
      canEditDrawings={canEdit} canAddDrawing={canAdd} magnet={magnet} drawingTool={canAdd?drawingTool:"cursor"} onDrawingTool={selectDrawingTool}
      onCreateDrawing={createDrawing} onDrawingMove={moveDrawing} onDrawingSelect={selectDrawing} onScenarioDismiss={noop}
      planPrices={null} helixMarker={null} onPlanPrice={noop} onHelixMarker={noop} canReplayAt={canReplayAt} onReplay={startReplay}/>
  </Suspense></VetoChartsErrorBoundary>:<VetoChartsCanvas chartStyle={chartStyle??"candles"} recoveryLayout={professionalShell} inspectionBlocked={professionalShell&&(section!=="chart"||settingsOpen||!!timeframeOpen)} result={plotResult} openCandle={null} liveMidPrice={null} interval={interval}
    objects={objects} selectedId={selected} onSelect={selectChartEvidence} viewport={viewport} onViewport={updateViewport}
    ema={mode!=="clean"&&layers.includes("ema")} studies={studies} drawings={drawings} drawingTool={canAdd?drawingTool:"cursor"} canAddDrawing={canAdd} canEditDrawings={canEdit} magnet={magnet}
    onDrawingTool={selectDrawingTool} onUndoDrawing={undoDrawing} canUndoDrawing={canEdit&&drawingStore.history.past.length>0} onShowDrawings={()=>{if(modalSettings){const menu=settingsDialog.current?.querySelector<HTMLDetailsElement>("[data-vcp-research-drawings]");if(menu)menu.open=true;onSettingsOpenChange?.(true);return;}const menu=document.querySelector<HTMLDetailsElement>("[data-vcp-research-drawings]");if(menu){menu.open=true;menu.scrollIntoView({block:"nearest"});}}} onCreateDrawing={createDrawing} onMoveDrawingAnchor={moveDrawing} onTranslateDrawing={translateDrawing}
    selectedDrawingId={selectedDrawingId} onSelectDrawing={selectDrawing} onClearDrawing={()=>setSelectedDrawingId(null)} ru={ru} waiting={!replay&&snapshot.status==="loading"} sourceFailed={!replay&&snapshot.status==="unavailable"}
    replaying={!!replay} scenario={null} scenarios={[]} scenarioEvidenceObject={null} onScenarioSelect={noop} onScenarioEvidence={noop} onScenarioDismiss={noop}
    onCandleReplay={startReplay} replayAvailable={!!evidence&&evidence.result.rows.length>=MIN_AUTO_CHART_READY_BARS} focused={false} theme={theme} showPriceGrid={showPriceGrid} showTimeGrid={showTimeGrid}/> }
  {replay&&<div className="vcp-extended-controls" data-vcp-extended-replay>
    <button type="button" disabled={replay.index<=MIN_AUTO_CHART_READY_BARS-1} onClick={()=>startReplay(replay.rows[replay.index-1]!.closeTime)}>−1</button>
    <input aria-label="Replay" type="range" min={MIN_AUTO_CHART_READY_BARS-1} max={replay.rows.length-1} value={replay.index} onChange={e=>startReplay(replay.rows[Number(e.target.value)]!.closeTime)}/>
    <button type="button" disabled={replay.index>=replay.rows.length-1} onClick={()=>startReplay(replay.rows[replay.index+1]!.closeTime)}>+1</button>
    <button type="button" onClick={()=>{setReplay(null);setSelected(null);setViewport(researchViewportPreference(presentation.viewport))}}>{ru?"Выйти из Replay":"Exit Replay"}</button>
  </div>}
  {evidence&&visibleClose===evidence.result.lastCloseTime&&<div className="vcp-extended-context"><span>RSI 14 · {result.rsi14?.toFixed(1)??"—"}</span><span>ATR 14 · {formatVetoPrice(result.atr14)}</span><span>{ru?"Свечей":"Bars"} · {result.rows.length}</span><span>{ru?"Закрытие":"Last close"} · <time dateTime={new Date(evidence.context.asOf-1).toISOString()}>{new Date(evidence.context.asOf-1).toISOString().slice(0,19).replace("T"," ")} UTC</time></span></div>}
  {unifiedSections&&<nav ref={panelNav} className="vcd-extended-section-nav" aria-label={ru?"Разделы графика":"Chart sections"}>{([["chart",ChartCandlestick,ru?"График":"Chart"],["intelligence",Activity,ru?"Аналитика":"Intelligence"],["decisions",TrendingUp,ru?"Решения":"Decisions"]] as const).map(([name,Icon,label])=><button key={name} type="button" data-vcd-research-section={name} aria-pressed={section===name} aria-controls={name!=="chart"&&section===name?panelId:undefined} onClick={()=>sectionChange(section===name?"chart":name)}><Icon size={17}/>{label}</button>)}</nav>}
  {(!unifiedSections||section!=="chart")&&<div id={panelId} className="vcd-extended-panel" data-vcd-extended-panel={section} onKeyDown={event=>{if(unifiedSections&&event.key==="Escape"&&!event.defaultPrevented){event.preventDefault();event.stopPropagation();closeSection();}}}>
  {unifiedSections&&<header><strong>{section==="decisions"?(ru?"Исследование решений":"Decision research"):(ru?"Аналитика и доказательства":"Intelligence & evidence")}</strong><button type="button" aria-label={ru?"Закрыть панель":"Close panel"} onClick={closeSection}><X size={18}/></button></header>}
  {(!unifiedSections||section==="decisions")&&<VetoResearchCockpit riskMarketKind={market.assetClass==="crypto"&&["USD","USDC","USDT"].includes(market.quote)?market.kind:null} venue={venue} result={evidence?.result??result} context={evidence?.context??{symbol:market.coin,interval,source:venue==="hyperliquid"?"Hyperliquid/candleSnapshot":"Binance/klines",asOf:result.lastCloseTime===null?0:result.lastCloseTime+1}} registry={evidence?.objects??[]} visibleClose={visibleClose} trusted={!!evidence&&verified} replaying={!!replay} ru={ru} onEvidence={id=>{
    if(!evidence)return;
    const receipt=chartTechnicalEvidenceReceipt({result:evidence.result,context:evidence.context,registry:evidence.objects,selectedId:id,visibleClose,trusted:verified});
    if(!receipt)return;
    onPresentation({mode:mode==="clean"?"intelligence":mode,layers:[...new Set([...layers,chartObjectLayer(receipt.object)])]});
    setSelected(id);
    if(unifiedSections)sectionChange("intelligence");
  }}/> }
  {unifiedSections&&section==="intelligence"&&!evidence&&<p role="status">{snapshot.status==="loading"?(ru?"Загрузка подтверждённых свечей…":"Loading verified bars…"):(ru?"Нет подтверждённых данных для анализа. Проверьте источник или интервал.":"No verified data for analysis. Check the source or interval.")}</p>}
  {(!unifiedSections||section==="intelligence")&&evidence&&<VetoChartTechnicalEvidence result={evidence.result} context={evidence.context} registry={evidence.objects} selectedId={selected} visibleClose={visibleClose} trusted={verified} ru={ru} replaying={!!replay}/>}
  {(!unifiedSections||section==="intelligence")&&focused&&focusedReceipt&&<aside className="vcp-extended-context" data-vcp-extended-object={focused.id}><strong>{chartObjectLabel(focused,ru)} · {formatVetoPrice(focused.price)}</strong><span>{focused.source} · {focused.interval.toUpperCase()}</span><span>{ru?"Подтверждение":"Confirmed"} · {new Date(focused.confirmedAt).toISOString()}</span><span>{ru?"Свечей доказательства":"Evidence candles"}: {focused.candleRefs.length}</span><button type="button" onClick={()=>setSelected(null)}>{ru?"Закрыть":"Close"}</button></aside>}
  </div>}
 </section>;
}
