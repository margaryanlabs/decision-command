import {nativeObservedOverlay} from "../../src/domain/veto-native-range-overlay";
import {
  CandlestickSeries,
  ColorType,
  createChart,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type UTCTimestamp,
} from "lightweight-charts";
import {mountNativePlanControls} from "./engine-comparison-plan";
import {nativeScenarioEvidenceAt,type NativeScenarioOverlay,type NativePlanLevel,type NativePlanLine,type NativeHelixMark} from "../../src/domain/chart-terminal-native-model";
import { drawingSegments } from "../../src/domain/chart-drawings";
import type { ChartStudy } from "../../src/domain/chart-studies";
import { projectNativeStudies } from "./engine-comparison-studies";
import { zoomChartViewport, sameChartViewport } from "../../src/domain/chart-viewport";
import { mountComparisonHandles } from "./engine-comparison-handles";
import { extendedNativeMarks, extendedMarkHit } from "./engine-comparison-native-marks";
import type {AutoChartResult} from "../../src/domain/auto-chart-analysis";
import type {NativeChartInterval} from "../../src/domain/chart-native-intervals";
import type {RendererEvidence,RendererLayer} from "../../src/domain/chart-renderer-evidence";

// Geometry adapter has no dependency on the legacy scenario benchmark.
export type NativePlotModel={result:AutoChartResult;plot:AutoChartResult;objects:RendererEvidence<NativeChartInterval>[];extendedLayers:RendererLayer[]};
import { comparisonDrawingPoint, nativeDrawingHit, nativeDrawingAppearance, type ComparisonDrawing } from "./engine-comparison-drawings";
import { comparisonEvidenceAt, comparisonLogicalRange, nativeComparisonWindow, type ComparisonView } from "./engine-comparison-interaction";

const time = (ms: number) => (ms / 1000) as UTCTimestamp;

export function mountLightweight(host: HTMLDivElement, model: NativePlotModel, view: ComparisonView) {
  // Own the host resize so the library cannot change the requested candle
  // count during its initial asynchronous autosize or a Fold transition.
  let measuredWidth = Math.max(1,host.clientWidth);
  let measuredHeight = Math.max(1,host.clientHeight);
  const chart = createChart(host, {
    autoSize: false, width: measuredWidth, height: measuredHeight,
    ...(view.readOnly ? { handleScroll: false, handleScale: false } : {}),
    layout: {
      background: { type: ColorType.Solid, color: "#0A0A0C" },
      textColor: "#a5a5ad",
      attributionLogo: true,
    },
    grid: { vertLines: { color: "#242428" }, horzLines: { color: "#242428" } },
    timeScale: { timeVisible: true, rightOffset: 0, lockVisibleTimeRangeOnResize: false },
  });
  let theme: "dark"|"light" = "dark";
  const ink=()=>theme==="light"?{background:"#F5F5F6",text:"#34343B",muted:"#64646D",grid:"#DEDEE3",selected:"#202025"}:{background:"#0A0A0C",text:"#B8B8C0",muted:"#8C8C94",grid:"#242428",selected:"#F5F5F6"};
  const candles = chart.addSeries(CandlestickSeries, {
    upColor: "#61BDA9", downColor: "#D4828B",
    wickUpColor: "#61BDA9", wickDownColor: "#D4828B", borderVisible: false,
  });
  candles.setData(model.plot.rows.map(({ openTime, open, high, low, close }) =>
    ({ time: time(openTime), open, high, low, close })));
  const volume = chart.addSeries(HistogramSeries, {
    priceScaleId: "", priceFormat: { type: "volume" }, lastValueVisible: false,
    priceLineVisible: false,
  });
  volume.priceScale().applyOptions({ scaleMargins: { top: 0.83, bottom: 0 } });
  volume.setData(model.plot.rows.map((row) => ({
    time: time(row.openTime), value: row.volume, color: row.close >= row.open ? "#427d71" : "#8a555d",
  })));

  // Market semantics belong to the object, not the theme or selection state.
  // Only focused boundaries get price-axis tags; the native axis handles collision.
  const objectColor = (side: string) => side === "support" ? "#61BDA9" : side === "resistance" ? "#D4828B" : "#a5a5ad";
  const paint = new Map<string, (selected: boolean, visible: boolean, opposing: boolean) => void>();
  const objectResources=new Map<string,{key:string;dispose:()=>void}>();
  let evidenceObjects=model.objects, extendedLayers=model.extendedLayers;
  let selectedId: string | null = null;
  let opposingId: string | null = null;
  let confirmedThrough = 0;
  let activeScenarioOverlay:NativeScenarioOverlay|null=null;
  let overlayLines: ReturnType<typeof candles.createPriceLine>[]=[];
  const refreshScenarioVisibility=()=>{
    const visible=activeScenarioOverlay!==null&&confirmedThrough===model.result.lastCloseTime;
    for(const line of overlayLines)line.applyOptions({lineVisible:visible,axisLabelVisible:visible});
    host.dataset["engineScenarioOverlay"]=visible?"conditional":"none";
  };
  const applyObjects = () => {
    for (const object of evidenceObjects) {
      paint.get(object.id)?.(object.id === selectedId, object.confirmedAt <= confirmedThrough, object.id === opposingId);
    }
  };
  function installObject(object:typeof evidenceObjects[number]) {
    const key=JSON.stringify(object);
    const color = objectColor(object.side);
    if (object.line) {
      const series = chart.addSeries(LineSeries, {
        color, lineWidth: 1, priceLineVisible: false, lastValueVisible: false,
        crosshairMarkerVisible: false, autoscaleInfoProvider: () => null,
      });
      series.setData([
        { time: time(object.line.from), value: object.line.startPrice },
        { time: time(object.line.to), value: object.line.endPrice },
      ]);
      paint.set(object.id, (selected, visible, opposing) =>
        series.applyOptions({ visible, color, lineWidth: selected ? 3 : opposing ? 2 : 1 }));
      objectResources.set(object.id,{key,dispose:()=>chart.removeSeries(series)});
    } else {
      const line = candles.createPriceLine({
        price: object.price, color, lineWidth: 1, lineStyle: LineStyle.Dashed,
        axisLabelVisible: false, title: object.side === "support" ? "S" : "R",
      });
      const band = object.band;
      const boundaries = band && band.every(value => Number.isFinite(value) && value > 0) && band[0] < band[1]
        ? band.map(price => candles.createPriceLine({price, color, lineWidth: 1,
            lineStyle: LineStyle.Dotted, axisLabelVisible: false, lineVisible: false}))
        : [];
      paint.set(object.id, (selected, visible, opposing) => {
        line.applyOptions({ lineVisible: visible, axisLabelVisible: visible && (selected || opposing),
          color, lineWidth: selected ? 3 : opposing ? 2 : 1 });
        for (const boundary of boundaries) boundary.applyOptions({lineVisible: visible && selected});
      });
      objectResources.set(object.id,{key,dispose:()=>{for(const boundary of boundaries)candles.removePriceLine(boundary);candles.removePriceLine(line);}});
    }
  }
  for(const object of evidenceObjects)installObject(object);
  // Selected S/R bands are native Canvas primitives, behind the candles.
  // The bounds are the original observed cluster prices; no invented padding.
  let requestBandUpdate: (() => void) | undefined;
  const bandView = {
    zOrder: () => "bottom" as const,
    renderer: () => ({
      draw: (target: Parameters<import("lightweight-charts").IPrimitivePaneRenderer["draw"]>[0]) => {
        const selected = evidenceObjects.find(o => o.id === selectedId &&
          o.confirmedAt <= confirmedThrough && (o.kind === "support_zone" || o.kind === "resistance_zone"));
        const band = selected?.band;
        if (!selected || !band || !band.every(p => Number.isFinite(p) && p > 0) || band[0] >= band[1]) return;
        const y1 = candles.priceToCoordinate(band[0]), y2 = candles.priceToCoordinate(band[1]);
        if (y1 == null || y2 == null) return;
        target.useMediaCoordinateSpace(({context: ctx,mediaSize}) => {
          const top = Math.max(0,Math.min(y1,y2)), bottom = Math.min(mediaSize.height,Math.max(y1,y2));
          if (bottom <= top) return;
          ctx.save();
          ctx.fillStyle = selected.side === "support" ? "rgba(97,189,169,0.12)" : "rgba(212,130,139,0.12)";
          ctx.fillRect(0,top,mediaSize.width,bottom-top);
          ctx.restore();
        });
      },
    }),
  };
  const bandPrimitive: import("lightweight-charts").ISeriesPrimitive<import("lightweight-charts").Time> = {
    paneViews: () => [bandView],
    attached: ({requestUpdate}) => { requestBandUpdate = requestUpdate; },
    detached: () => { requestBandUpdate = undefined; },
  };
  candles.attachPrimitive(bandPrimitive);
  const scale = chart.timeScale();
  const marks = () => extendedNativeMarks(view.extendedLayers ? extendedLayers : [],
    confirmedThrough,scale.width(),chart.paneSize().height,(timestamp,price)=>{
      const x=scale.timeToCoordinate(time(timestamp)), y=candles.priceToCoordinate(price);
      return x==null||y==null?null:{x,y};
    });
  let requestMarksUpdate: (()=>void)|undefined;
  const marksPrimitive: import("lightweight-charts").ISeriesPrimitive<import("lightweight-charts").Time> = {
    attached: ({requestUpdate}) => {requestMarksUpdate=requestUpdate;},
    detached: () => {requestMarksUpdate=undefined;},
    paneViews: () => [{
      zOrder: () => "top" as const,
      renderer: () => ({
        draw: (target: Parameters<import("lightweight-charts").IPrimitivePaneRenderer["draw"]>[0]) => {
          const items=marks();
          target.useMediaCoordinateSpace(({context:ctx,mediaSize})=>{
            const labels:{x:number;y:number;w:number}[]=[];
            ctx.save();
            ctx.font="11px system-ui";
            for(const m of items){
              const active=m.id===selectedId;
              ctx.strokeStyle=active?ink().selected:m.candidate?ink().text:ink().muted;
              ctx.fillStyle=ctx.strokeStyle;
              ctx.lineWidth=active?2:1;
              ctx.setLineDash(m.candidate?[4,3]:[]);
              ctx.beginPath();
              if(m.dot){ctx.arc(m.a.x,m.a.y,active?4:3,0,Math.PI*2);ctx.fill();}
              else{ctx.moveTo(m.a.x,m.a.y);ctx.lineTo(m.b.x,m.b.y);ctx.stroke();}
            }
            // Selected label wins; retain geometry even when labels collide.
            for(const m of [...items].sort((a,b)=>Number(b.id===selectedId)-Number(a.id===selectedId))){
              if(!m.label)continue;
              const w=ctx.measureText(m.label).width+8;
              const x=Math.max(2,Math.min(mediaSize.width-w-2,m.dot?m.a.x+5:m.b.x-w-3));
              const y=Math.max(14,Math.min(mediaSize.height-3,m.a.y-5));
              if(labels.some(l=>Math.abs(l.y-y)<15&&x<l.x+l.w&&l.x<x+w))continue;
              labels.push({x,y,w});
              ctx.fillStyle=ink().background;ctx.fillRect(x,y-12,w,15);
              ctx.fillStyle=m.id===selectedId?ink().selected:ink().text;
              ctx.fillText(m.label,x+4,y);
            }
            ctx.restore();
          });
        },
      }),
    }],
  };
  if(view.extendedLayers)candles.attachPrimitive(marksPrimitive);
  let formingTime:number|null=null;
  let requestedRange = comparisonLogicalRange(model.plot.rows, view.viewport);
  let restoring = true;
  let restoreFrame: number | null = null;
  let disposed = false;
  scale.setVisibleLogicalRange(requestedRange);
  let handles: ReturnType<typeof mountComparisonHandles> | null = null;
  let planControls:ReturnType<typeof mountNativePlanControls>|null=null;
  let linkedRow:import("../../src/data/market/market-intelligence").Candle|null=null;
  let linkedLine:HTMLDivElement|null=null;
  let draftAnchor:import("../../src/domain/chart-drawings").DrawingPoint|null=null;
  let draftMarker:HTMLDivElement|null=null;
  const refreshDraft=()=>{
    if(!draftMarker)return;
    const row=draftAnchor?model.plot.rows.find(r=>r.closeTime===draftAnchor?.time):null;
    const x=row?scale.timeToCoordinate(time(row.openTime)):null,y=draftAnchor?candles.priceToCoordinate(draftAnchor.price):null;
    draftMarker.hidden=x==null||y==null||x<0||x>scale.width()||y<0||y>chart.paneSize().height;
    if(x!=null&&y!=null){draftMarker.style.left=x+"px";draftMarker.style.top=y+"px";}
  };
  // Visual-only native range/pin guides: no pointer interception, no price or time series mutation.
  let rangeGuide:HTMLDivElement|null=null,pinGuide:HTMLDivElement|null=null;
  let rangeSelection:{first:number;last:number}|null=null,pinTime:number|null=null;
  const refreshRangeEvidence=()=>{
    const coordinate=(stamp:number)=>{const row=model.plot.rows.find(r=>r.closeTime===stamp);return row?scale.timeToCoordinate(time(row.openTime)):null;};
    const half=Math.max(1,scale.options().barSpacing/2);
    const width=scale.width(),height=chart.paneSize().height;
    const draw=(el:HTMLDivElement|null,first:number|null,last:number|null,margin:number)=>{
      if(!el)return;
      const box=nativeObservedOverlay(first,last,margin,width);
      el.hidden=!box||height<=0;
      if(box){el.style.left=box.left+"px";el.style.width=box.width+"px";el.style.height=height+"px";}
    };
    draw(rangeGuide,rangeSelection?coordinate(rangeSelection.first):null,rangeSelection?coordinate(rangeSelection.last):null,half);
    draw(pinGuide,pinTime===null?null:coordinate(pinTime),pinTime===null?null:coordinate(pinTime),1);
  };
  const refreshLinked=()=>{
    if(!linkedLine)return;
    const x=linkedRow?scale.timeToCoordinate(time(linkedRow.openTime)):null;
    linkedLine.hidden=x==null||x<0||x>scale.width();
    if(x!=null){linkedLine.style.left=x+"px";linkedLine.style.height=chart.paneSize().height+"px";}
  };
  const updateRange = (publish = true) => {
    if (restoring || disposed) return;
    const range = scale.getVisibleLogicalRange();
    if (!range) return;
    const next = nativeComparisonWindow(model.plot.rows, range.from, range.to, formingTime!==null);
    if (!next) return;
    requestedRange = {from:range.from,to:range.to};
    handles?.schedule();
    planControls?.schedule();
    refreshLinked();
    refreshDraft();
    refreshRangeEvidence();
    host.dataset["engineObservedEnd"] = String(next.endTime ?? model.plot.rows.at(-1)?.closeTime ?? "");
    host.dataset["engineObservedCount"] = String(next.count);
    host.dataset["engineRange"] = Math.round(range.from) + ":" + Math.round(range.to);
    const edge = next.endTime ?? model.plot.rows.at(-1)?.closeTime ?? 0;
    if (edge !== confirmedThrough) {
      confirmedThrough = edge;
      applyObjects();
      requestBandUpdate?.();
    }
    refreshScenarioVisibility();
    requestMarksUpdate?.();
    host.dataset["engineExtendedMarks"] = String(marks().length);
    if(publish)view.onViewport(next);
  };
  // Restore once after the native pane has laid out its new dimensions.
  // During this frame do not publish transient ranges to the parent/follower.
  const restoreRange = (range: {from:number;to:number}, publish = !view.controlledViewport) => {
    requestedRange = range;
    restoring = true;
    if (restoreFrame != null) cancelAnimationFrame(restoreFrame);
    scale.setVisibleLogicalRange(range);
    restoreFrame = requestAnimationFrame(() => {
      restoreFrame = null;
      if (disposed) return;
      scale.setVisibleLogicalRange(requestedRange);
      restoring = false;
      updateRange(publish);
    });
  };
  const observer = new ResizeObserver(() => {
    const width=host.clientWidth, height=host.clientHeight;
    if(disposed || width<=0 || height<=0 || (width===measuredWidth&&height===measuredHeight)) return;
    measuredWidth=width; measuredHeight=height;
    const range={...requestedRange};
    restoring=true;
    chart.resize(width,height);
    restoreRange(range);
  });
  observer.observe(host);
  let allManualDrawings:readonly ComparisonDrawing[]=[];
  const pick = (event: { point?: { x: number; y: number }; paneIndex?: number }) => {
    if (restoring || disposed || view.readOnly || (event.paneIndex != null && event.paneIndex !== 0) || !event.point || event.point.x < 0 || event.point.x > scale.width() ||
      event.point.y < 0 || event.point.y > chart.paneSize().height) return;
    const logical = scale.coordinateToLogical(event.point.x);
    const price = candles.coordinateToPrice(event.point.y);
    const anchor = logical == null || price == null ? null :
      comparisonDrawingPoint(model.plot.rows, Math.round(logical), price);
    if (view.onPlotPoint?.(anchor)) return;
    const manualId=view.onDrawingSelect&&nativeDrawingHit(allManualDrawings,event.point,{left:0,right:scale.width(),top:0,bottom:chart.paneSize().height,
      x:t=>scale.timeToCoordinate(time(t))??NaN,y:p=>candles.priceToCoordinate(p)??NaN});
    if(manualId){view.onDrawingSelect?.(manualId);return;}
    const scenarioId=confirmedThrough===model.result.lastCloseTime?nativeScenarioEvidenceAt(activeScenarioOverlay,event.point.y,p=>candles.priceToCoordinate(p)):null;
    if(scenarioId){view.onEvidence(scenarioId);return;}
    const extendedId=extendedMarkHit(marks(),event.point);
    if(extendedId){view.onEvidence(extendedId);return;}
    const id = comparisonEvidenceAt(evidenceObjects, event.point, confirmedThrough, (price, openTime) => {
      const y = candles.priceToCoordinate(price);
      const x = openTime == null ? 0 : scale.timeToCoordinate(time(openTime));
      return x == null || y == null ? null : { x, y };
    });
    if (id) view.onEvidence(id);
    else if(anchor)view.onCandleSelect?.(anchor.time);
  };
  const onLogicalRangeChange=()=>updateRange(true);
  scale.subscribeVisibleLogicalRangeChange(onLogicalRangeChange);
  chart.subscribeClick(pick);
  const byTime=new Map(model.plot.rows.map(row=>[time(row.openTime),row]));
  let hoverTime:UTCTimestamp|null=null;
  const publishHover=(row:typeof model.plot.rows[number]|null)=>{
    if(!view.onHoverCandle||disposed)return;
    const next=row?time(row.openTime):null;
    if(next===hoverTime)return;
    hoverTime=next;
    host.dataset["engineHoveredClose"]=row?String(row.closeTime):"none";
    view.onHoverCandle(row);
  };
  const onCrosshair=(event:{time?:import("lightweight-charts").Time;point?:{x:number;y:number};paneIndex?:number})=>{
    if(view.controlledViewport||!view.onHoverCandle||disposed)return;
    const t=event.point&&(event.paneIndex==null||event.paneIndex===0)&&typeof event.time==="number"?event.time as UTCTimestamp:null;
    publishHover(t!=null?byTime.get(t)??null:null);
  };
  // Terminal hover uses observed bar coordinates in the real price pane.
  // Pointer events include mouse/pen/touch and do not depend on crosshair event ordering.
  let hoverFrame=0;
  let pointer:{x:number;y:number}|null=null;
  const readPointer=()=>{
    hoverFrame=0;
    if(disposed||restoring||!pointer){publishHover(null);return;}
    const pane=host.querySelector("canvas");
    const rect=pane?.getBoundingClientRect();
    if(!rect||rect.width<=0||rect.height<=0){publishHover(null);return;}
    const x=(pointer.x-rect.left)*scale.width()/rect.width;
    const y=(pointer.y-rect.top)*chart.paneSize().height/rect.height;
    if(x<0||x>=scale.width()||y<0||y>=chart.paneSize().height){publishHover(null);return;}
    const logical=scale.coordinateToLogical(x);
    const index=logical==null?-1:Math.round(logical);
    const row=model.plot.rows[index];
    publishHover(row&&index>=Math.ceil(requestedRange.from)&&index<=Math.floor(requestedRange.to)?row:null);
  };
  const onNativePointerMove=(event:PointerEvent)=>{
    if(!view.controlledViewport||!view.onHoverCandle||view.readOnly)return;
    pointer={x:event.clientX,y:event.clientY};
    if(!hoverFrame)hoverFrame=requestAnimationFrame(readPointer);
  };
  const onNativePointerLeave=()=>{
    pointer=null;
    if(hoverFrame){cancelAnimationFrame(hoverFrame);hoverFrame=0;}
    publishHover(null);
  };
  chart.subscribeCrosshairMove(onCrosshair);
  host.addEventListener("pointermove",onNativePointerMove,{passive:true});
  host.addEventListener("pointerleave",onNativePointerLeave);
  host.addEventListener("pointercancel",onNativePointerLeave);
  restoreRange(requestedRange);
  if (!view.readOnly && view.onDrawingMove) handles = mountComparisonHandles(host, {
    project: point => {
      const x = scale.timeToCoordinate(time(point.timestamp)), y = candles.priceToCoordinate(point.value);
      return x == null || y == null || x < 0 || x > scale.width() || y < 0 || y > chart.paneSize().height ? null : {x,y};
    },
    unproject: point => {
      if (point.x < 0 || point.x > scale.width() || point.y < 0 || point.y > chart.paneSize().height) return null;
      const logical = scale.coordinateToLogical(point.x), price = candles.coordinateToPrice(point.y);
      return logical == null || price == null ? null : comparisonDrawingPoint(model.plot.rows, Math.round(logical), price);
    },
    commit: view.onDrawingMove,
  });
  // Advanced manual tools share the same geometry as the existing SVG.
  let nativeDrawings: readonly ComparisonDrawing[]=[];
  let nativeSelectedDrawing:string|null=null;
  let requestDrawingUpdate:(()=>void)|undefined;
  const nativeDrawingPrimitive: import("lightweight-charts").ISeriesPrimitive<import("lightweight-charts").Time> = {
    attached:({requestUpdate})=>{requestDrawingUpdate=requestUpdate;},
    detached:()=>{requestDrawingUpdate=undefined;},
    paneViews:()=>[{
      zOrder:()=>"top" as const,
      renderer:()=>({
        draw:(target:Parameters<import("lightweight-charts").IPrimitivePaneRenderer["draw"]>[0])=>{
          target.useMediaCoordinateSpace(({context:ctx,mediaSize})=>{
            ctx.save();
            ctx.beginPath();ctx.rect(0,0,mediaSize.width,mediaSize.height);ctx.clip();
            ctx.font="11px system-ui";
            for(const d of nativeDrawings){
              const points=d.points.map(p=>({time:p.timestamp,price:p.value}));
              const x=(timestamp:number)=>scale.timeToCoordinate(time(timestamp))??NaN;
              const y=(price:number)=>candles.priceToCoordinate(price)??NaN;
              if(!points.every(p=>Number.isFinite(x(p.time))&&Number.isFinite(y(p.price))))continue;
              // Native time scale preserves anchor order, including reverse rays.
              if(d.kind==="horizontal-ray" && x(points[0]!.time)>mediaSize.width)continue;
              const segments=drawingSegments(d.kind,points,{left:0,right:mediaSize.width,top:0,bottom:mediaSize.height,x,y});
              const appearance=nativeDrawingAppearance(d,nativeSelectedDrawing);
              ctx.strokeStyle=appearance.selected?ink().selected:ink().text;
              ctx.fillStyle=ctx.strokeStyle;
              ctx.lineWidth=appearance.width;
              ctx.setLineDash(appearance.dashed?[3,3]:[]);
              if(d.kind==="rectangle"||d.kind==="price-range"){
                const a=points[0]!,b=points[1]!;
                ctx.save();ctx.fillStyle="rgba(165,165,173,0.10)";
                ctx.fillRect(Math.min(x(a.time),x(b.time)),Math.min(y(a.price),y(b.price)),Math.abs(x(a.time)-x(b.time)),Math.abs(y(a.price)-y(b.price)));
                ctx.restore();
              }
              for(const seg of segments){
                if(![seg.x1,seg.x2,seg.y1,seg.y2].every(Number.isFinite))continue;
                ctx.beginPath();ctx.moveTo(seg.x1,seg.y1);ctx.lineTo(seg.x2,seg.y2);ctx.stroke();
                if(seg.label)ctx.fillText(seg.label,Math.max(2,Math.min(mediaSize.width-45,seg.x2+4)),seg.y2-3);
              }
              if(d.kind==="price-range"){
                const a=points[0]!,b=points[1]!;
                const change=(b.price/a.price-1)*100;
                const hours=Math.abs(b.time-a.time)/3600000;
                ctx.fillText((change>=0?"+":"")+change.toFixed(2)+"% · "+hours.toFixed(0)+"h",Math.max(2,Math.min(mediaSize.width-112,Math.min(x(a.time),x(b.time)))),Math.max(13,Math.min(y(a.price),y(b.price))-5));
              }
            }
            ctx.restore();
          });
        }
      })
    }]
  };
  candles.attachPrimitive(nativeDrawingPrimitive);
  const manualDisposers: (() => void)[] = [];
  const manualColorUpdates: (()=>void)[]=[];
  let manualKey="";
  function setDrawings(drawings: readonly ComparisonDrawing[], selectedDrawingId: string | null = null) {
    const key=JSON.stringify(drawings);
    if(key===manualKey){
      if(nativeSelectedDrawing===selectedDrawingId)return;
      nativeSelectedDrawing=selectedDrawingId;
      for(const update of manualColorUpdates)update();
      requestDrawingUpdate?.();
      handles?.update(drawings,selectedDrawingId);
      return;
    }
    manualKey=key;
    const range = {...requestedRange};
    restoring=true;
    for (const remove of manualDisposers.splice(0)) remove();
    manualColorUpdates.length=0;
    allManualDrawings=drawings;
    nativeDrawings=drawings.filter(d=>d.kind!=="horizontal"&&d.kind!=="trendline");
    nativeSelectedDrawing=selectedDrawingId;
    requestDrawingUpdate?.();
    for (const drawing of drawings) {
      if (drawing.kind !== "horizontal" && drawing.kind !== "trendline") continue;
      if (drawing.kind === "horizontal") {
        const options=()=>{
          const a=nativeDrawingAppearance(drawing,nativeSelectedDrawing);
          return {price:drawing.points[0]!.value,color:a.selected?ink().selected:ink().text,lineWidth:a.width,
            lineStyle:a.dashed?LineStyle.Dashed:LineStyle.Solid,axisLabelVisible:a.axisLabel};
        };
        const line = candles.createPriceLine(options());
        manualDisposers.push(() => candles.removePriceLine(line));
        manualColorUpdates.push(()=>line.applyOptions(options()));
      } else {
        const options=()=>{
          const a=nativeDrawingAppearance(drawing,nativeSelectedDrawing);
          return {color:a.selected?ink().selected:ink().text,lineWidth:a.width,lineStyle:a.dashed?LineStyle.Dashed:LineStyle.Solid};
        };
        const series = chart.addSeries(LineSeries, {...options(),priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false,autoscaleInfoProvider:()=>null});
        series.setData([...drawing.points].sort((a,b) => a.timestamp-b.timestamp).map(point => ({time: time(point.timestamp), value: point.value})));
        manualDisposers.push(() => chart.removeSeries(series));
        manualColorUpdates.push(()=>series.applyOptions(options()));
      }
    }
    restoreRange(range);
    host.dataset["engineManualCount"] = String(drawings.length);
    handles?.update(drawings, selectedDrawingId);
  }
  const studyDisposers: (()=>void)[]=[];
  const studyGuideColorUpdates:(()=>void)[]=[];
  let studyKey="";
  function setStudies(studies:readonly ChartStudy[],anchorCloseTime:number|null=null) {
    const anchor=studies.some(s=>s.id==="anchored-vwap"&&!s.hidden)?anchorCloseTime:null;
    const key=JSON.stringify([studies,anchor]);
    if(key===studyKey)return;
    studyKey=key;
    const range={...requestedRange};
    restoring=true;
    for(const remove of studyDisposers.splice(0))remove();
    studyGuideColorUpdates.length=0;
    const projected=projectNativeStudies(model.plot.rows,view.studyStep??3_600_000,studies,(model.result.lastCloseTime??0)+1,anchor);
    const panes=new Map<string,number>();
    for(const study of projected){
      const group=study.id.split(":").slice(0,2).join(":");
      if(study.pane&&!panes.has(group))panes.set(group,panes.size+1);
      const pane=study.pane?panes.get(group)!:0;
      const data=study.points.map(p=>p.value===undefined?{time:time(p.time)}:{time:time(p.time),value:p.value});
      const common={color:study.color,priceLineVisible:false,lastValueVisible:false};
      if(study.histogram){
        const series=chart.addSeries(HistogramSeries,common,pane);
        series.setData(data);
        studyDisposers.push(()=>chart.removeSeries(series));
      }else{
        const series=chart.addSeries(LineSeries,{...common,lineWidth:Math.max(1,Math.min(4,study.width)) as 1|2|3|4,
          lineStyle:study.dashed?LineStyle.Dashed:LineStyle.Solid,crosshairMarkerVisible:false},pane);
        series.setData(data);
        // Only the first series in each pane owns the shared reference guides.
        // No price-axis labels or signal semantics are attached to these guides.
        for(const price of study.referenceLevels){
          const guide=series.createPriceLine({price,color:ink().muted,lineWidth:1,
            lineStyle:LineStyle.Dotted,axisLabelVisible:false,title:""});
          studyGuideColorUpdates.push(()=>guide.applyOptions({color:ink().muted}));
        }
        studyDisposers.push(()=>chart.removeSeries(series));
      }
    }
    // Allocate separate native scales for oscillators instead of distorting price.
    const allPanes=chart.panes();
    allPanes[0]?.setStretchFactor(4);
    for(const pane of allPanes.slice(1))pane.setStretchFactor(1);
    host.dataset["engineStudySeries"]=String(projected.length);
    host.dataset["engineStudyPanes"]=String(panes.size);
    restoreRange(range);
  }
  let overlayKey="";
  function setScenarioOverlay(overlay:NativeScenarioOverlay|null){
    const key=JSON.stringify(overlay);
    if(key===overlayKey)return;
    overlayKey=key;
    activeScenarioOverlay=null;
    for(const line of overlayLines)candles.removePriceLine(line);
    overlayLines=[];
    if(overlay && overlay.tradeAuthorized===false && Number.isFinite(overlay.trigger) && overlay.trigger>0){
      activeScenarioOverlay=overlay;
      overlayLines.push(candles.createPriceLine({price:overlay.trigger,color:"#681A2B",lineWidth:2,
        lineStyle:LineStyle.Dashed,axisLabelVisible:true,title:"IF · "+overlay.direction}));
      if(overlay.invalidation!=null&&Number.isFinite(overlay.invalidation)&&overlay.invalidation>0)
        overlayLines.push(candles.createPriceLine({price:overlay.invalidation,color:"#8C8C94",lineWidth:1,
          lineStyle:LineStyle.Dotted,axisLabelVisible:true,title:"Invalidation"}));
    }
    refreshScenarioVisibility();
  }
  let midLine: ReturnType<typeof candles.createPriceLine>|null=null;
  function setLiveMid(price:number|null){
    if(price==null||!Number.isFinite(price)||price<=0){
      if(midLine)candles.removePriceLine(midLine);
      midLine=null;
    }else if(midLine)midLine.applyOptions({price});
    else midLine=candles.createPriceLine({price,color:"#8C8C94",lineWidth:1,
      lineStyle:LineStyle.Dotted,axisLabelVisible:true,title:"MID"});
    host.dataset["engineLiveMid"]=midLine?"visible":"none";
  }
  let automaticEma: import("lightweight-charts").ISeriesApi<"Line">[]=[];
  // Use the existing analyzer's exact automatic EMA series (20/50), not EMA21.
  function setAutomaticEma(enabled:boolean){
    if(enabled&&automaticEma.length)return;
    if(!enabled&&!automaticEma.length)return;
    const range={...requestedRange};restoring=true;
    for(const series of automaticEma)chart.removeSeries(series);
    automaticEma=[];
    if(enabled){
      for(const [index,values] of [model.result.ema20,model.result.ema50].entries()){
        const series=chart.addSeries(LineSeries,{color:index?ink().muted:ink().text,
          lineWidth:1,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false});
        series.setData(model.result.rows.map((row,i)=>values[i]==null?{time:time(row.openTime)}:{time:time(row.openTime),value:values[i]!}));
        automaticEma.push(series);
      }
    }
    host.dataset["engineAutomaticEma"]=String(automaticEma.length);
    restoreRange(range);
  }
  let formingRevision="";
  function setFormingCandle(forming:{row:import("../../src/data/market/market-intelligence").Candle;source:"stream"|"snapshot"}|null){
    const row=forming?.row;
    const revision=row?[row.openTime,row.closeTime,row.open,row.high,row.low,row.close,row.volume,forming?.source].join("|"):"none";
    if(revision===formingRevision)return;
    formingRevision=revision;
    const nextTime=row?.openTime??null;
    const changed=nextTime!==formingTime;
    if(changed)restoring=true;
    if(row&&forming){
      // Native series only; model.plot.rows remains the closed-only authority.
      candles.update({time:time(row.openTime),open:row.open,high:row.high,low:row.low,close:row.close,
        color:row.close>=row.open?"#498E80":"#A8616C"});
      volume.update({time:time(row.openTime),value:row.volume,color:row.close>=row.open?"#427d71":"#8a555d"});
    }else if(formingTime!==null){
      candles.setData(model.plot.rows.map(r=>({time:time(r.openTime),open:r.open,high:r.high,low:r.low,close:r.close})));
      volume.setData(model.plot.rows.map(r=>({time:time(r.openTime),value:r.volume,color:r.close>=r.open?"#427d71":"#8a555d"})));
    }
    if(changed){
      const last=model.plot.rows.length-1;
      // Add only one forming slot; preserve the original closed left edge.
      const wasLatest=requestedRange.to>=last;
      const next={...requestedRange,to:wasLatest?Math.max(last,requestedRange.to+(nextTime!==null?1:-1)):requestedRange.to};
      formingTime=nextTime;
      restoreRange(next);
    }
    host.dataset["engineFormingCandle"]=forming?.source??"none";
  }
  function setTheme(next:"dark"|"light"){
    theme=next;
    const colors=ink();
    chart.applyOptions({layout:{background:{type:ColorType.Solid,color:colors.background},textColor:colors.text},
      grid:{vertLines:{color:colors.grid},horzLines:{color:colors.grid}}});
    host.dataset["engineTheme"]=theme;
    for(const update of manualColorUpdates)update();
    for(const update of studyGuideColorUpdates)update();
    automaticEma.forEach((series,index)=>series.applyOptions({color:index?colors.muted:colors.text}));
    requestBandUpdate?.();
    requestDrawingUpdate?.();
    requestMarksUpdate?.();
  }
  const planSeries=new Map<NativePlanLevel,ReturnType<typeof candles.createPriceLine>>();
  let planValues:readonly NativePlanLine[]=[];
  let planKey="";
  function planColor(level:NativePlanLevel){return level==="stop"?"#D4828B":level==="target"?"#61BDA9":ink().selected;}
  function setPlanOverlay(lines:readonly NativePlanLine[],mark:NativeHelixMark|null,editable:boolean,ru:boolean,
    onPrice:(level:NativePlanLevel,price:number)=>void,onHelix:()=>void){
    planValues=lines;
    const key=JSON.stringify([lines,mark,editable,ru,theme]);
    if(key===planKey)return;
    planKey=key;
    for(const [level,line] of planSeries){if(!lines.some(p=>p.level===level)){candles.removePriceLine(line);planSeries.delete(level);}}
    for(const item of lines){
      const opts={price:item.price,color:planColor(item.level),lineWidth:1 as const,lineStyle:LineStyle.Dashed,axisLabelVisible:true,
        title:({entry:ru?"Вход":"Entry",stop:ru?"Стоп":"Stop",target:ru?"Цель":"Target"})[item.level]};
      const existing=planSeries.get(item.level);
      if(existing)existing.applyOptions(opts);else planSeries.set(item.level,candles.createPriceLine(opts));
    }
    if(!planControls&&(lines.length||mark))planControls=mountNativePlanControls(host,{
      y:p=>candles.priceToCoordinate(p),x:t=>scale.timeToCoordinate(time(t)),price:y=>candles.coordinateToPrice(y),
      width:()=>scale.width(),height:()=>chart.paneSize().height,onPrice,onHelix,
      preview:(level,price)=>{const value=price??planValues.find(p=>p.level===level)?.price;if(value!=null)planSeries.get(level)?.applyOptions({price:value});}
    });
    planControls?.set(lines,mark,editable&&!view.readOnly,ru);
    host.dataset["enginePlanLevels"]=String(lines.length);
    host.dataset["engineHelixPaper"]=mark?mark.action:"none";
  }
  /** Replace the closed slice on the existing chart instance. All derived
   * geometry must be resubmitted by the owner before range restoration.
   * Never promote the old forming bar to a closed observation. */
  function replaceClosedModel(next:NativePlotModel,viewport:ComparisonView["viewport"]){
    if(disposed)return;
    restoring=true;
    setScenarioOverlay(null);
    setLiveMid(null);
    setPlanOverlay([],null,false,false,()=>{},()=>{});
    setDrawings([],null);
    setStudies([],null);
    setAutomaticEma(false);
    for(const resource of objectResources.values())resource.dispose();
    objectResources.clear();paint.clear();
    evidenceObjects=[];extendedLayers=[];selectedId=null;opposingId=null;confirmedThrough=0;
    model=next;
    formingTime=null;formingRevision="";
    host.dataset["engineFormingCandle"]="none";
    candles.setData(model.plot.rows.map(r=>({time:time(r.openTime),open:r.open,high:r.high,low:r.low,close:r.close})));
    volume.setData(model.plot.rows.map(r=>({time:time(r.openTime),value:r.volume,color:r.close>=r.open?"#427d71":"#8a555d"})));
    byTime.clear();for(const row of model.plot.rows)byTime.set(time(row.openTime),row);
    pointer=null;if(hoverFrame){cancelAnimationFrame(hoverFrame);hoverFrame=0;}
    publishHover(null);
    linkedRow=null;draftAnchor=null;
    host.dataset["engineLinkedCursor"]="none";rangeSelection=null;pinTime=null;refreshLinked();refreshDraft();refreshRangeEvidence();
    requestBandUpdate?.();requestMarksUpdate?.();
    restoreRange(comparisonLogicalRange(model.plot.rows,viewport),false);
  }
  return {
    replaceClosedModel,
    setEvidence:(next:Pick<NativePlotModel,"objects"|"extendedLayers">)=>{
      const keys=new Map(next.objects.map(object=>[object.id,JSON.stringify(object)]));
      const changed=objectResources.size!==keys.size||[...objectResources].some(([id,resource])=>keys.get(id)!==resource.key);
      if(changed){
        const range={...requestedRange};restoring=true;
        for(const [id,resource] of objectResources){if(keys.get(id)!==resource.key){resource.dispose();objectResources.delete(id);paint.delete(id);}}
        for(const object of next.objects)if(!objectResources.has(object.id))installObject(object);
        evidenceObjects=next.objects;extendedLayers=next.extendedLayers;applyObjects();restoreRange(range);
      }else{evidenceObjects=next.objects;extendedLayers=next.extendedLayers;}
      requestBandUpdate?.();requestMarksUpdate?.();
      host.dataset["engineEvidenceObjects"]=String(evidenceObjects.length);
      host.dataset["engineExtendedMarks"]=String(marks().length);
    },
    setDraftAnchor:(point:import("../../src/domain/chart-drawings").DrawingPoint|null)=>{
      draftAnchor=point&&Number.isFinite(point.price)&&point.price>0&&model.plot.rows.some(row=>row.closeTime===point.time)?point:null;
      if(draftAnchor&&!draftMarker){draftMarker=document.createElement("div");draftMarker.className="vcp-native-draft-anchor";draftMarker.setAttribute("aria-hidden","true");host.append(draftMarker);}
      refreshDraft();
    },
    setRangeEvidenceOverlay:(selection:{first:number;last:number}|null,stamp:number|null)=>{
      rangeSelection=selection;pinTime=stamp;
      const guide=(name:string,background:string,border:string)=>{
        const el=document.createElement("div");el.dataset[name]="true";el.setAttribute("aria-hidden","true");
        Object.assign(el.style,{position:"absolute",top:"0",pointerEvents:"none",boxSizing:"border-box",background,border,zIndex:"2"});
        host.append(el);return el;
      };
      if(selection&&!rangeGuide)rangeGuide=guide("vetoNativeRange","#681A2B22","1px dashed #9B6874");
      if(stamp!==null&&!pinGuide)pinGuide=guide("vetoNativePin","rgba(130,150,180,.8)","none");
      refreshRangeEvidence();
    },
    setLinkedCursor: (row:import("../../src/data/market/market-intelligence").Candle|null)=>{
      linkedRow=row&&byTime.get(time(row.openTime))?.closeTime===row.closeTime?row:null;
      if(!linkedLine&&linkedRow){linkedLine=document.createElement("div");linkedLine.className="vcp-native-linked-cursor";linkedLine.setAttribute("aria-hidden","true");host.append(linkedLine);}
      refreshLinked();
      host.dataset["engineLinkedCursor"]=linkedRow?String(linkedRow.closeTime):"none";
    },
    capture: ()=>{
      if(disposed||restoring||!host.dataset["engineObservedEnd"])return null;
      const end=Number(host.dataset["engineObservedEnd"]),count=Number(host.dataset["engineObservedCount"]);
      if(!Number.isSafeInteger(end)||!Number.isSafeInteger(count)||count<=0)return null;
      const bitmap=chart.takeScreenshot(true,false);
      if(bitmap.width<1||bitmap.height<1)return null;
      return {bitmap,end,count};
    },
    setPlanOverlay,
    setTheme,
    setFormingCandle,
    setScenarioOverlay,
    setLiveMid,
    setAutomaticEma,
    setStudies,
    setDrawings,
    navigate: (action: "in" | "out" | "latest" | "reset") => {
      const range = requestedRange;
      const current = nativeComparisonWindow(model.plot.rows, range.from, range.to, formingTime!==null);
      if (!current) return;
      const next = action === "reset" ? {count:120,endTime:null} :
        action === "latest" ? {...current,endTime:null} :
        zoomChartViewport(model.plot.rows,current,action === "in" ? .8 : 1.25);
      restoreRange(comparisonLogicalRange(model.plot.rows,next,formingTime!==null),true);
    },
    setViewport: (next: ComparisonView["viewport"]) => {
      const current=nativeComparisonWindow(model.plot.rows,requestedRange.from,requestedRange.to,formingTime!==null);
      if(view.controlledViewport&&current&&sameChartViewport(current,next))return;
      restoreRange(comparisonLogicalRange(model.plot.rows,next,formingTime!==null),false);
    },
    select: (id: string | null, opposing: string | null = null) => {
      if (selectedId === id && opposingId === opposing) return;
      selectedId = id;
      opposingId = opposing;
      applyObjects();
      requestBandUpdate?.();
      requestMarksUpdate?.();
    },
    dispose: () => {
      disposed=true;
      observer.disconnect();
      if (restoreFrame != null) cancelAnimationFrame(restoreFrame);
      scale.unsubscribeVisibleLogicalRangeChange(onLogicalRangeChange);
      chart.unsubscribeClick(pick);
      chart.unsubscribeCrosshairMove(onCrosshair);
      if(hoverFrame)cancelAnimationFrame(hoverFrame);
      host.removeEventListener("pointermove",onNativePointerMove);
      host.removeEventListener("pointerleave",onNativePointerLeave);
      host.removeEventListener("pointercancel",onNativePointerLeave);
      handles?.dispose();
      planControls?.dispose();
      linkedLine?.remove();
      draftMarker?.remove();
      rangeGuide?.remove();pinGuide?.remove();
      if(view.extendedLayers)candles.detachPrimitive(marksPrimitive);
      candles.detachPrimitive(nativeDrawingPrimitive);
      candles.detachPrimitive(bandPrimitive);
      chart.remove();
    },
  };
}
