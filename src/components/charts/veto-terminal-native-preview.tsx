import {useEffect,useMemo,useRef,useState} from "react";
import {exactCandleEvidence,exactStructureEvidence} from "@/domain/veto-exact-candle-evidence";
import {candleGeometry,historicalCandlePrefix,nearestReconstructedLevel} from "@/domain/veto-candle-forensics";
import {analyzeChartStructure,MIN_CHART_STRUCTURE_BARS} from "@/domain/veto-charts-structure";
import {resolveRangeEvidencePin,type RangeEvidenceRequest} from "@/domain/veto-range-evidence-navigation";
import {visibleRangeIndices,type RangeSelection} from "@/domain/veto-copilot-selected-range";
import {VetoExactCandleEvidence} from "./veto-exact-candle-evidence";
import {nativeInspectorHistory,nativeInspectorWindow,nativeInspectorRvol} from "@/domain/veto-native-candle-inspector";
import {readV61CandleContext} from "@/domain/veto-charts-v61-candle-context";
import {readV62EffortResult} from "@/domain/veto-charts-v62-effort-result";
import {compareObservedCandles} from "@/domain/chart-candle-comparison";
import {VetoChartsV61CandleContext} from "./veto-charts-v61-candle-context";
import {VetoChartsV62EffortResult} from "./veto-charts-v62-effort-result";
import {analyzeNativeFixedChart,type AutoChartResult} from "@/domain/auto-chart-analysis";
import {NATIVE_FIXED_CHART_INTERVALS,type NativeChartInterval,type ChartCandleVenue} from "@/domain/chart-native-intervals";
import {isTerminalTimeframe} from "@/domain/chart-timeframe-preferences";
import type {ChartIntelligenceObject} from "@/domain/chart-intelligence";
import type {RendererEvidenceContext} from "@/domain/chart-renderer-evidence";
import {buildTerminalNativeModel,nativeScenarioOverlay,nativeFormingCandle,nativeDrawingTap,nativePlanLines,nativeHelixMark,nativeLinkedCandle,nativeReplayClose,nativeStudyAnchorScope,nativeStudyAnchor,nativeEvidenceSelection,type NativePlanLevel} from "@/domain/chart-terminal-native-model";
import {chartWindow,sameChartViewport,type ChartViewport} from "@/domain/chart-viewport";
import type {ChartStudy} from "@/domain/chart-studies";
import {DRAWING_TOOLS,type ManualChartDrawing,type DrawingPoint,type DrawingTool,type DrawingKind} from "@/domain/chart-drawings";
import type {ChartHelixMarker} from "@/domain/chart-helix-marker";
import type {ChartScenario} from "@/domain/chart-scenarios";
import type {Candle} from "@/data/market/market-intelligence";
import {downloadNativeChartPlot} from "@/lib/chart-plot-export";
import {formatVetoPrice} from "@/domain/veto-price-format";
import {comparisonDrawingProjection} from "../../../review/charts/engine-comparison-drawings";

type Props={
  result:AutoChartResult; objects:readonly ChartIntelligenceObject<NativeChartInterval>[];
  context:RendererEvidenceContext<NativeChartInterval>; sliceKey:string; viewport:ChartViewport;
  selectedId:string|null; studies:readonly ChartStudy[]; ru:boolean;
  drawings:readonly ManualChartDrawing[]; selectedDrawingId:string|null;
  scenario:ChartScenario|null; registry:readonly ChartIntelligenceObject<NativeChartInterval>[];
  replaying:boolean; liveMidPrice:number|null; ema:boolean;
  theme:"dark"|"light"; openCandle:Parameters<typeof nativeFormingCandle>[1];
  interactive:boolean; canEditDrawings:boolean; canAddDrawing:boolean; magnet:boolean;
  drawingTool:DrawingTool; onDrawingTool:(tool:DrawingTool)=>void;
  onCreateDrawing:(kind:DrawingKind,points:DrawingPoint[])=>void;
  onViewport:(next:ChartViewport)=>void; onEvidence:(id:string)=>void; onScenarioDismiss:()=>void;
  onDrawingMove:(id:string,index:number,point:DrawingPoint)=>void;
  onDrawingSelect:(id:string)=>void;
  planPrices:Record<NativePlanLevel,string>|null; helixMarker:ChartHelixMarker|null;
  onPlanPrice:(level:NativePlanLevel,price:string)=>void; onHelixMarker:()=>void;
  linkedTimeCursor?:number|null; onTimeCursor?:(time:number|null)=>void;
  canReplayAt:(time:number)=>boolean; onReplay:(time:number)=>void; onRendererError?:(()=>void)|undefined; primary?:boolean;
  rangeControls?:{venue:ChartCandleVenue;scope:string;selection:RangeSelection|null;blocked:boolean;span:number|null;request:RangeEvidenceRequest|null;failed:boolean;onBoundary:(time:number)=>void;onClear:()=>void;onAsk:()=>void;onConsumed:(nonce:number,applied:boolean)=>void;onPointAsk?:(time:number)=>void};
};
type Mounted=ReturnType<typeof import("../../../review/charts/engine-comparison-lightweight").mountLightweight>;
/** Opt-in interactive surface. The terminal owns market requests, the shared
 * viewport, scenario authority, drawing history and replay state. */
export default function VetoTerminalNativePreview(props:Props){
  const host=useRef<HTMLDivElement>(null);
  const instance=useRef<Mounted|null>(null);
  const latest=useRef(props);latest.current=props;
  const [state,setState]=useState<"loading"|"ready"|"error">("loading");
  const [draft,setDraft]=useState<DrawingPoint|null>(null);
  const [hovered,setHovered]=useState<Candle|null>(null);
  const [pinned,setPinned]=useState<{scope:string;time:number}|null>(null);
  const [studyAnchor,setStudyAnchor]=useState<{scope:string;time:number}|null>(null);
  const [exportError,setExportError]=useState(false);
  useEffect(()=>{setExportError(false);},[props.sliceKey]);
  const draftRef=useRef<{key:string;point:DrawingPoint}|null>(null);
  const draftKey=props.sliceKey+"|"+props.drawingTool;
  useEffect(()=>{draftRef.current=null;setDraft(null);},[draftKey,props.canAddDrawing,props.interactive]);
  useEffect(()=>{if(!props.interactive||props.drawingTool==="cursor")return;
    const cancel=(e:KeyboardEvent)=>{if(e.key==="Escape"){draftRef.current=null;setDraft(null);latest.current.onDrawingTool("cursor");}};
    window.addEventListener("keydown",cancel);return()=>window.removeEventListener("keydown",cancel);
  },[props.interactive,props.drawingTool]);
  const objectKey=useMemo(()=>JSON.stringify(props.objects),[props.objects]);
  const sliceRevision=props.sliceKey+"|"+props.context.source;
  const revision=sliceRevision+"|"+objectKey;
  const mountKey=JSON.stringify([props.context.symbol,props.context.interval,props.context.source,props.replaying,props.replaying?sliceRevision:null]);
  const latestMountKey=useRef(mountKey);latestMountKey.current=mountKey;
  const appliedSlice=useRef<string|null>(null);
  const model=useMemo(()=>buildTerminalNativeModel(latest.current.result,latest.current.objects,latest.current.context),[revision]);
  const latestModel=useRef(model);latestModel.current=model;
  const projected=useMemo(()=>comparisonDrawingProjection(props.drawings,model.plot.rows,props.replaying,true,props.context),[props.drawings,model,props.replaying,props.context.symbol,props.context.interval]);
  const overlay=nativeScenarioOverlay(props.scenario,props.result,props.registry,props.context,props.sliceKey,props.replaying,props.viewport);
  const evidenceSelection=nativeEvidenceSelection(overlay,props.selectedId);
  const visibleWindow=useMemo(()=>chartWindow(model.plot.rows,props.viewport),[model,props.viewport.count,props.viewport.endTime,props.viewport.futureBars]);
  const pinnedTime=nativeReplayClose(props.result,props.viewport,pinned?.scope===mountKey?pinned.time:null);
  useEffect(()=>{if(pinned&&(pinned.scope!==mountKey||pinnedTime===null))setPinned(null);},[pinned,mountKey,pinnedTime]);
  const pinnedRow=visibleWindow.rows.find(row=>row.closeTime===pinnedTime);
  const range=props.primary&&props.interactive?props.rangeControls:undefined;
  const [rangePin,setRangePin]=useState<{scope:string;time:number}|null>(null);
  const [receiptOpen,setReceiptOpen]=useState(false);
  const [comparisonAnchor,setComparisonAnchor]=useState<{scope:string;time:number}|null>(null);
  useEffect(()=>{setComparisonAnchor(old=>old?.scope===range?.scope?old:null);},[range?.scope]);
  const consumedNonce=useRef(0);
  useEffect(()=>{
    if(rangePin&&rangePin.scope!==range?.scope){
      if(pinned?.time===rangePin.time)setPinned(null);
      setRangePin(null);setReceiptOpen(false);
    }
  },[rangePin,range?.scope,pinned]);
  const receipt=range&&!range.blocked&&state==="ready"&&pinnedRow&&(!rangePin||rangePin.scope===range.scope)
    ?exactCandleEvidence(props.result.rows,pinnedRow.closeTime,props.context.asOf,range.span):null;
  const selectedRange=range?.selection?.scope===range?.scope?range?.selection??null:null;
  const comparisonTime=comparisonAnchor&&comparisonAnchor.scope===range?.scope?comparisonAnchor.time:null;
  const inspectorTime=receiptOpen?receipt?.closeTime??null:null;
  const inspectorSpan=range?.span??null;
  const history=useMemo(()=>inspectorTime===null?null:nativeInspectorHistory(props.result.rows,inspectorTime,props.context.asOf,inspectorSpan),[props.result.rows,inspectorTime,props.context.asOf,inspectorSpan]);
  const moveContext=history&&inspectorTime!==null?readV61CandleContext(history,inspectorTime,props.context.interval):null;
  const effortContext=history&&inspectorTime!==null?readV62EffortResult(history,inspectorTime,props.context.interval):null;
  const rvol=nativeInspectorRvol(history);
  const geometry=receiptOpen?candleGeometry(receipt):null;
  const venue=range?.venue??null;
  const forensic=useMemo(()=>{
    if(inspectorTime===null||venue===null)return null;
    const prefix=historicalCandlePrefix(props.result.rows,inspectorTime,props.context.asOf,inspectorSpan);
    if(!prefix)return null;
    const at=inspectorTime+1;
    const reconstructed=analyzeNativeFixedChart(prefix,venue,props.context.interval,at);
    if(reconstructed.status!=="READY"||reconstructed.lastCloseTime!==inspectorTime||reconstructed.rows.length!==prefix.length)return null;
    const last=reconstructed.rows.at(-1)!;
    const level=nearestReconstructedLevel([...reconstructed.supports,...reconstructed.resistances],last.close,inspectorTime);
    const distance=level?(last.close/level.price-1)*100:null;
    const structure=analyzeChartStructure(reconstructed);
    const events=structure.events.filter(e=>e.time===inspectorTime).flatMap(e=>{
      const confirmed=reconstructed.rows[e.brokenPivot.index+3]?.closeTime;
      if(confirmed==null)return [];
      const evidence=exactStructureEvidence(reconstructed.rows,{kind:e.kind,time:e.time,close:e.close,pivotTime:e.brokenPivot.time,pivotConfirmedAt:confirmed,pivotPrice:e.brokenPivot.price},at,inspectorSpan);
      return evidence?[{kind:e.kind,pivotPrice:e.brokenPivot.price,evidence}]:[];
    });
    return {level,distance:distance!==null&&Number.isFinite(distance)?distance:null,events,structureReady:reconstructed.rows.length>=MIN_CHART_STRUCTURE_BARS,historyBars:reconstructed.rows.length};
  },[props.result.rows,inspectorTime,venue,props.context.interval,props.context.asOf,inspectorSpan]);
  const comparison=useMemo(()=>{
    if(inspectorTime===null||comparisonTime===null||comparisonTime>=inspectorTime)return null;
    const segment=nativeInspectorWindow(props.result.rows,comparisonTime,inspectorTime,props.context.asOf,inspectorSpan);
    const measured=segment?compareObservedCandles(segment,comparisonTime,inspectorTime):null;
    return measured&&[measured.closeChangePct,measured.volumeRatio,measured.rangeRatio].every(x=>x===null||Number.isFinite(x))?measured:null;
  },[props.result.rows,comparisonTime,inspectorTime,props.context.asOf,inspectorSpan]);
  const clipped=visibleRangeIndices(model.plot.rows,selectedRange,visibleWindow.start,visibleWindow.end);
  const anchoredVwap=props.studies.some(study=>study.id==="anchored-vwap"&&!study.hidden);
  const anchorScope=nativeStudyAnchorScope(props.context,props.replaying);
  const anchorTime=anchoredVwap?nativeStudyAnchor(props.result,anchorScope,studyAnchor):null;
  useEffect(()=>{if(studyAnchor&&anchorTime===null)setStudyAnchor(null);},[studyAnchor,anchorTime]);
  const linked=nativeLinkedCandle(props.result,props.viewport,props.replaying?null:props.linkedTimeCursor??null);
  const hoveredRow=hovered?visibleWindow.rows.find(row=>row.closeTime===hovered.closeTime):null;
  const readout=pinnedRow??hoveredRow??linked??visibleWindow.rows.at(-1)??null;
  const exportPng=async()=>{
    setExportError(false);
    try{
      const capture=instance.current?.capture();
      if(appliedSlice.current!==sliceRevision||!capture||capture.end!==visibleWindow.rows.at(-1)?.closeTime||capture.count!==visibleWindow.rows.length){setExportError(true);return;}
      await downloadNativeChartPlot(capture.bitmap,{market:props.context.symbol,timeframe:props.context.interval,
      closedAt:capture.end,source:(props.replaying?"Replay · ":"")+props.context.source,background:props.theme==="light"?"#fff":"#0a0a0c"});}
    catch{setExportError(true);}
  };
  const mid=props.replaying||props.viewport.endTime!=null?null:props.liveMidPrice;
  const forming=nativeFormingCandle(props.result,props.openCandle,NATIVE_FIXED_CHART_INTERVALS[props.context.interval],props.replaying,props.viewport);
  const plan=nativePlanLines(props.result,isTerminalTimeframe(props.context.interval)?props.planPrices:null,props.replaying,props.drawingTool);
  const helix=nativeHelixMark(props.result,props.helixMarker,props.context,props.replaying,props.viewport);
  const dynamic=useRef({projected,overlay,mid,forming,plan,helix,anchorTime,evidenceSelection});dynamic.current={projected,overlay,mid,forming,plan,helix,anchorTime,evidenceSelection};
  const syncPlan=()=>{
    const p=latest.current,mounted=instance.current;
    if(!mounted)return;
    const isCurrent=()=>instance.current===mounted&&appliedSlice.current===latest.current.sliceKey+"|"+latest.current.context.source&&latest.current.interactive;
    mounted.setPlanOverlay(dynamic.current.plan,dynamic.current.helix,p.interactive,p.ru,
      (level,price)=>{const current=latest.current;if(isCurrent()&&!current.replaying&&isTerminalTimeframe(current.context.interval)&&current.drawingTool==="cursor"&&current.planPrices&&Number.isFinite(price)&&price>0)current.onPlanPrice(level,String(price));},
      ()=>{const current=latest.current;if(isCurrent()&&current.helixMarker&&dynamic.current.helix&&!current.replaying)current.onHelixMarker();});
  };
  useEffect(()=>{
    const target=host.current;
    if(!target)return;
    let cancelled=false;
    setState("loading");setHovered(null);
    void import("../../../review/charts/engine-comparison-lightweight").then(({mountLightweight})=>{
      if(cancelled)return;
      const p=latest.current;
      const mountedKey=latestMountKey.current;
      const active=()=>!cancelled&&latestMountKey.current===mountedKey&&appliedSlice.current===latest.current.sliceKey+"|"+latest.current.context.source&&latest.current.interactive;
      instance.current=mountLightweight(target,latestModel.current,{viewport:p.viewport,extendedLayers:true,
        studyStep:NATIVE_FIXED_CHART_INTERVALS[p.context.interval],controlledViewport:true,readOnly:!p.interactive,
        onViewport:next=>{const current=latest.current;if(active()&&!sameChartViewport(current.viewport,next))current.onViewport(next);},
        onEvidence:id=>{
          if(!active())return;
          const current=latest.current;
          const overlay=dynamic.current.overlay;
          const visible=current.objects.some(o=>o.id===id);
          const scenarioBoundary=overlay!==null&&(overlay.triggerEvidenceId===id||overlay.invalidationEvidenceId===id);
          if((visible||scenarioBoundary)&&current.registry.some(o=>o.id===id))current.onEvidence(id);
        },
        onHoverCandle:row=>{if(active()){setHovered(row);if(!latest.current.replaying)latest.current.onTimeCursor?.(row?.closeTime??null);}},
        onCandleSelect:stamp=>{if(active()){setRangePin(null);setReceiptOpen(false);setPinned(previous=>previous?.scope===mountedKey&&previous.time===stamp?null:{scope:mountedKey,time:stamp});}},
        onDrawingSelect:id=>{const current=latest.current;if(active()&&!current.replaying&&current.drawings.some(d=>d.id===id&&!d.hidden))current.onDrawingSelect(id);},
        onPlotPoint:point=>{
          const current=latest.current;
          if(!active()||current.drawingTool==="cursor")return false;
          if(!current.canEditDrawings||!current.canAddDrawing||current.replaying)return true;
          const key=current.sliceKey+"|"+current.drawingTool;
          const prior=draftRef.current?.key===key?draftRef.current.point:null;
          const next=nativeDrawingTap(current.result,current.viewport,current.drawingTool,point,prior,current.magnet);
          draftRef.current=next.draft?{key,point:next.draft}:null;
          setDraft(next.draft);
          if(next.commit)current.onCreateDrawing(current.drawingTool,next.commit);
          return true;
        },
        ...(p.interactive&&p.canEditDrawings&&!p.replaying?{onDrawingMove:(id:string,index:number,point:DrawingPoint)=>{
          const current=latest.current;
          if(active()&&current.canEditDrawings&&!current.replaying)current.onDrawingMove(id,index,point);
        }}:{})});
      appliedSlice.current=p.sliceKey+"|"+p.context.source;
      instance.current.setTheme(p.theme);
      instance.current.setEvidence(latestModel.current);
      instance.current.select(dynamic.current.evidenceSelection.selected,dynamic.current.evidenceSelection.opposing);
      instance.current.setStudies(p.studies,dynamic.current.anchorTime);
      instance.current.setDrawings(dynamic.current.projected,p.selectedDrawingId);
      instance.current.setDraftAnchor(draftRef.current?.point??null);
      instance.current.setScenarioOverlay(dynamic.current.overlay);
      instance.current.setLiveMid(dynamic.current.mid);
      instance.current.setAutomaticEma(p.ema);
      instance.current.setFormingCandle(dynamic.current.forming);
      syncPlan();
      instance.current.setLinkedCursor(nativeLinkedCandle(p.result,p.viewport,p.replaying?null:p.linkedTimeCursor??null));
      setState("ready");
    }).catch(()=>{if(!cancelled){instance.current?.dispose();instance.current=null;setState("error");latest.current.onRendererError?.();}});
    return()=>{cancelled=true;appliedSlice.current=null;instance.current?.dispose();instance.current=null;latest.current.onTimeCursor?.(null);};
  },[mountKey,props.interactive,props.canEditDrawings]);
  useEffect(()=>{
    const mounted=instance.current;
    if(!mounted||appliedSlice.current===sliceRevision)return;
    const p=latest.current,d=dynamic.current;
    try{
      appliedSlice.current=null;
      mounted.replaceClosedModel(latestModel.current,p.viewport);
      mounted.setEvidence(latestModel.current);
      mounted.select(d.evidenceSelection.selected,d.evidenceSelection.opposing);
      mounted.setStudies(p.studies,d.anchorTime);
      mounted.setDrawings(d.projected,p.selectedDrawingId);
      mounted.setAutomaticEma(p.ema);
      mounted.setScenarioOverlay(d.overlay);
      mounted.setLiveMid(d.mid);
      mounted.setFormingCandle(d.forming);
      mounted.setLinkedCursor(nativeLinkedCandle(p.result,p.viewport,p.replaying?null:p.linkedTimeCursor??null));
      syncPlan();
      setHovered(null);
      if(!p.replaying)p.onTimeCursor?.(null);
      appliedSlice.current=sliceRevision;
    }catch{appliedSlice.current=null;mounted.dispose();instance.current=null;setState("error");p.onRendererError?.();}
  },[sliceRevision,mountKey]);
  useEffect(()=>{instance.current?.setViewport(props.viewport);},[props.viewport.count,props.viewport.endTime,props.viewport.futureBars]);
  useEffect(()=>{instance.current?.setEvidence(model);instance.current?.select(evidenceSelection.selected,evidenceSelection.opposing);},[model,evidenceSelection.selected,evidenceSelection.opposing]);
  useEffect(()=>{instance.current?.setStudies(props.studies,anchorTime);},[props.studies,anchorTime,model,state]);
  useEffect(()=>{instance.current?.setDrawings(projected,props.selectedDrawingId);},[projected,props.selectedDrawingId]);
  useEffect(()=>{instance.current?.setDraftAnchor(draftRef.current?.key===draftKey?draftRef.current.point:null);},[draft,draftKey,state]);
  useEffect(()=>{instance.current?.setScenarioOverlay(overlay);},[overlay]);
  useEffect(()=>{instance.current?.setLiveMid(mid);},[mid]);
  useEffect(()=>{instance.current?.setAutomaticEma(props.ema);},[props.ema]);
  useEffect(()=>{instance.current?.setTheme(props.theme);},[props.theme]);
  useEffect(()=>{instance.current?.setFormingCandle(forming);},[forming]);
  useEffect(()=>{instance.current?.setLinkedCursor(linked);},[linked]);
  useEffect(syncPlan,[props.planPrices,props.helixMarker,props.replaying,props.drawingTool,props.interactive,props.theme,props.ru,model,props.viewport.count,props.viewport.endTime]);
  // Wait for the asynchronously mounted native renderer, but consume each request only once.
  useEffect(()=>{
    const request=range?.request;
    if(!range||!request||request.nonce<=consumedNonce.current||state==="loading")return;
    consumedNonce.current=request.nonce;
    const time=state==="ready"&&!range.blocked&&appliedSlice.current===sliceRevision
      ?resolveRangeEvidencePin(request,range.scope,props.result.rows,visibleWindow.start,visibleWindow.end,props.context.asOf,range.span):null;
    if(time!==null){setPinned({scope:mountKey,time});setRangePin({scope:range.scope,time});setReceiptOpen(true);}
    range.onConsumed(request.nonce,time!==null);
  },[range,state,sliceRevision,mountKey,props.result,props.context.asOf,visibleWindow.start,visibleWindow.end]);
  useEffect(()=>{
    const mounted=instance.current;
    if(!mounted||state!=="ready")return;
    const selection=selectedRange&&clipped?{first:model.plot.rows[clipped.start]!.closeTime,last:model.plot.rows[clipped.end]!.closeTime}:null;
    mounted.setRangeEvidenceOverlay(selection,receipt?.closeTime??null);
  },[selectedRange,clipped?.start,clipped?.end,model,receipt?.closeTime,state]);
  return <section data-native-theme={props.theme} data-vcp-native-primary={props.primary?"true":undefined} data-vcp-native-preview={state} data-vcp-native-interactive={String(props.interactive)} data-vcp-native-source={props.context.source}
    data-vcp-native-interval={props.context.interval} data-vcp-native-symbol={props.context.symbol}
    data-vcp-native-withheld={model.withheldIds.length}
    aria-label={props.ru?"Экспериментальный Canvas":"Experimental Canvas"}>
    <header><strong>{props.primary?"Canvas · "+(props.ru?"Основной график":"Primary chart"):"Canvas · Preview"}</strong><small>{props.interactive?(props.ru?"Общее окно · управление Canvas":"Shared viewport · Canvas controls"):(props.ru?"Закрытые данные + LIVE-свеча · только просмотр":"Closed data + forming bar · read only")}</small></header>
    <div className="vcp-native-ohlc" data-vcp-native-ohlc={pinnedRow?"pinned":hoveredRow?"hover":linked?"linked":"window"}>
      {(()=>{const row=readout;return row?<><time dateTime={new Date(row.closeTime).toISOString()}>{new Date(row.closeTime).toISOString().slice(0,16).replace("T"," ")} UTC</time>{(["open","high","low","close"] as const).map((k,i)=><span key={k}>{["O","H","L","C"][i]} <b>{formatVetoPrice(row[k])}</b></span>)}</>:null;})()}
    </div>
    {anchoredVwap&&<div className="vcp-native-ohlc" data-vcp-native-vwap={anchorTime===null?"awaiting-anchor":"anchored"}>
      <span>{anchorTime===null?(props.ru?"Anchored VWAP · выберите свечу и закрепите опору":"Anchored VWAP · select a candle and set anchor"):(props.ru?"Anchored VWAP · опора ":"Anchored VWAP · anchor ")+new Date(anchorTime).toISOString().slice(0,16).replace("T"," ")+" UTC"}</span>
      {props.interactive&&pinnedTime!==null&&pinnedTime!==anchorTime&&<button type="button" data-vcp-vwap-set={pinnedTime} onClick={()=>setStudyAnchor({scope:anchorScope,time:pinnedTime})}>{props.ru?"Закрепить опору":"Set anchor"}</button>}
      {props.interactive&&anchorTime!==null&&<button type="button" data-vcp-vwap-clear onClick={()=>setStudyAnchor(null)}>{props.ru?"Сбросить опору":"Clear anchor"}</button>}
    </div>}
    <div ref={host} className="vcp-native-follower"/>
    {range&&<div className="vcp-native-export-row" data-veto-native-range-controls>
      {receipt&&<><button type="button" data-veto-native-range-boundary onClick={()=>{setRangePin({scope:range.scope,time:receipt.closeTime});range.onBoundary(receipt.closeTime);}}>{selectedRange&&selectedRange.last===null?(props.ru?"Диапазон B":"Range B"):(props.ru?"Диапазон A":"Range A")}</button>
      <button type="button" aria-expanded={receiptOpen} onClick={()=>{setRangePin({scope:range.scope,time:receipt.closeTime});setReceiptOpen(v=>!v);}}>{props.ru?"Candle X-Ray":"Candle X-Ray"}</button>
      <button type="button" data-veto-native-comparison-anchor onClick={()=>setComparisonAnchor(old=>old?.scope===range.scope&&old.time===receipt.closeTime?null:{scope:range.scope,time:receipt.closeTime})}>{comparisonTime===receipt.closeTime?(props.ru?"Снять опору сравнения":"Clear comparison anchor"):(props.ru?"Свеча A · сравнение":"Candle A · compare")}</button>
      {range.onPointAsk&&<button type="button" data-veto-native-point-ask onClick={()=>{setRangePin({scope:range.scope,time:receipt.closeTime});range.onPointAsk?.(receipt.closeTime);}}>{props.ru?"Спросить VETO о свече":"Ask VETO about candle"}</button>}
      <button type="button" onClick={()=>{setPinned(null);setRangePin(null);setReceiptOpen(false);}}>{props.ru?"Снять выделение":"Unpin"}</button></>}
      {comparisonTime!==null&&<><small>{props.ru?"Опора сравнения":"Comparison anchor"} · {new Date(comparisonTime).toISOString()}</small><button type="button" onClick={()=>setComparisonAnchor(null)}>{props.ru?"Очистить сравнение":"Clear comparison"}</button></>}
      {selectedRange&&<><small>{props.ru?"Диапазон A–B":"Range A–B"} · {new Date(selectedRange.first).toISOString()}{selectedRange.last!==null?" — "+new Date(selectedRange.last).toISOString():""}</small>
       {selectedRange.last!==null&&<button type="button" data-veto-native-range-ask disabled={range.blocked||state!=="ready"} onClick={range.onAsk}>{props.ru?"Анализ VETO":"Ask VETO"}</button>}
       <button type="button" onClick={range.onClear}>{props.ru?"Сбросить":"Clear"}</button></>}
      {range.failed&&<p role="status">{props.ru?"Свеча недоступна в текущем графике.":"Candle unavailable in the current chart."}</p>}
    </div>}
    {receiptOpen&&receipt&&<section className="vcp-native-export-row" data-veto-native-candle-xray aria-label="Candle X-Ray">
      <strong>CANDLE X-RAY · {props.replaying?"REPLAY":props.ru?"ЗАКРЫТАЯ СВЕЧА":"CLOSED BAR"}</strong>
      <VetoExactCandleEvidence bar={receipt} source={props.context.source} ru={props.ru} label={props.ru?"Точный паспорт OHLCV":"Exact OHLCV receipt"}/>
      <section data-veto-native-candle-geometry>
        <strong>{props.ru?"ГЕОМЕТРИЯ СВЕЧИ":"CANDLE GEOMETRY"}</strong>
        {geometry?<><p>{geometry.shape==="ZERO"?(props.ru?"Нулевой диапазон":"Zero range"):geometry.shape==="BODY"?(props.ru?"Преобладает тело":"Body dominates"):geometry.shape==="UPPER"?(props.ru?"Преобладает верхняя тень":"Upper wick dominates"):geometry.shape==="LOWER"?(props.ru?"Преобладает нижняя тень":"Lower wick dominates"):(props.ru?"Смешанная геометрия":"Mixed geometry")}</p>
          <dl><dt>{props.ru?"Тело":"Body"}</dt><dd>{geometry.body===null?"—":geometry.body+"%"}</dd><dt>{props.ru?"Верхняя тень":"Upper wick"}</dt><dd>{geometry.upper===null?"—":geometry.upper+"%"}</dd><dt>{props.ru?"Нижняя тень":"Lower wick"}</dt><dd>{geometry.lower===null?"—":geometry.lower+"%"}</dd><dt>{props.ru?"Положение закрытия":"Close location"}</dt><dd>{geometry.location===null?"—":geometry.location+"%"}</dd></dl></>:<p>{props.ru?"Недоступно":"Unavailable"}</p>}
        <small>{props.ru?"Геометрия, не торговый сигнал.":"Geometry, not a trading signal."}</small>
      </section>
      <section data-veto-native-historical-forensics>
        <strong>{props.ru?"СТРУКТУРА НА МОМЕНТ ЗАКРЫТИЯ":"STRUCTURE AT CANDLE CLOSE"}</strong>
        {!forensic?<p role="status">{props.ru?"Недостаточно непрерывных проверенных данных для реконструкции.":"Insufficient contiguous verified data for reconstruction."}</p>:<>
          <small>{props.ru?"Пересчёт на закрытой истории до этой свечи включительно":"Recomputed using closed history through this candle"} · {forensic.historyBars}</small>
          {forensic.level?<p>{props.ru?"Ближайшая реконструированная зона":"Nearest reconstructed zone"} · {forensic.level.kind==="support"?(props.ru?"Поддержка":"Support"):(props.ru?"Сопротивление":"Resistance")} {formatVetoPrice(forensic.level.price)} · {forensic.distance===null?"—":forensic.distance.toFixed(2)+"%"}</p>:<p>{props.ru?"Подтверждённой зоны нет.":"No confirmed zone available."}</p>}
          {!forensic.structureReady?<p>{props.ru?"Структурные события требуют больше истории.":"Structural events require more history."}</p>:forensic.events.length===0?<p>{props.ru?"Нет подтверждённой записи события на этой свече.":"No verified event receipt on this candle."}</p>:forensic.events.map((event,i)=><div key={event.kind+":"+i}>
            <strong>{event.kind.startsWith("SHIFT")?(props.ru?"Кандидат смены структуры":"Structure shift candidate"):event.kind} · {formatVetoPrice(event.pivotPrice)}</strong>
            <VetoExactCandleEvidence bar={event.evidence.pivot} source={props.context.source} ru={props.ru} label={props.ru?"Свеча swing":"Swing candle"}/>
            <VetoExactCandleEvidence bar={event.evidence.confirmation} source={props.context.source} ru={props.ru} label={props.ru?"Подтверждение swing":"Swing confirmation"}/>
            <VetoExactCandleEvidence bar={event.evidence.event} source={props.context.source} ru={props.ru} label={props.ru?"Свеча пробоя":"Break candle"}/>
          </div>)}
          <small>{props.ru?"Реконструкция по текущей загруженной истории, не архив ранее показанного сигнала.":"Reconstruction from loaded history, not an archive of a previously displayed signal."}</small>
        </>}
      </section>
      <p>RVOL / 20 · {rvol===null?(props.ru?"Недостаточно проверенной истории":"Verified baseline unavailable"):rvol.toFixed(2)+"×"}</p>
      <VetoChartsV61CandleContext data={moveContext} ru={props.ru} replaying={props.replaying}/>
      <VetoChartsV62EffortResult data={effortContext} ru={props.ru} replaying={props.replaying}/>
      {comparisonTime!==null&&<section data-veto-native-candle-comparison>
        <strong>{props.ru?"СРАВНЕНИЕ A → B":"A → B COMPARISON"}</strong>
        {comparison?<dl><dt>{props.ru?"Изменение закрытия":"Close change"}</dt><dd>{comparison.closeChangePct.toFixed(2)}%</dd><dt>{props.ru?"Свечей между A и B (шагов)":"Bar steps A to B"}</dt><dd>{comparison.barsBetween}</dd><dt>{props.ru?"Объём B/A":"Volume B/A"}</dt><dd>{comparison.volumeRatio===null?"—":comparison.volumeRatio.toFixed(2)+"×"}</dd><dt>{props.ru?"Диапазон B/A":"Range B/A"}</dt><dd>{comparison.rangeRatio===null?"—":comparison.rangeRatio.toFixed(2)+"×"}</dd></dl>:<p>{props.ru?"Выберите более позднюю закрытую свечу B с непрерывной историей от A.":"Select a later closed candle B with contiguous history from A."}</p>}
        <small>{props.ru?"Историческое сравнение, не прогноз.":"Historical comparison, not a forecast."}</small>
      </section>}
    </section>}
    {overlay&&props.interactive&&state==="ready"&&<div className="vcp-native-export-row" data-vcp-native-scenario={overlay.id}>
      <button type="button" data-vcp-native-scenario-evidence="trigger" onClick={()=>props.onEvidence(overlay.triggerEvidenceId)}>{props.ru?"Подтверждение":"Confirmation"} · {formatVetoPrice(overlay.trigger)}</button>
      {overlay.invalidationEvidenceId&&overlay.invalidation!==null&&<button type="button" data-vcp-native-scenario-evidence="invalidation" onClick={()=>props.onEvidence(overlay.invalidationEvidenceId!)}>{props.ru?"Отмена гипотезы":"Invalidation"} · {formatVetoPrice(overlay.invalidation)}</button>}
      <button type="button" data-vcp-native-scenario-dismiss onClick={props.onScenarioDismiss}>{props.ru?"Сбросить сценарий":"Clear scenario"}</button>
    </div>}
    {props.interactive&&<div className="veto-engine-native-toolbar vcp-native-controls" aria-label={props.ru?"Управление Canvas":"Canvas controls"}>
      {([["in","+",props.ru?"Увеличить масштаб Canvas":"Zoom Canvas in"],["out","−",props.ru?"Уменьшить масштаб Canvas":"Zoom Canvas out"],["latest","→",props.ru?"Последняя свеча Canvas":"Canvas latest candle"],["reset","↺",props.ru?"Сбросить Canvas":"Reset Canvas"]] as const).map(([action,label,description])=>
        <button key={action} type="button" data-vcp-native-action={action} aria-label={description} title={description} disabled={state!=="ready"} onClick={()=>instance.current?.navigate(action)}>{label}</button>)}
    </div>}
    <div className="vcp-native-export-row"><button type="button" data-vcp-native-export="png" disabled={state!=="ready"} onClick={()=>void exportPng()}>PNG · Canvas</button>
      {props.interactive&&pinnedTime!==null&&<button type="button" data-vcp-native-replay={pinnedTime} disabled={!props.canReplayAt(pinnedTime)} onClick={()=>{if(props.canReplayAt(pinnedTime)){props.onReplay(pinnedTime);setPinned(null);}}}>{props.ru?"Replay с выбранной свечи":"Replay to selected candle"}</button>}
      {exportError&&<span role="status">{props.ru?"Экспорт недоступен — дождитесь синхронизации графика.":"Export unavailable — chart window must be synchronized."}</span>}
    </div>
    {props.interactive&&props.drawingTool!=="cursor"&&<div className="vcp-native-draft" role="status" data-vcp-native-draft={draft?"second":"first"}>
      <span>{DRAWING_TOOLS[props.drawingTool][props.ru?"ru":"en"]} · {draft?(props.ru?"Выберите вторую опору":"Choose second anchor"):(props.ru?"Выберите опору":"Choose an anchor")}</span>
      <button type="button" onClick={()=>props.onDrawingTool("cursor")}>{props.ru?"Отмена":"Cancel"}</button>
    </div>}
    {state==="error"&&<p role="status">{props.ru?"Canvas недоступен. Основной график сохранён.":"Canvas unavailable. Primary chart remains available."}</p>}
  </section>;
}
