import {candleGeometry} from "@/domain/veto-candle-forensics";
import {reconstructCandleForensics} from "@/domain/veto-historical-candle-forensics";
import {VetoHistoricalCandleForensics} from "./veto-historical-candle-forensics";
import type {ChartCandleVenue} from "@/domain/chart-native-intervals";
import {visibleRangeIndices,type RangeSelection} from "@/domain/veto-copilot-selected-range";
import {exactCandleEvidence} from "@/domain/veto-exact-candle-evidence";
import {resolveRangeEvidencePin,type RangeEvidenceRequest} from "@/domain/veto-range-evidence-navigation";
import {VetoExactCandleEvidence} from "./veto-exact-candle-evidence";
import { prepareWorkspaceBarLookup } from "@/domain/chart-workspace";
import {chartVisualPriority,chartVisualOpacity,evidenceGeometryInView,evidenceLifecycleLabel,latestVisibleStructureId,evidencePriceLabelInView,type EvidenceGeometry} from "@/domain/chart-visual-priority";
import {analysisRevealStage,canRevealAnalysis,ANALYSIS_REVEAL_DURATION_MS} from "@/domain/chart-analysis-reveal";
import {chartHighlightTiers,chartHighlightStyle,chartHighlightedOpacity,highlightNearObservedBoundary,highlightGeometricOverlap,type HighlightTier} from "@/domain/chart-smart-highlight";
import {useChartHighlightPreference} from "./veto-chart-highlight-preference";
import {premiumPriceTicks,premiumTimeTickIndices,premiumPriceTickLabels,premiumTimeTickLabels} from "@/domain/chart-premium-axis";
import {panPriceViewport,resolveLivePlotFrame,validPriceViewport,closedPlotExtents,priceChartPinchAxes,pinchPriceViewport,shouldPanPrice,visibleClosedCandles,availableChartHeight,priceGestureTarget,priceAxisDragViewport,stableChartViewport,expandedChartHeight,chartVerticalGeometry,chartPriceGestureOrigin,type ChartViewportSize,type PriceViewport} from "@/domain/chart-price-viewport";
import type { ChartPlanLevel, ChartPlanPrices } from "./veto-chart-position-plan";
import { useCallback, useEffect, useLayoutEffect, useId, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { ArrowRight, Pin, MoveHorizontal, ChevronDown, ChevronLeft, ChevronRight, Crosshair, Minus, Plus, RotateCcw, MousePointer2, TrendingUp, Undo2, List } from "lucide-react";
import type { useChartOpenCandle } from "./use-chart-open-candle";
import type { AutoChartResult } from "@/domain/auto-chart-analysis";
import { NATIVE_FIXED_CHART_INTERVALS,type NativeChartInterval } from "@/domain/chart-native-intervals";
import { calculateChartStudy, isPaneStudy, studyPath, CHART_STUDIES, chartStudyReferenceLevels, type ChartStudy } from "@/domain/chart-studies";
import { readV61CandleContext } from "@/domain/veto-charts-v61-candle-context";
import { readV62EffortResult } from "@/domain/veto-charts-v62-effort-result";
import { VetoChartsV62EffortResult } from "./veto-charts-v62-effort-result";
import { VetoChartsV61CandleContext } from "./veto-charts-v61-candle-context";
import { formatVetoPrice } from "@/domain/veto-price-format";
import { chartObjectLabel, type ChartIntelligenceObject } from "@/domain/chart-intelligence";
import { chartStructureBreakVisual } from "@/domain/chart-structure-visual";
import { chartScenarioDisplayConditions,isScenarioAtClosedSnapshot,type ChartScenario } from "@/domain/chart-scenarios";
import { compareObservedCandles } from "@/domain/chart-candle-comparison";
import { stepObservedCandleTime } from "@/domain/chart-candle-navigation";
import {
  DRAWING_TOOLS,
  drawingSegments,
  moveManualDrawingAnchor,
  currentDrawingDraft,
  translateManualDrawing,
  type DrawingKind,
  type DrawingTool,
  renderableManualDrawings,
  type DrawingPoint,
  type ManualChartDrawing,
} from "@/domain/chart-drawings";
import { layoutChartPriceLabels, layoutChartStructureBadges } from "@/domain/chart-label-layout";
import { chartScenarioRailMarkers, chartScenarioRailPrice, chartScenarioHitBox } from "@/domain/chart-scenario-rail";
import { layoutChartScenarioOverlayLabels } from "@/domain/chart-scenario-overlay-layout";
import { createChartGestureFrameScheduler,createChartLayoutFrameScheduler } from "@/domain/chart-gesture-frames";
import {candleCloseTimeIndex,nearestEligibleCandleZone} from "@/domain/veto-charts-v78-render-index";
import {createV79ClosedMarkCache,v79PlotProjection} from "@/domain/veto-charts-v79-svg-batch";
import type {V81RendererMode} from "@/domain/veto-charts-v81-renderer-comparison";
import {v83IsObservedCandlePointer,v83ObservedDrawingPoint,nearestDrawingAnchor,drawingPointerMoved,snapObservedOhlcPrice} from "@/domain/veto-charts-v83-touch-target";
import {v84PrecisionPinchTarget,canJoinChartGesture,chartTimePanTarget} from "@/domain/veto-charts-v84-gesture-drawings";
import {
  chartCandleInspection,
  chartWindow,
  chartFutureBars,
  sameChartViewport,
  panChartViewport,
  zoomChartViewport,
  zoomChartViewportAt,
  chartEvidenceVisibleAt,
  type ChartViewport,
} from "@/domain/chart-viewport";

// The chart renderer shares the Obsidian palette with the surrounding VETO
// workspace. These are presentation colors only: no derived data, thresholds,
// scenario state or provenance is changed by the chart theme.
const CHART_INK = Object.freeze({
  bull: "var(--v19-ink-bull, #61BDA9)",
  bear: "var(--v19-ink-bear, #D4828B)",
  resistance: "var(--v19-ink-resistance, #D4828B)",
  emaSlow: "var(--v19-ink-ema-slow, #8D9DAB)",
  emaFast: "var(--v19-ink-ema-fast, #B9C8D7)",
  neutralEvidence: "var(--v19-ink-neutral-evidence, #A7B6C5)",
  candidate: "var(--v19-ink-candidate, #91A4B5)",
  confirmed: "var(--v19-ink-confirmed, #C8D7E4)",
  candidateBorder: "var(--v19-ink-candidate-border, #657685)",
  confirmedBorder: "var(--v19-ink-confirmed-border, #798C9F)",
  candidateText: "var(--v19-ink-candidate-text, #B6C3D0)",
  confirmedText: "var(--v19-ink-confirmed-text, #E0E8EF)",
  futureText: "var(--v19-ink-future-text, #A9B7C5)",
  futureMuted: "var(--v19-ink-future-muted, #8292A1)",
  conditionalSelected: "var(--v19-ink-conditional-selected, #E6EFF5)",
  conditional: "var(--v19-ink-conditional, #AEBDCB)",
  conditionalSelectedBg: "var(--v19-ink-conditional-selected-bg, #2B3640)",
  conditionalBg: "var(--v19-ink-conditional-bg, #1B252E)",
  textBright: "var(--v19-ink-text-bright, #F0F4F8)",
  textSecondary: "var(--v19-ink-text-secondary, #C2CFDA)",
  manual: "var(--v19-ink-manual, #B8C6D8)",
  anchorBg: "var(--v19-ink-anchor-bg, #19232D)",
  anchorStroke: "var(--v19-ink-anchor-stroke, #DCE7F0)",
  anchorLabel: "var(--v19-ink-anchor-label, #DDE7EF)",
  anchorPrice: "var(--v19-ink-anchor-price, #E2EAF0)",
  scenarioBg: "var(--v19-ink-scenario-bg, #202B35)",
  scenarioBorder: "var(--v19-ink-scenario-border, #657788)",
  scenarioText: "var(--v19-ink-scenario-text, #E0E8EF)",
  crosshair: "var(--v19-ink-crosshair, #9AABBA)",
  lastCloseLine: "var(--v19-ink-last-close-line, #9CAEBE)",
  lastCloseBadge: "var(--v19-ink-last-close-badge, #C6D1DC)",
  labelBg: "var(--v19-ink-label-bg, #172029)",
  plotDetail: "var(--v19-ink-plot-detail, #111820)",
  plotBackground: "var(--v19-ink-plot-background, #0B1117)",
  structureBg: "var(--v19-ink-structure-bg, #1B252E)",
  deepBackground: "var(--v19-ink-deep-background, #090D12)",
  evidenceOutline: "var(--v19-ink-evidence-outline, #B6C6D5)",
  evidenceText: "var(--v19-ink-evidence-text, #DAE3EB)",
  darkText: "var(--v19-ink-dark-text, #101820)",
  hoverBg: "var(--v19-ink-hover-bg, #26323E)",
  volumeRule: "var(--v19-ink-volume-rule, #26313B)",
  hoverText: "var(--v19-ink-hover-text, #E9EEF4)",
});

// This shared cached formatter is accurate for BTC and micro-priced tokens.
const f = formatVetoPrice;
const time = (n: number, ru: boolean) =>
  new Date(n).toLocaleString(ru ? "ru-RU" : "en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
export function VetoChartsCanvas({
  historyNotice, aiIds,chartStyle="candles",
  result,
  openCandle,
  liveMidPrice,
  interval,
  objects,
  selectedId,
  onSelect,
  viewport: committedViewport,
  localPan=false,
  onInspectorChange,
  onViewport,
  onReturnToLatest,
  ema,
  studies,
  drawings,
  drawingTool,
  magnet = false,
  canAddDrawing = true,
  helixMarker = null,
  onHelixMarker,
  planPrices = null,
  onPlanPrice,
  onDrawingTool,
  onUndoDrawing,
  canUndoDrawing,
  onShowDrawings,
  onCreateDrawing,
  onMoveDrawingAnchor,
  onTranslateDrawing,
  canEditDrawings,
  selectedDrawingId,
  onSelectDrawing,
  onClearDrawing,
  ru,
  waiting,
  sourceFailed,
  replaying,
  scenario,
  scenarios,
  scenarioEvidenceObject,
  onScenarioSelect,
  onScenarioEvidence,
  onScenarioDismiss,
  onCandleReplay,
  onCandleAsk,
  rangeSelection,pickingRange,onPinnedBar,onRangeBoundary,onRangeClear,onRangeAsk,exactEvidenceScope,evidenceNavigationScope=null,evidenceNavigationRequest,onEvidenceNavigationConsumed,evidenceNavigationFailed=false,
  replayAvailable,
  focused,
  layout,
  theme,
  rendererMode="batch",
  performanceScope,
  recoveryLayout=false,
  workspaceCompact=false,
  workspacePane=false,
  workspaceExpanded=false,
  inspectionBlocked=false,
  showPriceGrid=true,showTimeGrid=true,
  onTimeCursor,
  linkedTimeCursor = null,
}: {
  result: AutoChartResult;
  openCandle: ReturnType<typeof useChartOpenCandle>["candle"];
  liveMidPrice: number | null;
  interval: NativeChartInterval;
  historyNotice?: ReactNode;
  aiIds?:readonly string[];chartStyle?:"candles"|"line"|"area"|"bars";
  objects: ChartIntelligenceObject<NativeChartInterval>[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  viewport: ChartViewport;
  localPan?: boolean;
  onInspectorChange?: ((layer:{close:()=>void}|null)=>void) | undefined;
  onViewport: (next: ChartViewport, intent?: "latest") => void;
  /** Explicit latest/reset command may release an inherited linked cutoff. */
  onReturnToLatest?:()=>void;
  ema: boolean;
  studies?: ChartStudy[];
  drawings: ManualChartDrawing[];
  drawingTool: DrawingTool;
  magnet?: boolean;
  canAddDrawing?: boolean;
  helixMarker?: { time: number; action: string } | null;
  onHelixMarker?: () => void;
  planPrices?: ChartPlanPrices | null;
  onPlanPrice?: (level: ChartPlanLevel, price: string) => void;
  /** Quick actions share the parent toolbar's canonical drawing state. */
  onDrawingTool: (tool: DrawingTool) => void;
  onUndoDrawing:()=>void;
  canUndoDrawing:boolean;
  onShowDrawings:()=>void;
  onCreateDrawing: (kind: DrawingKind, points: DrawingPoint[]) => void;
  onMoveDrawingAnchor: (drawingId: string, anchorIndex: number, point: DrawingPoint) => void;
  onTranslateDrawing?: (original:ManualChartDrawing,timeDelta:number,priceDelta:number)=>void;
  canEditDrawings: boolean;
  selectedDrawingId: string | null;
  onSelectDrawing: (id: string) => void;
  onClearDrawing?: () => void;
  ru: boolean;
  waiting: boolean;
  sourceFailed: boolean;
  replaying: boolean;
  scenario: ChartScenario | null;
  /** Currently observed conditional boundaries. Never predicted prices. */
  scenarios: ChartScenario[];
  /** Source object from the full verified registry, regardless of plot layer visibility. */
  scenarioEvidenceObject: ChartIntelligenceObject | null;
  onScenarioSelect: (id: string) => void;
  onScenarioEvidence: (evidenceId: string) => void;
  onScenarioDismiss: () => void;
  onCandleReplay: (closeTime: number) => void;
  onCandleAsk?: (closeTime: number) => void;
  rangeSelection?:RangeSelection|null;
  onPinnedBar?:(closeTime:number|null)=>void;
  pickingRange?:boolean;
  onRangeBoundary?:(closeTime:number)=>void;
  onRangeClear?:()=>void;
  onRangeAsk?:()=>void;
  exactEvidenceScope?:{source:"Binance/klines"|"Hyperliquid/candleSnapshot";cutoff:number;span:number|null;venue?:ChartCandleVenue}|undefined;
  evidenceNavigationScope?:string|null;
  evidenceNavigationRequest?:RangeEvidenceRequest|null;
  onEvidenceNavigationConsumed?:(nonce:number,applied:boolean)=>void;
  evidenceNavigationFailed?:boolean;
  replayAvailable: boolean;
  focused: boolean;
  layout?: "mini-app";
  theme: "dark" | "light";
  /** Legacy geometry is available only for explicit performance A/B testing. */
  rendererMode?:V81RendererMode;
  performanceScope?:string|undefined;
  /** Owner review layout only; never changes source candles or viewport. */
  recoveryLayout?:boolean;
  workspaceCompact?:boolean;
  workspacePane?:boolean;
  workspaceExpanded?:boolean;
  /** Global overlay or inactive pane owns the surface. Retain the pinned candle. */
  inspectionBlocked?:boolean;
  showPriceGrid?:boolean;showTimeGrid?:boolean;
  onTimeCursor?: (time: number | null) => void;
  linkedTimeCursor?: number | null;
}) {
  // A single plot paints the current drag on each scheduled frame. The
  // workspace reads the settled window on release, avoiding a full decision
  // and evidence recalculation for every intermediate pointer sample.
  // Linked panes keep publishing through the normal per-frame contract.
  const [panPreview,setPanPreview]=useState<ChartViewport|null>(null);
  const pendingPan=useRef<ChartViewport|null>(null);
  const viewport=localPan&&panPreview?panPreview:committedViewport;
  const discardPan=useCallback(()=>{
    pendingPan.current=null;
    setPanPreview(null);
  },[]);
  const host = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(1000);
  const [hover, setHover] = useState<{ index: number; price: number } | null>(null);
  const localCursorTime = hover ? result.rows[hover.index]?.closeTime ?? null : null;
  useEffect(() => {
    if (onTimeCursor) onTimeCursor(localCursorTime);
  }, [localCursorTime, onTimeCursor]);
  // Pinned to a verified provider candle timestamp, not a viewport index.
  const [pinnedCloseTime, setPinnedCloseTime] = useState<number | null>(null);
  const [candleDetailsOpen, setCandleDetailsOpen] = useState(false);
  useEffect(()=>{if(inspectionBlocked)setCandleDetailsOpen(false);},[inspectionBlocked]);
  // Local comparison anchor: only observed, closed candles in this market slice.
  const [comparisonAnchorTime, setComparisonAnchorTime] = useState<number | null>(null);
  const selectCandle = (closeTime: number) => {
    setPinnedCloseTime((current) => current === closeTime ? null : closeTime);
    setCandleDetailsOpen(false);
  };
  // Coalesce high-frequency pointer events into a single React render / frame.
  // Pending hover must be cancelled when a chart snapshot or viewport changes.
  const hoverFrame = useRef<number | null>(null);
  const pendingHover = useRef<{ index: number; price: number } | null>(null);
  const resetHover = useCallback(() => {
    if (hoverFrame.current != null) window.cancelAnimationFrame(hoverFrame.current);
    hoverFrame.current = null;
    pendingHover.current = null;
    setHover(null);
  }, []);
  const queueHover = useCallback((value: { index: number; price: number }) => {
    pendingHover.current = value;
    if (hoverFrame.current != null) return;
    hoverFrame.current = window.requestAnimationFrame(() => {
      hoverFrame.current = null;
      const next=pendingHover.current;
      setHover(previous=>previous?.index===next?.index&&previous?.price===next?.price?previous:next);
    });
  }, []);
  useEffect(
    () => () => {
      if (hoverFrame.current != null) window.cancelAnimationFrame(hoverFrame.current);
    },
    [],
  );
  const [draftRecord, setDraftRecord] = useState<{tool:DrawingTool;point:DrawingPoint} | null>(null);
  const [anchorPreview, setAnchorPreview] = useState<{
    drawingId: string;
    anchorIndex: number;
    point: DrawingPoint;
  } | null>(null);
  const [bodyPreview,setBodyPreview]=useState<ManualChartDrawing|null>(null);
  const activeAnchor = useRef<{
    pointerId: number;
    drawingId: string;
    anchorIndex: number;
    original: DrawingPoint;
    current: DrawingPoint;
    startX:number;startY:number;offsetX:number;offsetY:number;moved:boolean;
  } | null>(null);
  const planDrag = useRef<number | null>(null);
  const longPressTimer = useRef<number | null>(null);
  const [priceZoom, setPriceZoom] = useState(1);
  const [manualPriceRange,setManualPriceRange]=useState<PriceViewport|null>(null);
  const {mode:highlightMode}=useChartHighlightPreference();
  const analysisMenu=useRef<HTMLDetailsElement>(null);
  const [revealActive,setRevealActive]=useState(false);
  const [reducedMotion,setReducedMotion]=useState(true);
  useEffect(()=>{
    if(!recoveryLayout)return;
    const media=window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync=()=>{setReducedMotion(media.matches);if(media.matches)setRevealActive(false);};
    sync();media.addEventListener("change",sync);
    return ()=>media.removeEventListener("change",sync);
  },[recoveryLayout]);
  useEffect(()=>{
    if(!revealActive)return;
    const timer=window.setTimeout(()=>setRevealActive(false),ANALYSIS_REVEAL_DURATION_MS);
    return ()=>window.clearTimeout(timer);
  },[revealActive]);
  useEffect(()=>{
    if(!recoveryLayout)return;
    const outside=(event:globalThis.PointerEvent)=>{if(analysisMenu.current?.open&&!analysisMenu.current.contains(event.target as Node))analysisMenu.current.open=false;};
    document.addEventListener("pointerdown",outside,true);
    return()=>document.removeEventListener("pointerdown",outside,true);
  },[recoveryLayout]);
  const manualPriceRef=useRef<PriceViewport|null>(null);
  const updatePriceRange=useCallback((next:PriceViewport|null)=>{manualPriceRef.current=next;setManualPriceRange(old=>old?.low===next?.low&&old?.high===next?.high?old:next);},[]);
  useEffect(()=>{updatePriceRange(null);setPriceZoom(1);},[replaying,interval,updatePriceRange]);
  const clearLongPress = useCallback(() => {
    if (longPressTimer.current !== null) window.clearTimeout(longPressTimer.current);
    longPressTimer.current = null;
  }, []);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const suppressClick = useRef(false);
  const gesture = useRef<{
    x: number;
    y: number;
    view: ChartViewport;
    distance: number;
    pinchStartFraction: number;
    pinchStartPriceFraction:number;
    pinchX:number;
    pinchY:number;
    moved: boolean;
    multiTouch: boolean;
    pointerId: number;
    inspecting: boolean;
    drawingHeld?:boolean;
    timePanned?:boolean;
    pricePanned?:boolean;
    priceOrigin:boolean;
    axis: "price" | "time" | null;
    priceZoom: number;
    priceRange:PriceViewport;
    plotCssHeight:number;
    plotCssWidth:number;
    body?:{original:ManualChartDrawing;barPixels:number;pricePerPixel:number;timeDelta:number;priceDelta:number};
  } | null>(null);
  // Stable current callback, with a deterministic frame scheduler that also
  // has unit tests for fast swipes, cancellation and pointer-up flushing.
  const onViewportRef = useRef(onViewport);
  onViewportRef.current = localPan ? next=>{
    pendingPan.current=next;
    setPanPreview(next);
  } : onViewport;
  const gestureFrameRef = useRef<ReturnType<typeof createChartGestureFrameScheduler> | null>(null);
  if (!gestureFrameRef.current)
    gestureFrameRef.current = createChartGestureFrameScheduler({
      request: (callback) => window.requestAnimationFrame(callback),
      cancel: (id) => window.cancelAnimationFrame(id),
      commit: (next) => onViewportRef.current(next),
    });
  const gestureFrames = gestureFrameRef.current;
  // Android WebView may lose pointer capture without delivering pointerup or
  // pointercancel. Abandon the whole touch session in that case; the remaining
  // finger of an interrupted pinch must not silently become a one-finger pan.
  const abortPointerGesture=useCallback(()=>{
    discardPan();
    gestureFrames.cancel();
    clearLongPress();
    touches.current.clear();
    gesture.current=null;
    activeAnchor.current=null;
    planDrag.current=null;
    setAnchorPreview(null);
    setBodyPreview(null);
    suppressClick.current=true;
    resetHover();
  },[gestureFrames,resetHover,clearLongPress,discardPan]);
  const ownerViewport=useRef(committedViewport);
  useLayoutEffect(()=>{
    // Commands, evidence navigation or a layout switch supersede a drag.
    if(pendingPan.current&&(!localPan||!sameChartViewport(committedViewport,ownerViewport.current)))abortPointerGesture();
    ownerViewport.current=committedViewport;
  },[committedViewport,localPan,abortPointerGesture]);
  useEffect(()=>{
    const interrupt=()=>{
      if(touches.current.size||gesture.current||activeAnchor.current||planDrag.current!==null)abortPointerGesture();
      else resetHover();
    };
    const onWindowBlur=interrupt;
    const onVisibility=()=>{if(document.visibilityState!=="visible")interrupt();};
    window.addEventListener("blur",onWindowBlur);
    document.addEventListener("visibilitychange",onVisibility);
    return()=>{
      window.removeEventListener("blur",onWindowBlur);
      document.removeEventListener("visibilitychange",onVisibility);
      gestureFrames.cancel();
      clearLongPress();
    };
  },[abortPointerGesture,gestureFrames,clearLongPress,resetHover]);
  // Hidden or overlaid workspaces cannot keep an active pointer session.
  useLayoutEffect(()=>{
    if(!inspectionBlocked)return;
    if(touches.current.size||gesture.current||activeAnchor.current||planDrag.current!==null)abortPointerGesture();
    else resetHover();
  },[inspectionBlocked,abortPointerGesture,resetHover]);
  const clip = useId().replace(/:/g, "");
  const mobile = width < 700;
  // Focus is a real expanded chart, not merely a hidden navigation dock.
  // Normal portrait mode stays stable, so the scenario ribbon remains easy to
  // reach; focused mode spends more viewport height on observed candles.
  const [focusViewportHeight, setFocusViewportHeight] = useState(800);
  // Stable server/initial render; subscribe to actual layout width on mount.
  const [layoutViewportWidth, setLayoutViewportWidth] = useState(1000);
  const [recoveryPlotHeight,setRecoveryPlotHeight]=useState<number|null>(null);
  const [expandedPlotHeight,setExpandedPlotHeight]=useState<number|null>(null);
  const expandedLayout=recoveryLayout&&(focused||workspaceExpanded);
  // Share a stable, accepted measurement across all modes and observer lifetimes.
  const normalViewportRef=useRef<ChartViewportSize|null>(null);
  const readStableViewport=useCallback(()=>{
    const active=document.activeElement;
    const editing=active instanceof HTMLElement&&active.matches("input:not([type=checkbox]):not([type=radio]),textarea,[contenteditable=true]");
    const sample=stableChartViewport(normalViewportRef.current,window.innerWidth,window.innerHeight,window.visualViewport?.height??window.innerHeight,editing);
    if(sample)normalViewportRef.current=sample;
    return sample;
  },[]);
  useEffect(() => {
    const measure = () => {
      const sample=readStableViewport();
      if(!sample)return;
      setFocusViewportHeight(sample.height);
      setLayoutViewportWidth(sample.width);
    };
    const frames=createChartLayoutFrameScheduler({request:callback=>window.requestAnimationFrame(callback),cancel:id=>window.cancelAnimationFrame(id),measure});
    const resize=frames.schedule;
    measure();
    window.addEventListener("resize", resize);
    window.visualViewport?.addEventListener("resize",resize);
    document.addEventListener("focusout",resize);
    return () => {frames.dispose();window.removeEventListener("resize", resize);window.visualViewport?.removeEventListener("resize",resize);document.removeEventListener("focusout",resize);};
  }, [readStableViewport]);
  // LENS mobile chart must own the screen, not sit inside a small widget.
  // Height follows the real device viewport (bounded for landscape/desktop).
  // Portrait chart now respects the actual screen; the prior hard 490px
  // minimum pushed research controls behind the fixed mobile dock.
  // Focus remains a true expanded chart and never reduces observed bars.
  const terminalHeight = mobile
    ? focused
      ? Math.min(740, Math.max(520, Math.round(focusViewportHeight * 0.75)))
      : Math.min(540, Math.max(405, Math.round(focusViewportHeight * 0.51)))
    : Math.min(650, Math.max(480, width * 0.52));
  // Product panes are bounded by their grid cell. The previous window-based
  // estimate also counted controls below the plot, and could not see a sibling
  // divider, a replay banner or a second row of charts.
  const [cellHeight,setCellHeight]=useState<number|null>(null);
  const height = cellHeight ?? (expandedLayout?expandedChartHeight(focusViewportHeight,expandedPlotHeight):workspacePane
    ? Math.max(220,Math.min(720,Math.floor((focusViewportHeight-240)/(workspaceCompact&&layoutViewportWidth>=600?2:1))))
    : layout === "mini-app" && mobile
    ? Math.max(220, Math.min(terminalHeight, focusViewportHeight - (focused ? 350 : 450)))
    : recoveryLayout && !focused ? (recoveryPlotHeight ?? (mobile ? Math.max(180,Math.min(560,focusViewportHeight-235)) : Math.max(300,Math.min(760,focusViewportHeight-200)))) : terminalHeight);
  // Allocate screen space without changing candle data or saved viewport.
  useEffect(()=>{
    if(!recoveryLayout||!host.current)return;
    const container=host.current;
    const terminalCell=container.closest("[data-terminal]");
    if(!terminalCell&&!expandedLayout&&workspacePane)return;
    const root=container.closest(".v10-workspace");
    const bounded=container.closest<HTMLElement>("[data-veto-chart-viewport],.app>main");
    // A terminal cell owns its space. Embedded hosts still use the bounded
    // viewport contract. Both observers share the same height frame lifecycle.
    const occupiedSelector=".vcd-plot-context,.vc-chart-study-pane,.v10-canvas-foot,[data-veto-range-navigation-unavailable]";
    const measureCell = () => {
      if (!container.clientWidth || !container.clientHeight) return;
      const occupied = Array.from(container.children).reduce((total,node) => {
        if (!node.matches(occupiedSelector)) return total;
        const style = getComputedStyle(node);
        if (style.display === "none" || style.position === "absolute" || style.position === "fixed") return total;
        return total + node.getBoundingClientRect().height + (parseFloat(style.marginTop) || 0) + (parseFloat(style.marginBottom) || 0);
      },0);
      const style = getComputedStyle(container);
      const padding = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
      if (Number.isFinite(occupied)) {
        const nextHeight = Math.max(132, Math.floor(container.clientHeight - occupied - padding));
        setCellHeight(previous => previous === nextHeight ? previous : nextHeight);
      }
    };
    const frames=createChartLayoutFrameScheduler({request:callback=>window.requestAnimationFrame(callback),cancel:id=>window.cancelAnimationFrame(id),measure:terminalCell?measureCell:()=>{
        const node=host.current;
        if(!node||node.getBoundingClientRect().width<=0)return;
        const sample=readStableViewport();
        if(!sample)return;
        // Use document-relative top so ordinary scrolling cannot enlarge the plot.
        // The dock's measured height already contains its safe-area padding.
        const top=(svg.current?.getBoundingClientRect().top??node.getBoundingClientRect().top)+window.scrollY;
        const dock=root?.querySelector<HTMLElement>(".vcd-mobile-dock");
        const dockHeight=dock&&getComputedStyle(dock).display!=="none"?dock.getBoundingClientRect().height:0;
        const footer=Array.from(node.querySelectorAll<HTMLElement>(".v10-canvas-foot,.vc-chart-study-pane"))
          .reduce((total,part)=>total+part.getBoundingClientRect().height,0);
        const local=bounded?availableChartHeight(bounded.clientHeight,bounded.getBoundingClientRect().top+bounded.clientTop,svg.current?.getBoundingClientRect().top??node.getBoundingClientRect().top,bounded.scrollTop,dockHeight,footer,parseFloat(getComputedStyle(bounded).paddingBottom)||0):null;
        const available=local??Math.floor(sample.height-top-dockHeight-footer-8);
        // Keep the minimum usable plot on unusually short viewports; allow real
        // vertical scrolling rather than clipping chart or controls.
        if(expandedLayout)setExpandedPlotHeight(available);
        else setRecoveryPlotHeight(Math.max(180,workspaceCompact&&sample.width>=600?Math.floor(available/2)-20:available));
      }});
    const measure=frames.schedule;
    const observer=new ResizeObserver(measure);
    observer.observe(container);
    if (terminalCell) {
      for (const node of container.children) if (node.matches(occupiedSelector)) observer.observe(node);
      // Visual viewport changes can precede a cell ResizeObserver notification
      // during rotation, keyboard transitions and fold/unfold.
      window.addEventListener("resize",measure);
      window.visualViewport?.addEventListener("resize",measure);
      measureCell();
    } else {
      if(bounded)observer.observe(bounded);
      container.querySelectorAll(".vcd-plot-context,.v10-canvas-foot,.vc-chart-study-pane").forEach(node=>observer.observe(node));
      root?.querySelectorAll(".v18-header,.v18-market,.vcd-mobile-dock,.v17-chart-command-row,.vcd-drawing-rail,.v10-canvas-foot,.vcd-ohlcv").forEach(node=>observer.observe(node));
      window.addEventListener("resize",measure);
      window.visualViewport?.addEventListener("resize",measure);
      document.addEventListener("focusout",measure);
      measure();
    }
    return()=>{frames.dispose();observer.disconnect();window.removeEventListener("resize",measure);window.visualViewport?.removeEventListener("resize",measure);document.removeEventListener("focusout",measure);};
  },[recoveryLayout,expandedLayout,width,workspaceCompact,workspacePane,readStableViewport,studies]);
  useEffect(() => {
    if (!host.current) return;
    let frame:number|null=null;
    let pendingWidth=0;
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (!w||!Number.isFinite(w))return;
      pendingWidth=w;
      if(frame!==null)return;
      frame=window.requestAnimationFrame(()=>{
        frame=null;
        setWidth(previous=>previous===pendingWidth?previous:pendingWidth);
      });
    });
    observer.observe(host.current);
    return () => {observer.disconnect();if(frame!==null)window.cancelAnimationFrame(frame);};
  }, []);
  // Fold/unfold, rotation and real plot resize invalidate the pointer-down
  // CSS geometry. Retire pending interaction before paint, without changing
  // the accepted price range, saved time viewport or completed drawing history.
  const priorPlotSize=useRef({width,height});
  useLayoutEffect(()=>{
    const previous=priorPlotSize.current;
    priorPlotSize.current={width,height};
    if(previous.width===width&&previous.height===height)return;
    if(touches.current.size||gesture.current||activeAnchor.current||planDrag.current!==null)abortPointerGesture();
    else resetHover();
  },[width,height,abortPointerGesture,resetHover]);
  // A new closed candle should not destroy an unfinished user trendline.
  // Changing drawing tool or entering Replay still cancels the draft, and the
  // parent remounts this chart on market/timeframe changes (key={marketKey}).
  useLayoutEffect(() => {
    setDraftRecord(null);
    if(touches.current.size||gesture.current||activeAnchor.current)abortPointerGesture();
    resetHover();
  }, [drawingTool, replaying, canEditDrawings, canAddDrawing, abortPointerGesture, resetHover]);
  useLayoutEffect(() => {
    if(activeAnchor.current||gesture.current?.body)abortPointerGesture();
    setAnchorPreview(null);
    setBodyPreview(null);
  }, [selectedDrawingId, result.lastCloseTime, drawingTool, replaying, canEditDrawings, abortPointerGesture]);
  useEffect(() => {
    setDraftRecord((previous) =>
      previous && !result.rows.some((row) => row.closeTime === previous.point.time) ? null : previous,
    );
    resetHover();
  }, [result.lastCloseTime, result.rows, resetHover]);
  // An anchor from a previous historical prefix must never survive a Replay change.
  // The parent also remounts the canvas on market/interval changes.
  useEffect(() => { setComparisonAnchorTime(null); }, [replaying]);
  useEffect(() => {
    setComparisonAnchorTime((current) =>
      current != null && !result.rows.some((row) => row.closeTime === current) ? null : current,
    );
  }, [result.rows]);
  // After pan/zoom, the previous absolute hover index no longer belongs to
  // the cursor's screen position. Fall back to the last visible candle until
  // a new pointer move supplies a fresh crosshair index.
  useEffect(() => {
    resetHover();
  }, [viewport.count, viewport.endTime, viewport.futureBars, resetHover]);
  // Receipt times cannot change during a pan/zoom gesture; reuse this index
  // across the full immutable candle snapshot rather than rebuilding per frame.
  const candleIndex=useMemo(()=>candleCloseTimeIndex(result.rows),[result.rows]);
  // Closed geometry is independent of forming candles, quotes, zoom on the
  // price axis, and resize. A different time window or source slice invalidates it.
  const closedWindow=useMemo(()=>chartWindow(result.rows,{count:viewport.count,endTime:viewport.endTime}),[result.rows,viewport.count,viewport.endTime]);
  const closedExtents=useMemo(()=>closedPlotExtents(closedWindow.rows),[closedWindow]);
  const g = useMemo(() => {
    const window = closedWindow;
    if (!closedExtents) return null;
    const vertical=chartVerticalGeometry(height,recoveryLayout);
    if(!vertical)return null;
    const {top,bottom}=vertical;
    const left = recoveryLayout ? (mobile ? 8 : 16) : (mobile ? 10 : 24),
      right = width - (recoveryLayout ? (mobile ? 72 : 88) : (mobile ? 76 : 92));
    if(![left,right,top,bottom].every(Number.isFinite)||right<=left||bottom<=top)return null;
    const followsMarket = !replaying && viewport.endTime == null;
    const candidate = followsMarket && openCandle && openCandle.row.openTime === window.rows.at(-1)!.openTime + NATIVE_FIXED_CHART_INTERVALS[interval]
      ? openCandle : null;
    const frame=resolveLivePlotFrame(closedExtents,candidate,followsMarket?liveMidPrice:null,priceZoom,recoveryLayout?manualPriceRange:null);
    if(!frame)return null;
    const {range,forming,mid,liveWithheld}=frame;
    const maxVolume=recoveryLayout?frame.maxVolume:Math.max(1,frame.maxVolume);
    const {low,high}=range;
    const spread=high-low;
    const futureBars = window.end === result.rows.length - 1
      ? chartFutureBars(viewport, result.rows) : 0;
    const liveEnd = window.end + (forming ? 1 : 0);
    const span = window.rows.length + (forming ? 1 : 0) + futureBars;
    const {x,y}=v79PlotProjection({left,right,top,bottom,start:window.start,span,low,high});
    const price = (pixel: number) => high - ((pixel - top) / (bottom - top)) * spread;
    const index = (pixel: number) =>
      Math.min(
        window.end,
        Math.max(
          window.start,
          window.start + Math.floor(((pixel - left) / (right - left)) * span),
        ),
      );
    const atTime = (stamp: number) => candleIndex.get(stamp) ?? -1;
    return {
      ...window,
      ...vertical,
      left,
      right,
      low,
      high,
      futureBars,
      forming,
      followsMarket,
      liveWithheld,
      mid,
      liveEnd,
      span,
      x,
      y,
      price,
      index,
      atTime,
      bar: Math.max(1.2, Math.min(12, ((right - left) / span) * (recoveryLayout?0.72:0.62))),
      maxVolume:maxVolume>0?maxVolume:1,
    };
  }, [closedWindow,closedExtents,result.rows, viewport, width, height, mobile, candleIndex, openCandle, liveMidPrice, replaying, interval, priceZoom, recoveryLayout,manualPriceRange]);
  const visibleCandles=useMemo(()=>g?visibleClosedCandles(g.rows,{low:g.low,high:g.high}):0,[g]);
  const observedPlotBounds=g?{
    left:g.left,right:g.right,top:g.top,bottom:g.bottom,
    lastObservedX:g.x(g.end),barWidth:g.bar,
  }:null;
  // V79: candle bodies/wicks and volume bars are still rendered for every
  // observed closed candle, but use six direction-grouped SVG paths instead
  // of up to 3 * visibleBars individual DOM nodes. No data is downsampled.
  // Quote-only updates inside the existing scale need no new closed paths.
  // The cache is owned by this view and bounded to one immutable row window.
  const v79BatchCandlePaths=useMemo(createV79ClosedMarkCache,[]);
  const batchedMarks=useMemo(()=>g&&rendererMode==="batch"?v79BatchCandlePaths(g.rows,g,g.bar,g.volumeBottom,g.volumeHeight,g.maxVolume):null,[g,rendererMode,v79BatchCandlePaths]);
  // Legacy DOM is constructed only during explicit A/B diagnostics; it never
  // loads alongside the batch renderer in the normal product experience.
  const legacyCandleMarks=useMemo(()=>rendererMode==="legacy"&&g?
    g.rows.map((c,i)=>{
      const x=g.x(g.start+i);
      const ink=c.close>=c.open?CHART_INK.bull:CHART_INK.bear;
      return <g key={c.openTime}>
        <line x1={x} x2={x} y1={g.y(c.high)} y2={g.y(c.low)} stroke={ink} vectorEffect={recoveryLayout?"non-scaling-stroke":undefined}/>
        <rect x={x-g.bar/2} y={g.y(Math.max(c.open,c.close))}
          width={g.bar} height={Math.max(1,Math.abs(g.y(c.open)-g.y(c.close)))}
          rx=".45" fill={ink}/>
      </g>;
    }):[],[g,rendererMode,recoveryLayout]);
  const legacyVolumeMarks=useMemo(()=>rendererMode==="legacy"&&g?
    g.rows.map((c,i)=><rect key={c.openTime}
      x={g.x(g.start+i)-g.bar/2} width={g.bar}
      y={g.volumeBottom-(c.volume/g.maxVolume)*g.volumeHeight}
      height={(c.volume/g.maxVolume)*g.volumeHeight}
      fill={c.close>=c.open?CHART_INK.bull:CHART_INK.bear}
      opacity=".35"
    />):[],[g,rendererMode]);
  // EMA polylines contain up to hundreds of segments. Keep stable between
  // hover frames while preserving the exact closed-bar prefix at Replay.
  const emaMarks = useMemo(
    () =>
      g && ema
        ? [result.ema20, result.ema50].map((values, index) => (
            <path
              key={index}
              fill="none"
              stroke={index ? CHART_INK.emaSlow : CHART_INK.emaFast}
              strokeWidth="1.25"
              opacity=".7"
              d={values
                .slice(g.start, g.end + 1)
                .map((p, i) =>
                  p == null
                    ? ""
                    : `${i === 0 || values[g.start + i - 1] == null ? "M" : "L"}${g.x(g.start + i)},${g.y(p)}`,
                )
                .join(" ")}
            />
          ))
        : [],
    [g, ema, result.ema20, result.ema50],
  );
  const priceMarks=useMemo(()=>{
    if(!g||chartStyle==="candles"||!g.rows.length)return null;
    const stroke=CHART_INK.textBright;
    if(chartStyle==="bars"){
      const sides=["",""];
      g.rows.forEach((b,i)=>{
        const x=g.x(g.start+i),half=g.bar/2;
        sides[b.close>=b.open?0:1]+=`M${x} ${g.y(b.high)}V${g.y(b.low)}M${x-half} ${g.y(b.open)}H${x}M${x} ${g.y(b.close)}h${half}`;
      });
      return <g data-price-style="bars" fill="none" strokeWidth={1.4} pointerEvents="none">{sides.map((d,i)=><path key={i} d={d} stroke={i?CHART_INK.bear:CHART_INK.bull}/>)}</g>;
    }
    const segments:string[]=[];
    const span=NATIVE_FIXED_CHART_INTERVALS[interval];
    let start=0;
    g.rows.forEach((b,i)=>{
      if(i===0||b.openTime!==g.rows[i-1]!.openTime+span){segments.push("");start=i;}
      segments[segments.length-1]+=(start===i?"M":"L")+g.x(g.start+i)+" "+g.y(b.close);
      const next=g.rows[i+1];
      if(chartStyle==="area"&&(!next||next.openTime!==b.openTime+span))segments[segments.length-1]+=`V${g.bottom}H${g.x(g.start+start)}Z`;
    });
    return <g data-price-style={chartStyle} pointerEvents="none">
      {chartStyle==="area"&&<path d={segments.join("")} fill={stroke} fillOpacity={.11}/>}
      <path d={segments.map(d=>d.split("V")[0]).join("")} fill="none" stroke={stroke} strokeWidth={1.75}/>
    </g>;
  },[chartStyle,g,interval]);
  const studySeries = useMemo(() => (studies ?? []).filter(study => !study.hidden).map(study => ({
    study,
    values: calculateChartStudy(result.rows, NATIVE_FIXED_CHART_INTERVALS[interval], study, pinnedCloseTime),
  })), [studies, result.rows, interval, pinnedCloseTime]);
  const studyMarks = useMemo(() => g ? studySeries.filter(({ study }) => !isPaneStudy(study.id)).map(({ study, values }) => (
    <g key={study.id + ":" + study.period} data-chart-study={study.id}
      data-study-period={study.period} pointerEvents="none">
      {values.map((series, index) => (
        <path key={index} d={studyPath(series, g.start, g.end, g.x, g.y)} fill="none"
          stroke={study.color} strokeWidth={study.width ?? (index ? 1 : 1.5)}
          strokeDasharray={study.dashed ? "4 3" : undefined} opacity={index ? .7 : 1} />
      ))}
    </g>
  )) : [], [g, studySeries]);
  // Static grid labels and date formatting do not change with the crosshair.
  // Recalculate only for an actual viewport, language, or source change.
  // Use the existing screen-space label allocator for actual quote tags.
  // Grid ticks stay at their real prices and are omitted only when crowded.
  const recoveryAxisLabels=useMemo(()=>new Map(
    recoveryLayout&&g?layoutChartPriceLabels([
      ...(hover?[{id:"hover",idealY:g.y(hover.price),selected:true,priority:101}]:[]),
      ...(!hover||g.followsMarket?[{id:"closed",idealY:g.y(g.rows.at(-1)!.close),selected:true,priority:100}]:[]),
      ...(g.followsMarket&&g.mid!=null?[{id:"mid",idealY:g.y(g.mid),selected:true,priority:99}]:[]),
    ].filter(item=>item.idealY>=g.top&&item.idealY<=g.bottom),g.top,g.bottom,30).map(item=>[item.id,item.y] as const):[]
  ),[recoveryLayout,g,hover]);
  const gridPrices=useMemo(()=>g?(recoveryLayout?premiumPriceTicks(g.low,g.high,g.bottom-g.top):Array.from({length:6},(_,i)=>g.high-((g.high-g.low)*i)/5)):[],[g,recoveryLayout]);
  const gridPriceLabels=useMemo(()=>recoveryLayout?premiumPriceTickLabels(gridPrices,f):gridPrices.map(f),[gridPrices,recoveryLayout]);
  const priceGridMarks = useMemo(
    () => g
      ? gridPrices.map((price,tickIndex) => (
          <g key={price}>
            {showPriceGrid&&<line data-vcd-grid-line="price" x1={g.left} x2={g.right}
              y1={g.y(price)} y2={g.y(price)} stroke="var(--v19-grid, #FFFFFF)" opacity={theme === "light" ? ".18" : ".085"} />}
            {(!recoveryLayout || [...recoveryAxisLabels.values()].every(value=>Math.abs(value-g.y(price))>29))&&<text x={g.right + 9} y={g.y(price) + 4} className="v10-axis">
              {gridPriceLabels[tickIndex]}
            </text>}
          </g>
        ))
      : [],
    [g, theme,recoveryLayout,recoveryAxisLabels,showPriceGrid,gridPrices,gridPriceLabels],
  );
  const timeGridIndices=useMemo(()=>g&&recoveryLayout?premiumTimeTickIndices(g.start,g.end,g.right-g.left):[],[g?.start,g?.end,g?.left,g?.right,recoveryLayout]);
  const timeGridLabels=useMemo(()=>g&&recoveryLayout?premiumTimeTickLabels(timeGridIndices.map(index=>result.rows[index]!.openTime),g.rows[0]!.openTime,g.rows.at(-1)!.openTime,interval==="1d",ru):[],[g?.start,g?.end,result.rows,timeGridIndices,recoveryLayout,interval,ru]);
  const timeGridMarks = useMemo(
    () => g
      ? (recoveryLayout?timeGridIndices:Array.from({ length: mobile ? 3 : 6 }, (_, i) =>
          g.start + Math.floor((i * (g.rows.length - 1)) / (mobile ? 2 : 5))
        )).map((index,tickIndex) => (
          <g key={index}>
            {showTimeGrid&&<line data-vcd-grid-line="time" x1={g.x(index)} x2={g.x(index)}
              y1={g.top} y2={g.volumeBottom} stroke="var(--v19-grid, #FFFFFF)" opacity={theme === "light" ? ".14" : ".055"} />}
            <text x={g.x(index)} y={height - 10}
              textAnchor={recoveryLayout&&g.x(index)<48?"start":"middle"} className="v10-axis">
              {recoveryLayout?timeGridLabels[tickIndex]:new Date(result.rows[index]!.openTime).toLocaleDateString(ru ? "ru-RU" : "en-US", {
                month: "short", day: "numeric", timeZone: "UTC",
              })}
            </text>
          </g>
        ))
      : [],
    [g, mobile, height, result.rows, ru, theme,showTimeGrid,recoveryLayout,interval,timeGridIndices,timeGridLabels],
  );
  // Without a crosshair, inspection follows the last VISIBLE candle during pan.
  // RVOL must use candles available before the inspected candle, not future volume.
  const inspection = chartCandleInspection(
    result.rows,
    g?.end ?? -1,
    hover?.index ?? null,
    g?.start ?? 0,
  );
  const linkedBarLookup=useMemo(()=>prepareWorkspaceBarLookup(result.rows),[result.rows]);
  const linkedIndex = hover ? -1 : linkedBarLookup(linkedTimeCursor);
  const hovered = inspection.candle;
  const pinnedIndex = pinnedCloseTime == null ? -1
    : candleIndex.get(pinnedCloseTime)??-1;
  const pinnedVisible = Boolean(g && pinnedIndex >= g.start && pinnedIndex <= g.end);
  // Closing or navigating away from a candle must not reopen its full inspector later.
  useEffect(()=>{if(!pinnedVisible)setCandleDetailsOpen(false);},[pinnedVisible]);
  const consumedEvidenceNonce=useRef(0);
  const navigatedPin=useRef<{scope:string;time:number}|null>(null);
  useEffect(()=>{
    const old=navigatedPin.current;
    if(old&&old.scope!==evidenceNavigationScope){
      navigatedPin.current=null;
      if(pinnedCloseTime===old.time){setPinnedCloseTime(null);setCandleDetailsOpen(false);}
    }
  },[evidenceNavigationScope,pinnedCloseTime]);
  useEffect(()=>{
    const request=evidenceNavigationRequest;
    if(!request||request.nonce<=consumedEvidenceNonce.current)return;
    consumedEvidenceNonce.current=request.nonce;
    const time=g&&exactEvidenceScope&&!inspectionBlocked&&!waiting&&!sourceFailed&&result.status==="READY"&&drawingTool==="cursor"
      ?resolveRangeEvidencePin(request,evidenceNavigationScope,result.rows,g.start,g.end,exactEvidenceScope.cutoff,exactEvidenceScope.span):null;
    if(time!==null){
      navigatedPin.current={scope:request.scope,time};
      setPinnedCloseTime(time);setCandleDetailsOpen(true);
    }
    onEvidenceNavigationConsumed?.(request.nonce,time!==null);
  },[evidenceNavigationRequest,evidenceNavigationScope,exactEvidenceScope,inspectionBlocked,waiting,sourceFailed,result,g,drawingTool,onEvidenceNavigationConsumed]);
  const pinned = pinnedVisible
    ? chartCandleInspection(result.rows, g!.end, pinnedIndex, g!.start) : null;
  const candle = pinned?.candle ?? null;
  const displayedClose=candle?.closeTime??null;
  useEffect(()=>{onPinnedBar?.(displayedClose)},[onPinnedBar,displayedClose]);
  const exactReceipt=candle&&exactEvidenceScope&&result.status==="READY"&&!inspectionBlocked&&!waiting&&!sourceFailed?exactCandleEvidence(result.rows,candle.closeTime,exactEvidenceScope.cutoff,exactEvidenceScope.span):null;
  const forensicTime=candleDetailsOpen?exactReceipt?.closeTime??null:null;
  const forensicVenue=exactEvidenceScope?.venue??null;
  const forensicCutoff=exactEvidenceScope?.cutoff??null;
  const forensic=useMemo(()=>forensicTime===null||forensicVenue===null||forensicCutoff===null?null:reconstructCandleForensics(result.rows,forensicTime,forensicCutoff,forensicVenue,interval),[result.rows,forensicTime,forensicVenue,forensicCutoff,interval]);
  // Source-stamped history strictly preceding this selected closed bar.
  // Evidence is fixed for a selected, verified candle: moving the mouse
  // crosshair must not recompute historical context or effort analysis.
  const moveContext = useMemo(()=>
    candle && result.status==="READY"
      ? readV61CandleContext(result.rows,candle.closeTime,interval):null,
    [result.rows,result.status,candle?.closeTime,interval]);
  const effortContext = useMemo(()=>
    moveContext && candle && result.status==="READY"
      ? readV62EffortResult(result.rows,candle.closeTime,interval):null,
    [moveContext,result.rows,result.status,candle?.closeTime,interval]);
  const comparisonAnchorIndex = comparisonAnchorTime == null ? -1
    : candleIndex.get(comparisonAnchorTime)??-1;
  const comparisonAnchor = comparisonAnchorIndex >= 0
    ? result.rows[comparisonAnchorIndex] : null;
  // Comparison is deliberately after-the-fact; never present it as a forecast,
  // and reject an anchor later than the selected B candle.
  const candleComparison = useMemo(()=>compareObservedCandles(
    result.rows, comparisonAnchorTime, candle?.closeTime ?? null,
  ),[result.rows,comparisonAnchorTime,candle?.closeTime]);
  const geometry=candleGeometry(candle);
  const bodyFraction=geometry?.body??null;
  const closeLocation=geometry?.location??null;
  const changePct = candle && candle.open > 0
    ? (candle.close / candle.open - 1) * 100 : null;
  const confirmedHere = useMemo(()=>candle
    ? objects.filter((o) => o.kind === "structure_event" && o.confirmedAt === candle.closeTime)
    : [],[objects,candle?.closeTime]);
  // The closest level must have existed when this candle closed. Its CURRENT
  // state is deliberately not implied by a historical selection.
  const priorLevel = useMemo(()=>candle
    ? nearestEligibleCandleZone(objects,candle.closeTime,candle.close)
    : undefined,[objects,candle?.closeTime,candle?.close]);
  const levelDistancePct = candle && priorLevel
    ? (candle.close / priorLevel.price - 1) * 100 : null;
  const upperWickFraction=geometry?.upper??null;
  const lowerWickFraction=geometry?.lower??null;
  const candleShape = !geometry ? (ru?"Недоступно":"Unavailable") : bodyFraction == null
    ? (ru ? "Диапазон равен нулю" : "Zero range")
    : bodyFraction >= 68
      ? (ru ? "Тело занимает большую часть диапазона" : "Body occupies most of the range")
      : upperWickFraction != null && upperWickFraction >= 46
        ? (ru ? "Преобладает верхняя тень" : "Upper wick dominates")
        : lowerWickFraction != null && lowerWickFraction >= 46
          ? (ru ? "Преобладает нижняя тень" : "Lower wick dominates")
          : (ru ? "Смешанная геометрия" : "Mixed geometry");
  // The current snapshot can contain objects that did not yet exist at the
  // candle visible after pan. Do not draw those objects back in time.
  const visibleEvidenceClose=g?.rows.at(-1)?.closeTime??null;
  const visibleStart=g?.start??-1,visibleEnd=g?.end??-1;
  const visibleObjects = useMemo(
    // A broken trendline carries its observed invalidation at endTime.
    // Do not paint that later state on a view ending before the break.
    () => chartEvidenceVisibleAt(objects, visibleEvidenceClose).filter(o=>o.kind!=="trendline"||o.state!=="BROKEN"||(visibleEvidenceClose!==null&&Number.isFinite(o.endTime)&&o.endTime<=visibleEvidenceClose)),
    [objects, visibleEvidenceClose],
  );
  // An observed BOS or SHIFT? belongs at its actual confirmation candle.
  // Do not show a "floating" marker for an event outside the current window.
  const structureVisuals = useMemo(
    () => new Map(
      visibleStart>=0&&visibleEnd>=visibleStart
        ? visibleObjects
            .filter((o) => o.kind === "structure_event")
            .map((o) => [o.id, chartStructureBreakVisual(o, result.rows, visibleStart, visibleEnd)] as const)
            .filter((pair) => pair[1] != null)
        : [],
    ),
    [visibleStart,visibleEnd,visibleObjects,result.rows],
  );
  const plottedObjects = useMemo(
    () => visibleObjects.filter(
      (o) => o.kind !== "structure_event" || structureVisuals.has(o.id),
    ),
    [visibleObjects, structureVisuals],
  );
  // In Forensic a dense cluster of historical events is possible. Show the
  // latest observed event badge (plus any explicitly selected older one);
  // the remaining dated event marks stay accessible without text collisions.

  // A single collision domain for right-aligned S/R and Fibonacci badges.
  // Their true observed price lines and the source prices never move.
  // A selected Fibonacci object retains its central ratio label, while ordinary
  // zone tags win over decorative ratio labels if vertical space runs out.
  // Visual salience only. All evidence geometry, prices and selection
  // stay intact. Duplicate zone prices share the strongest visible tag.
  const evidenceDensity=!g||g.bar<3||g.right-g.left<230?"dense":g.bar>=7&&g.right-g.left>=380?"detail":"normal";
  const dynamicHighlight=useMemo(()=>{
    const enabled=recoveryLayout&&(highlightMode==="smart"||highlightMode==="pro")&&g?.followsMarket&&result.status==="READY"&&!waiting&&!sourceFailed&&!replaying;
    if(!enabled||result.lastCloseTime==null)return {near:new Set<string>(),overlap:new Set<string>()};
    const eligible=plottedObjects.filter(o=>o.confirmedAt<=result.lastCloseTime!&&(o.state==="ACTIVE"||o.state==="CONFIRMED")&&(o.kind.endsWith("zone")||o.kind==="trendline"));
    const overlap=highlightGeometricOverlap(eligible,result.atr14,result.lastCloseTime);
    const near=new Set(eligible.filter(o=>highlightNearObservedBoundary(o,result.atr14,result.rows,NATIVE_FIXED_CHART_INTERVALS[interval],result.lastCloseTime!)).map(o=>o.id));
    return {near,overlap};
  },[recoveryLayout,highlightMode,g?.followsMarket,result.status,result.lastCloseTime,result.atr14,result.rows,waiting,sourceFailed,replaying,plottedObjects,interval]);
  const priorityLow=g?.low??Infinity,priorityHigh=g?.high??-Infinity;
  const recoveryEvidencePriority=useMemo(()=>{
    const view={start:visibleStart,end:visibleEnd,low:priorityLow,high:priorityHigh};
    const geometry=(object:ChartIntelligenceObject<NativeChartInterval>):EvidenceGeometry|null=>{
      const first=object.anchors[0],last=object.anchors.at(-1);
      const index=(time:number)=>candleIndex.get(time)??-1;
      if(object.kind.endsWith("zone"))return {kind:"zone",price:object.price,band:object.band??[]};
      if(object.kind==="trendline"&&first)return {kind:"segment",from:index(first.time),to:index(object.endTime),startPrice:first.price,endPrice:object.endPrice};
      if(object.kind==="swing"&&last)return {kind:"swing",at:index(last.time),price:last.price};
      if(object.kind==="structure_event"){
        const event=structureVisuals.get(object.id);
        return event?{kind:"structure",at:event.eventIndex,boundary:event.boundaryPrice,close:event.closePrice}:null;
      }
      if(object.kind==="fibonacci"&&first)return {kind:"fibonacci",from:index(first.time),levels:result.fibonacci.map(fib=>fib.price)};
      return null;
    };
    return chartVisualPriority(plottedObjects.map(object=>{
      const shape=geometry(object);
      return {id:object.id,kind:object.kind,state:object.state,price:object.price,score:object.priority.score,
        inView:!!shape&&evidenceGeometryInView(shape,view),near:dynamicHighlight.near.has(object.id),overlap:dynamicHighlight.overlap.has(object.id)};
    }),selectedId,evidenceDensity);
  },[plottedObjects,visibleStart,visibleEnd,priorityLow,priorityHigh,selectedId,evidenceDensity,dynamicHighlight,candleIndex,structureVisuals,result.fibonacci]);
  const latestStructureId=useMemo(()=>latestVisibleStructureId(plottedObjects,recoveryLayout?recoveryEvidencePriority.roles:undefined),[plottedObjects,recoveryLayout,recoveryEvidencePriority]);
  const priceLabelPositions = useMemo(() => new Map(
    g
      ? layoutChartPriceLabels(
          [
            // Protect the last visible CLOSED candle's price badge against S/R.
            ...(!recoveryLayout&&g.rows.at(-1) ? [{
              id: "__v58_last_closed_price__",
              idealY: g.y(g.rows.at(-1)!.close) - 6,
              selected: true, priority: Number.MAX_SAFE_INTEGER,
            }] : []),
            ...visibleObjects.flatMap((item) =>
            item.kind.endsWith("zone")
              ? (recoveryLayout&&(!evidencePriceLabelInView(item.price,g.low,g.high)||recoveryEvidencePriority.zones.get(item.price)!==item.id||(selectedId!==item.id&&(selectedId!==null||!recoveryEvidencePriority.primary.has(item.id))))?[]:[{
                  id: item.id,
                  idealY: g.y(item.price) - 6,
                  selected: selectedId === item.id,
                  priority: item.priority.score,
                }])
              : item.kind === "fibonacci"
                ? result.fibonacci.flatMap((fib, index) => {
                  const selectedMiddle = selectedId === item.id && index === Math.floor(result.fibonacci.length / 2);
                  if (recoveryLayout&&selectedId!==item.id&&(selectedId!==null||evidenceDensity!=="detail"||!recoveryEvidencePriority.primary.has(item.id))) return [];
                  if (recoveryLayout&&!evidencePriceLabelInView(fib.price,g.low,g.high)) return [];
                  if (mobile && !selectedMiddle) return [];
                  return [{
                    id: item.id + ":fib:" + fib.ratio,
                    idealY: g.y(fib.price) - 4,
                    selected: selectedMiddle,
                    priority: item.priority.score - 100,
                  }];
                })
                : [],
          ),
           ],
          g.top,
          g.bottom,
          recoveryLayout ? 24 : mobile ? 20 : 19,
        ).map((item) => [item.id, item] as const)
      : [],
  ), [g, visibleObjects, selectedId, result.fibonacci, mobile,recoveryLayout,recoveryEvidencePriority,evidenceDensity]);
  // Structure event badges share screen space with the already allocated
  // right-edge S/R and Fibonacci price tags. Do not move the event geometry,
  // alter actual prices or hide its selectable marker when labels are crowded.
  const structureBadgePositions = useMemo(() => new Map(
    g
      ? layoutChartStructureBadges(
          plottedObjects
            .filter((object) =>
              object.kind === "structure_event" &&
              (!recoveryLayout||recoveryEvidencePriority.roles.get(object.id)!=="hidden") &&
              (selectedId === object.id || object.id === latestStructureId))
            .flatMap((object) => {
              const event = structureVisuals.get(object.id);
              if (!event) return [];
              const badgeWidth = recoveryLayout?(event.candidate?(ru?74:72):48):(event.candidate?78:65);
              const markerX = g.x(event.eventIndex);
              const markerY = g.y(event.closePrice);
              return [{
                id: object.id,
                x: Math.max(g.left + 2, Math.min(
                  g.right - badgeWidth - 2,
                  markerX - (markerX > g.right - 110 ? 90 : 0),
                )),
                y: Math.max(g.top + 2, Math.min(g.bottom - 24, markerY - 32)),
                width: badgeWidth,
                height: recoveryLayout?18:22,
                selected: object.id === selectedId,
                priority: object.priority.score,
              }];
            }),
          [...priceLabelPositions].map(([id, label]) => {
            const isFib = id.includes(":fib:");
            const badgeWidth = isFib ? 55 : mobile ? 104 : 116;
            return {
              x: g.right - badgeWidth,
              y: label.y - (isFib ? 12 : 13),
              width: badgeWidth,
              height: isFib ? 17 : 18,
            };
          }),
          {
            x: g.left + 2,
            y: g.top + 2,
            width: g.right - g.left - 4,
            height: g.bottom - g.top - 4,
          },
        ).map((item) => [item.id, item] as const)
      : [],
  ), [g, plottedObjects, selectedId, latestStructureId, structureVisuals,
      priceLabelPositions, mobile,recoveryLayout,recoveryEvidencePriority,ru]);
  // Conditional scenarios are generated from the analysis snapshot as a whole.
  // Do not project their conditions onto a panned earlier viewport.
  const visibleScenario = g && g.end === result.rows.length - 1 && result.status==="READY"&&!waiting&&!sourceFailed&&scenario&&isScenarioAtClosedSnapshot(scenario,result.lastCloseTime) ? scenario : null;
  const scenarioConditions=visibleScenario?chartScenarioDisplayConditions(visibleScenario):null;
  const focusedScenarioEvidence = visibleScenario?.evidenceObjectId &&
    scenarioEvidenceObject?.id === visibleScenario.evidenceObjectId
    ? scenarioEvidenceObject : null;
  const scenarioTriggerGap = visibleScenario?.trigger != null && g?.rows.at(-1)?.close
    ? ((visibleScenario.trigger / g.rows.at(-1)!.close) - 1) * 100
    : null;
  // Scenario labels reserve a separate rail in empty future time. Their
  // real trigger prices and historical market geometry are not relocated.
  const scenarioRail = useMemo(
    () =>
      g && result.status==="READY" && !replaying && !waiting && !sourceFailed &&
      g.end === result.rows.length - 1
        ? chartScenarioRailMarkers(
            scenarios.filter(s=>isScenarioAtClosedSnapshot(s,result.lastCloseTime)), visibleScenario?.id ?? null, g.top, g.bottom,
            g.futureBars, g.y,
          )
        : [],
    [g, scenarios, visibleScenario?.id, replaying, waiting, sourceFailed, result.rows.length,result.status,result.lastCloseTime],
  );
  // V63: evidence tags and conditional badges share the same right-rail
  // obstacle list. Only the screen-space tag moves, never its trigger line.
  const scenarioBadgePositions = useMemo(() => {
    if (!g || !scenarioRail.length || !g.futureBars) return new Map<string, number>();
    const step = (g.right - g.left) / g.span;
    const railStart = g.x(g.liveEnd) + step / 2 + 2;
    return layoutChartScenarioOverlayLabels(
      scenarioRail,
      [
        ...[...priceLabelPositions].map(([id, label]) => {
          const isFib = id.includes(":fib:");
          const badgeWidth = isFib ? 55 : mobile ? 104 : 116;
          return {
            x: g.right - badgeWidth,
            y: label.y - (isFib ? 12 : 13),
            width: badgeWidth,
            height: isFib ? 17 : 18,
          };
        }),
        ...[...structureBadgePositions].map(([id, label]) => ({
          x: label.x, y: label.y,
          width: structureVisuals.get(id)?.candidate ? 78 : 65,
          height: 22,
        })),
      ],
      { railStart, railRight: g.right, top: g.top, bottom: g.bottom },
    );
  }, [g, scenarioRail, priceLabelPositions, structureBadgePositions,
      structureVisuals, mobile]);
  // The selected inline condition shares the same collision domain as
  // evidence and rail badges. If no safe rectangle fits, keep its real line
  // and the existing scenario inspector rather than covering another label.
  const inlineScenarioBadge=useMemo(()=>{
    if(!g||visibleScenario?.trigger==null)return null;
    const inline=g.futureBars===0||(recoveryLayout&&(g.right-g.left)*g.futureBars/g.span<40);
    if(!inline)return null;
    const width=Math.min(320,g.right-g.left-12);
    const y=Math.max(g.top,Math.min(g.bottom-25,g.y(visibleScenario.trigger)-25));
    const initial={id:visibleScenario.id,x:g.left+6,y,width,height:22,selected:true,priority:Number.MAX_SAFE_INTEGER};
    if(!recoveryLayout)return initial;
    if(width<120||!evidencePriceLabelInView(visibleScenario.trigger,g.low,g.high))return null;
    const step=(g.right-g.left)/g.span;
    const railStart=g.x(g.liveEnd)+step/2+2;
    const reserved=[
      ...[...priceLabelPositions].map(([id,label])=>{
        const fib=id.includes(":fib:");
        const width=fib?55:mobile?104:116;
        return {x:g.right-width,y:label.y-(fib?12:13),width,height:fib?17:18};
      }),
      ...[...structureBadgePositions].map(([id,label])=>({x:label.x,y:label.y,width:structureVisuals.get(id)?.candidate?(ru?74:72):48,height:18})),
      ...[...scenarioBadgePositions].flatMap(([,baseline])=>{
        const box=chartScenarioHitBox(railStart,g.right,baseline,g.top,g.bottom);
        return box?[box]:[];
      }),
    ];
    const placed=layoutChartStructureBadges([initial],reserved,{x:g.left+2,y:g.top+2,width:g.right-g.left-4,height:g.bottom-g.top-4})[0];
    return placed?{...initial,x:placed.x,y:placed.y}:null;
  },[g,visibleScenario,recoveryLayout,mobile,ru,priceLabelPositions,structureBadgePositions,structureVisuals,scenarioBadgePositions]);
  const loadedCloseTimes = useMemo(
    () => new Set(result.rows.map((bar) => bar.closeTime)),
    [result.rows],
  );
  const draft=currentDrawingDraft(draftRecord,drawingTool,canEditDrawings,canAddDrawing,replaying,loadedCloseTimes);
  const renderableDrawings = useMemo(
    () => renderableManualDrawings(drawings, replaying, loadedCloseTimes),
    [drawings, replaying, loadedCloseTimes],
  );
  const outsideHistory = replaying ? 0 : drawings.filter(drawing => !drawing.hidden).length - renderableDrawings.length;
  const highlightTiers=useMemo(()=>!recoveryLayout||highlightMode==="off"?new Map<string,HighlightTier>():chartHighlightTiers([
    ...plottedObjects.filter(o=>g&&recoveryEvidencePriority.roles.get(o.id)!=="hidden").map(o=>({id:o.id,kind:o.kind,state:o.state,score:o.priority.score,confirmedAt:o.confirmedAt,selected:o.id===selectedId,near:dynamicHighlight.near.has(o.id),confluence:dynamicHighlight.overlap.has(o.id)})),
    ...renderableDrawings.filter(d=>d.id===selectedDrawingId).map(d=>({id:"manual:"+d.id,kind:"manual",state:"ACTIVE",score:Number.MAX_SAFE_INTEGER,confirmedAt:0,selected:true})),
    ...(!replaying&&!waiting&&!sourceFailed&&g?scenarios.filter(s=>s.state==="CONDITIONAL"&&s.confirmation==="TWO_FUTURE_CONSECUTIVE_CLOSES"&&s.source==="RECONSTRUCTED_CANDLE_SLICE"&&s.evidenceObjectId&&s.trigger!=null&&Number.isFinite(s.trigger)&&s.trigger>=g.low&&s.trigger<=g.high&&(s.id===visibleScenario?.id||scenarioRail.some(marker=>marker.id===s.id))).map(s=>({id:"scenario:"+s.id,kind:"scenario",state:"ACTIVE",score:0,confirmedAt:s.createdAt,scenarioFocus:s.id===visibleScenario?.id})):[]),
  ],recoveryLayout?highlightMode:"off",g?g.right-g.left:0),[plottedObjects,g,selectedId,renderableDrawings,selectedDrawingId,recoveryLayout,highlightMode,replaying,waiting,sourceFailed,scenarios,visibleScenario,scenarioRail,dynamicHighlight,recoveryEvidencePriority]);
  const revealAvailable=recoveryLayout&&!!g&&canRevealAnalysis({
    ready:result.status==="READY",replaying,waiting,sourceFailed,
    visibleCount:plottedObjects.filter(o=>recoveryEvidencePriority.roles.get(o.id)!=="hidden").length+scenarioRail.length+Number(!!visibleScenario),
    reducedMotion,drawing:drawingTool!=="cursor",
  });
  useEffect(()=>{setRevealActive(false);},[interval,result.lastCloseTime,viewport.count,viewport.endTime,viewport.futureBars,manualPriceRange,revealAvailable]);
  const outsideAvailableRange =
    !waiting &&
    !sourceFailed &&
    result.rows.length > 0 &&
    viewport.endTime != null &&
    viewport.endTime < result.rows[0]!.closeTime;
  const position = useCallback(
    (event: { clientX: number; clientY: number }) => {
      const rect = svg.current?.getBoundingClientRect();
      if(!rect||rect.width<=0||rect.height<=0||
         !Number.isFinite(rect.width)||!Number.isFinite(rect.height)||
         !Number.isFinite(event.clientX)||!Number.isFinite(event.clientY))
        return null;
      const x=((event.clientX-rect.left)*width)/rect.width;
      const y=((event.clientY-rect.top)*height)/rect.height;
      return Number.isFinite(x)&&Number.isFinite(y)?{x,y}:null;
    },
    [width, height],
  );
  function nearestDrawingPrice(bar:{open:number;high:number;low:number;close:number},price:number){return snapObservedOhlcPrice(bar,price)??NaN;}
  function beginAnchorDrag(
    event: PointerEvent<SVGCircleElement>,
    drawing: ManualChartDrawing,
    anchorIndex: number,
  ) {
    if (
      !g ||
      !canEditDrawings ||
      replaying ||
      drawingTool !== "cursor" ||
      selectedDrawingId !== drawing.id || drawing.locked || drawing.hidden || activeAnchor.current || touches.current.size>0 ||
      event.button > 0
    )
      return;
    const pointer=position(event);
    const rect=svg.current?.getBoundingClientRect();
    if(!pointer||!rect)return;
    if(recoveryLayout){
      const nearest=nearestDrawingAnchor(pointer,drawing.points.map(point=>loadedCloseTimes.has(point.time)?{x:g.x(g.atTime(point.time)),y:g.y(point.price)}:{x:NaN,y:NaN}),rect.width/width,rect.height/height,26);
      if(nearest<0)return;
      anchorIndex=nearest;
    }
    const original = drawing.points[anchorIndex];
    if (!original || !loadedCloseTimes.has(original.time)) return;
    event.stopPropagation();
    event.preventDefault();
    suppressClick.current = true;
    resetHover();
    activeAnchor.current = {
      pointerId: event.pointerId,
      drawingId: drawing.id,
      anchorIndex,
      original: { ...original },
      current: { ...original },
      startX:event.clientX,startY:event.clientY,offsetX:g.x(g.atTime(original.time))-pointer.x,offsetY:g.y(original.price)-pointer.y,moved:false,
    };
    setAnchorPreview({ drawingId: drawing.id, anchorIndex, point: { ...original } });
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Some Android WebViews cancel gestures before pointer capture starts.
    }
  }
  function moveAnchorDrag(event: PointerEvent<SVGCircleElement>, drawing: ManualChartDrawing) {
    const active = activeAnchor.current;
    if (!g || !active || active.pointerId !== event.pointerId || active.drawingId !== drawing.id)
      return;
    event.stopPropagation();
    event.preventDefault();
    const point = position(event);
    if (!point||!observedPlotBounds)return;
    if(!active.moved&&!drawingPointerMoved({x:active.startX,y:active.startY},{x:event.clientX,y:event.clientY},4))return;
    active.moved=true;
    const bounded={x:point.x+active.offsetX,y:Math.max(g.top,Math.min(g.bottom,point.y+active.offsetY))};
    const bar=result.rows[g.index(bounded.x)];
    const candidate=v83ObservedDrawingPoint(bounded,observedPlotBounds,
      bar?.closeTime,magnet&&bar?nearestDrawingPrice(bar,g.price(bounded.y)):g.price(bounded.y));
    if (!candidate||!moveManualDrawingAnchor(drawing,active.anchorIndex,candidate,loadedCloseTimes))
      return;
    if (candidate.time === active.current.time && candidate.price === active.current.price) return;
    active.current = candidate;
    setAnchorPreview({
      drawingId: drawing.id,
      anchorIndex: active.anchorIndex,
      point: candidate,
    });
  }
  function finishAnchorDrag(event: PointerEvent<SVGCircleElement>, commit: boolean) {
    const active = activeAnchor.current;
    if (!active || active.pointerId !== event.pointerId) return;
    event.stopPropagation();
    event.preventDefault();
    // Pointerup may carry a more recent position than the last pointermove
    // (especially on 60/120 Hz Android devices). Use that final observed
    // candle only if it passes exactly the same bounds and drawing rules.
    const moved=active.moved||drawingPointerMoved({x:active.startX,y:active.startY},{x:event.clientX,y:event.clientY},4);
    if(commit&&moved&&g&&observedPlotBounds&&canEditDrawings&&!replaying){
      const point=position(event);
      if(point){
        const bounded={x:point.x+active.offsetX,y:Math.max(g.top,Math.min(g.bottom,point.y+active.offsetY))};
        const next=v83ObservedDrawingPoint(bounded,observedPlotBounds,
          result.rows[g.index(bounded.x)]?.closeTime,magnet&&result.rows[g.index(bounded.x)]?nearestDrawingPrice(result.rows[g.index(bounded.x)]!,g.price(bounded.y)):g.price(bounded.y));
        const original=drawings.find(item=>item.id===active.drawingId);
        if(next&&original&&
           moveManualDrawingAnchor(original,active.anchorIndex,next,loadedCloseTimes))
          active.current=next;
      }
    }
    activeAnchor.current = null;
    setAnchorPreview(null);
    suppressClick.current = true;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId))
        event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* Pointer may already have been cancelled by the browser. */
    }
    if (
      commit && moved && canEditDrawings && !replaying &&
      selectedDrawingId===active.drawingId&&drawings.some(item=>item.id===active.drawingId&&!item.locked&&!item.hidden&&item.points[active.anchorIndex]?.time===active.original.time&&item.points[active.anchorIndex]?.price===active.original.price)&&
      (active.current.time !== active.original.time ||
        active.current.price !== active.original.price)
    )
      onMoveDrawingAnchor(active.drawingId, active.anchorIndex, active.current);
  }
  function nudgeAnchor(
    event: React.KeyboardEvent<SVGCircleElement>,
    drawing: ManualChartDrawing,
    anchorIndex: number,
    current: DrawingPoint,
  ) {
    if (
      !canEditDrawings ||
      replaying ||
      drawingTool !== "cursor" ||
      !g ||
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    let time = current.time,
      price = current.price;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      const index = g.atTime(current.time);
      const nextIndex = index + (event.key === "ArrowLeft" ? -1 : 1);
      if (nextIndex < g.start || nextIndex > g.end) return;
      const candidate = result.rows[nextIndex];
      if (!candidate) return;
      time = candidate.closeTime;
    } else {
      // Descriptive manual annotation, not an exchange trade tick or order.
      const step = Math.max((result.atr14 ?? 0) / 10, price * 0.0005);
      price = event.key === "ArrowUp" ? price + step : price - step;
      price = Math.max(g.low, Math.min(g.high, price));
    }
    const next = { time, price };
    if (moveManualDrawingAnchor(drawing, anchorIndex, next, loadedCloseTimes))
      onMoveDrawingAnchor(drawing.id, anchorIndex, next);
  }
  function down(event: PointerEvent<SVGSVGElement>) {
    if (!g || event.button > 0 || planDrag.current !== null ||
        (event.target as Element).closest("[data-chart-plan-level],[data-helix-event-time]")) return;
    if (activeAnchor.current) {
      if(activeAnchor.current.pointerId!==event.pointerId){
        abortPointerGesture();
        event.stopPropagation();event.preventDefault();
      }
      return;
    }
    // Ignore a third simultaneous pointer. Replacing the captured two-finger
    // baseline mid-pinch freezes zoom on Android until all fingers leave.
    if (!canJoinChartGesture(touches.current.size,gesture.current?.multiTouch??false,touches.current.has(event.pointerId))) {
      suppressClick.current = true;
      return;
    } // No new contact may replace a finger from an unfinished pinch.
    // Selected manual anchors own their pointer stream and MUST NOT start
    // the chart's pinch/pan or begin a new drawing while being repositioned.
    if ((event.target as Element).closest("[data-manual-anchor]")) {
      suppressClick.current = true;
      return;
    }
    // Interactive scenario badges belong to the evidence UI, not to the
    // drag/pinch or user drawing surface.
    if ((event.target as Element).closest("[data-v13-scenario-hit]")) return;
    if (!touches.current.size) {
      suppressClick.current = false;
      gestureFrames.reset(viewport);
    }
    // Distinguish touch from hardware-keyboard focus: Android WebView can
    // apply :focus-visible to the whole SVG after an ordinary finger tap.
    // A keyboard focus ring remains visible when arrow/A commands are used.
    event.currentTarget.dataset["v52PointerInput"] =
      event.pointerType === "touch" ? "touch" : "pointer";
    // Capture gesture starts even on evidence lines. A stationary tap still
    // selects the object; a drag must pan the chart instead of being blocked.
    if (!(event.target as Element).closest("[data-object-id],[data-drawing-id]")) {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Android WebView may cancel capture when another touch arrives.
        // Keep the pointer session tracked so cancellation can clean it up.
      }
    }
    touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const points = [...touches.current.values()];
    const multiTouch = points.length > 1;
    // A frame-coalesced one-finger pan can still be pending when a second
    // contact begins. Commit that exact target and rebase the pinch on it,
    // rather than zooming from a stale rendered viewport.
    const gestureOrigin = multiTouch ? gestureFrames.latest(viewport) : viewport;
    if (multiTouch) {
      setBodyPreview(null);
      clearLongPress();
      resetHover();
      gestureFrames.flush();
      gestureFrames.reset(gestureOrigin);
    }
    // Once a pinch has started, the remaining finger must never become a
    // single-finger pan or a drawing tap until ALL pointers are released.
    if (multiTouch) {
      suppressClick.current = true;
      for (const pointerId of touches.current.keys()) {
        try {
          event.currentTarget.setPointerCapture(pointerId);
        } catch {
          // Some Android WebViews may have already cancelled the pointer.
        }
      }
    }
    const midpoint =
      points.length === 2
        ? position({
            clientX: (points[0]!.x + points[1]!.x) / 2,
            clientY: (points[0]!.y + points[1]!.y) / 2,
          })
        : null;
    const start = position(event);
    const axis = !multiTouch && drawingTool === "cursor" && start
      ? chartPriceGestureOrigin(start,g,true) ? "price"
        : start.y >= height - 29 && start.x >= g.left && start.x <= g.right ? "time" : null
      : null;
    const bodyId=(event.target as Element).closest("[data-drawing-id]")?.getAttribute("data-drawing-id");
    const bodyDrawing=recoveryLayout&&!multiTouch&&!axis&&drawingTool==="cursor"&&canEditDrawings&&!replaying&&onTranslateDrawing&&bodyId===selectedDrawingId?renderableDrawings.find(item=>item.id===bodyId&&!item.locked):undefined;
    const rect=event.currentTarget.getBoundingClientRect();
    gesture.current = {
      ...(bodyDrawing&&rect.width>0&&rect.height>0?{body:{original:bodyDrawing,barPixels:(g.right-g.left)/g.span*rect.width/width,pricePerPixel:(g.high-g.low)/(g.bottom-g.top)*height/rect.height,timeDelta:0,priceDelta:0}}:{}),
      x: event.clientX,
      y: event.clientY,
      view: gestureOrigin,
      moved: multiTouch,
      multiTouch,
      inspecting: false,
      axis,
      priceOrigin:chartPriceGestureOrigin(multiTouch?midpoint:start,g,false),
      priceZoom,
      priceRange:manualPriceRef.current??{low:g.low,high:g.high},
      plotCssHeight:(g.bottom-g.top)*rect.height/height,
      plotCssWidth:(g.right-g.left)*rect.width/width,
      pointerId: event.pointerId,
      pinchStartFraction:
        midpoint && g.right > g.left
          ? Math.max(0, Math.min(1, (midpoint.x - g.left) / (g.right - g.left)))
          : 0.5,
      pinchStartPriceFraction:midpoint&&g.bottom>g.top?Math.max(0,Math.min(1,(midpoint.y-g.top)/(g.bottom-g.top))):.5,
      pinchX:points.length===2?Math.abs(points[0]!.x-points[1]!.x):0,
      pinchY:points.length===2?Math.abs(points[0]!.y-points[1]!.y):0,
      distance:
        points.length === 2
          ? Math.hypot(points[0]!.x - points[1]!.x, points[0]!.y - points[1]!.y)
          : 0,
    };
    if(recoveryLayout&&draft&&drawingTool!=="cursor"&&canEditDrawings&&canAddDrawing&&!multiTouch&&event.pointerType==="touch"&&observedPlotBounds&&v83IsObservedCandlePointer(start,observedPlotBounds)){
      const session=gesture.current;
      longPressTimer.current=window.setTimeout(()=>{
        longPressTimer.current=null;
        if(gesture.current!==session||session.moved||touches.current.size!==1)return;
        session.drawingHeld=true;suppressClick.current=true;
        queueHover({index:g.index(start.x),price:g.price(start.y)});
      },300);
    }
    if (!gesture.current.body && !multiTouch && !axis && event.pointerType === "touch" && drawingTool === "cursor" &&
        observedPlotBounds && v83IsObservedCandlePointer(start, observedPlotBounds)) {
      const session = gesture.current;
      longPressTimer.current = window.setTimeout(() => {
        longPressTimer.current = null;
        if (gesture.current !== session || session.moved || touches.current.size !== 1) return;
        session.inspecting = true;
        suppressClick.current = true;
        queueHover({ index: g.index(start.x), price: g.price(start.y) });
      }, 425);
    }

  }
  function move(event: PointerEvent<SVGSVGElement>) {
    if (!g || activeAnchor.current || planDrag.current !== null) return;
    const p = position(event);
    // Touch gestures should not leave a ghost mouse crosshair on the chart.
    // Pen and mouse hover retain precise candle inspection.
    if (event.pointerType !== "touch" && p && chartPriceGestureOrigin(p,g,false)){
      if(drawingTool==="cursor"||observedPlotBounds&&v83IsObservedCandlePointer(p,observedPlotBounds))queueHover({ index: g.index(p.x), price: g.price(p.y) });
      else resetHover();
    }
    const drag = gesture.current;
    if (!drag || !touches.current.has(event.pointerId)) return;
    touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const points = [...touches.current.values()];
    const dx = event.clientX - drag.x,
      dy = event.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 6) {
      drag.moved = true;
      suppressClick.current = true;
      try {
        if (!event.currentTarget.hasPointerCapture(event.pointerId))
          event.currentTarget.setPointerCapture(event.pointerId);
      } catch { /* Android WebView may cancel a pointer during a pinch. */ }
    }
    if (drag.moved) clearLongPress();
    if(drag.drawingHeld&&!drag.multiTouch&&points.length===1){
      if(p&&observedPlotBounds&&v83IsObservedCandlePointer(p,observedPlotBounds))queueHover({index:g.index(p.x),price:g.price(p.y)});
      else resetHover();
      return;
    }
    if(drag.body&&!drag.multiTouch&&points.length===1){
      if(drag.moved&&event.pointerId===drag.pointerId)previewBodyTranslation(drag,event);
      return;
    }
    if (drag.inspecting && !drag.multiTouch && points.length === 1) {
      if (p) {
        const y = Math.max(g.top, Math.min(g.bottom, p.y));
        queueHover({ index: g.index(p.x), price: g.price(y) });
      }
      return;
    }
    if (drag.moved && !drag.multiTouch && drag.axis && points.length === 1) {
      if (drag.axis === "price") {
        const scale = Math.max(.2, Math.min(4, drag.priceZoom * Math.exp(dy / 160)));
        if(recoveryLayout){
          const next=priceAxisDragViewport(drag.priceRange,dy,manualPriceRef.current!==null);
          if(next)updatePriceRange(next);
        }else setPriceZoom(scale);
      } else {
        gestureFrames.schedule(zoomChartViewportAt(result.rows, drag.view, Math.exp(dx / 180), .5));
      }
      return;
    }
    if (drag.multiTouch && points.length === 2 && drag.distance >= 8) {
      drag.moved = true;
      suppressClick.current = true;
      const distance=Math.hypot(points[0]!.x-points[1]!.x,points[0]!.y-points[1]!.y);
      const midpoint=position({
        clientX:(points[0]!.x+points[1]!.x)/2,
        clientY:(points[0]!.y+points[1]!.y)/2,
      });
      if(midpoint&&g.right>g.left){
        const targetFraction=Math.max(0,Math.min(1,
          (midpoint.x-g.left)/(g.right-g.left)));
        const axes=recoveryLayout?priceChartPinchAxes(drag.pinchX,drag.pinchY):{x:true,y:false};
        if(axes.x){
          const next=v84PrecisionPinchTarget(
            result.rows,drag.view,gestureFrames.latest(viewport),
            recoveryLayout?drag.pinchX:drag.distance,recoveryLayout?Math.abs(points[0]!.x-points[1]!.x):distance,drag.pinchStartFraction,targetFraction,
          );
          if(next)gestureFrames.schedule(next);
        }
        if(axes.y&&drag.priceOrigin&&g.bottom>g.top){
          const fraction=Math.max(0,Math.min(1,(midpoint.y-g.top)/(g.bottom-g.top)));
          const next=pinchPriceViewport(drag.priceRange,drag.pinchY,Math.abs(points[0]!.y-points[1]!.y),drag.pinchStartPriceFraction,fraction);
          // Invalid/no-op samples never switch off AutoScale.
          const target=priceGestureTarget(drag.priceRange,next,manualPriceRef.current!==null);
          if(target)updatePriceRange(target);
        }
      }
    } else if (
      !drag.multiTouch &&
      points.length === 1 &&
      drag.moved &&
      event.pointerId === drag.pointerId &&
      (drawingTool === "cursor" || recoveryLayout) &&
      (Math.abs(dx) >= 3 || recoveryLayout && Math.abs(dy)>=3 || drag.timePanned || drag.pricePanned)
    ) {
      // Pan follows horizontal motion even when a natural thumb swipe is
      // diagonal. The old dx > dy gate felt like a frozen chart on phones.
      if(recoveryLayout&&drag.priceOrigin&&drawingTool==="cursor"&&(drag.pricePanned||shouldPanPrice(dx,dy,manualPriceRef.current!==null))){
        const next=panPriceViewport(drag.priceRange,dy,drag.plotCssHeight);
        const target=priceGestureTarget(drag.priceRange,next,manualPriceRef.current!==null);
        if(target){drag.pricePanned=true;updatePriceRange(target);}
      }
      const timeTarget=chartTimePanTarget(result.rows,drag.view,dx,drag.plotCssWidth,!!drag.timePanned);
      if(timeTarget){drag.timePanned=true;gestureFrames.schedule(timeTarget);}
    }
  }
  function previewBodyTranslation(drag:NonNullable<typeof gesture.current>,event:{clientX:number;clientY:number}){
    const body=drag.body;
    if(!body||!g||!observedPlotBounds||!v83IsObservedCandlePointer(position(event),observedPlotBounds)||!Number.isFinite(body.barPixels)||body.barPixels<=0)return false;
    const timeDelta=Math.round((event.clientX-drag.x)/body.barPixels)*NATIVE_FIXED_CHART_INTERVALS[interval];
    const priceDelta=-(event.clientY-drag.y)*body.pricePerPixel;
    const next=translateManualDrawing(body.original,timeDelta,priceDelta,loadedCloseTimes);
    if(!next)return false;
    body.timeDelta=timeDelta;body.priceDelta=priceDelta;setBodyPreview(next);return true;
  }
  function up(event: PointerEvent<SVGSVGElement>) {
    const scenarioTap = Boolean(
      (event.target as Element).closest("[data-v13-scenario-hit]"),
    );
    // Always retire a tracked pointer BEFORE honoring scenario hit targets.
    // Android may retarget the release to a badge; returning first would leave
    // a phantom finger and make the next pan look like a pinch.
    if (!touches.current.has(event.pointerId)) return;
    const drag = gesture.current;
    clearLongPress();
    touches.current.delete(event.pointerId);
    if (!touches.current.size) {
      gestureFrames.flush(); // commit the final position on touch end
      if(pendingPan.current){
        const next=pendingPan.current;
        discardPan();
        if(localPan&&!sameChartViewport(committedViewport,next))onViewport(next);
      }
      gesture.current = null;
      if (event.pointerType === "touch") resetHover();
    } else if (drag) drag.moved = true;
    if(drag?.body){
      if((drag.moved||drawingPointerMoved({x:drag.x,y:drag.y},{x:event.clientX,y:event.clientY}))&&!drag.multiTouch&&!touches.current.size&&canEditDrawings&&!replaying){
        const current=drawings.find(item=>item.id===drag.body!.original.id);
        const unchanged=!!current&&!current.locked&&!current.hidden&&selectedDrawingId===current.id&&current.points.length===drag.body.original.points.length&&current.points.every((point,i)=>point.time===drag.body!.original.points[i]?.time&&point.price===drag.body!.original.points[i]?.price);
        if(unchanged&&previewBodyTranslation(drag,event)&&(drag.body.timeDelta!==0||drag.body.priceDelta!==0))onTranslateDrawing?.(drag.body.original,drag.body.timeDelta,drag.body.priceDelta);
        suppressClick.current=true;
      }
      setBodyPreview(null);return;
    }
    if (scenarioTap || !g || !drag) return;
    if (drag.inspecting) {
      const inspected = position(event);
      if (inspected) setPinnedCloseTime(result.rows[g.index(inspected.x)]?.closeTime ?? null);
      return;
    }
    if(drag.drawingHeld&&!drag.multiTouch&&!touches.current.size){
      const p=position(event);
      if(draft&&drawingTool!=="cursor"&&canEditDrawings&&canAddDrawing&&!replaying&&observedPlotBounds&&v83IsObservedCandlePointer(p,observedPlotBounds)){
        const bar=result.rows[g.index(p.x)];
        const point=bar?v83ObservedDrawingPoint(p,observedPlotBounds,bar.closeTime,magnet?nearestDrawingPrice(bar,g.price(p.y)):g.price(p.y)):null;
        if(point&&draft.time!==point.time){onCreateDrawing(drawingTool,[draft,point]);setDraftRecord(null);}
      }
      suppressClick.current=true;return;
    }
    if(recoveryLayout&&drawingPointerMoved({x:drag.x,y:drag.y},{x:event.clientX,y:event.clientY}))return;
    if (drag.moved || drag.axis) return;
    const p = position(event);
    if(!v83IsObservedCandlePointer(p,observedPlotBounds!))return;
    if (drawingTool === "cursor") {
      // Android WebView retargets synthetic click when pointer capture was on
      // the SVG, so handle a stationary tap at pointer-up, not only onClick.
      // Evidence objects keep their higher-priority tap action.
      if ((event.target as Element).closest(
        "[data-object-id],[data-drawing-id],[data-manual-anchor],[data-v13-scenario-hit]"
      )) return;
      if (p.x > g.x(g.end) + g.bar / 2) return;
      const selectedCandle = result.rows[g.index(p.x)];
      if (selectedCandle) {
        if(recoveryLayout&&selectedDrawingId)onClearDrawing?.();
        if(pickingRange&&onRangeBoundary)onRangeBoundary(selectedCandle.closeTime);
        else selectCandle(selectedCandle.closeTime);
        suppressClick.current = true; // ignore follow-up synthetic click
      }
      return;
    }
    const bar = result.rows[g.index(p.x)];
    if (!bar || !canAddDrawing || !canEditDrawings || replaying) return;
    const pointerPrice = g.price(p.y);
    const snapPrice = magnet ? nearestDrawingPrice(bar,pointerPrice) : pointerPrice;
    const point = v83ObservedDrawingPoint(p, observedPlotBounds!, bar.closeTime, snapPrice);
    if (!point) return;
    if (DRAWING_TOOLS[drawingTool].anchors === 1) onCreateDrawing(drawingTool, [point]);
    else if (!draft) setDraftRecord({tool:drawingTool,point});
    else if (draft.time !== point.time) {
      onCreateDrawing(drawingTool, [draft, point]);
      setDraftRecord(null);
    }
  }
  useEffect(() => {
    const element = svg.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      // The full professional plot owns a vertical desktop wheel. Preserve
      // horizontal trackpad scrolling, touch scrolling and embedded charts.
      if (!event.ctrlKey && !event.altKey && (!recoveryLayout ||
        Math.abs(event.deltaX) >= Math.abs(event.deltaY) ||
        !window.matchMedia("(any-pointer: fine)").matches)) return;
      event.preventDefault();
      if (!g || g.right <= g.left || !Number.isFinite(event.deltaY) || event.deltaY===0) return;
      const mouse = position(event);
      const fraction = mouse
        ? Math.max(0, Math.min(1, (mouse.x - g.left) / (g.right - g.left)))
        : 0.5;
      onViewport(
        zoomChartViewportAt(result.rows, viewport, event.deltaY > 0 ? 1.12 : 0.88, fraction),
      );
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [result.rows, viewport, onViewport, g, position, recoveryLayout]);
  const choose = useCallback(
    (object: ChartIntelligenceObject<NativeChartInterval>) =>
      onSelect(selectedId === object.id ? null : object.id),
    [onSelect, selectedId],
  );
  // The evidence layer contains dense interactive SVG geometry. Pointer hover
  // should update only the crosshair and OHLCV, not rebuild every level,
  // trendline, Fibonacci path, BOS marker, and their React event handlers.
  // React still invalidates this cache whenever the plot, evidence, selection,
  // tool mode or language really changes.
  const evidenceMarks = useMemo(() => {
    if (!g) return [];
    return plottedObjects.map((object) => {
              const structure = structureVisuals.get(object.id);
              const structureBadge = structureBadgePositions.get(object.id);
              const ai=aiIds?.includes(object.id)===true;
              const active = selectedId === object.id||ai,
                dim = selectedId != null && !active;
              const color =
                object.side === "support"
                  ? CHART_INK.bull
                  : object.side === "resistance"
                    ? CHART_INK.resistance
                    : CHART_INK.neutralEvidence;
              const labelPosition = priceLabelPositions.get(object.id);
              const tier=highlightTiers.get(object.id)??"STANDARD";
              const highlight=chartHighlightStyle(tier,highlightMode);
              const visualRole=ai?"primary":recoveryEvidencePriority.roles.get(object.id)??"context";
              const lifecycle=evidenceLifecycleLabel(object.kind,object.state,ru);
              const a = object.anchors[0]!,
                b = object.anchors.at(-1)!;
              const x1 = g.x(g.atTime(a.time)),
                x2 = g.x(g.atTime(object.endTime));
              const props = {
                pointerEvents: drawingTool === "cursor" ? undefined : ("none" as const),
                role: "button",
                tabIndex: 0,
                "aria-label": chartObjectLabel(object, ru) + (lifecycle ? " · " + lifecycle : "") +
                   (object.kind.endsWith("zone") ? " · " + f(object.price) +
                     (ru ? " · нажать для объяснения" : " · tap to explain") : ""),
                "aria-pressed": active,
                "data-object-id": object.id,
                "data-veto-ai-id": ai&&object.price>=g.low&&object.price<=g.high?object.id:undefined,
                "data-kind": object.kind,
                "data-vcd-evidence-state": recoveryLayout ? object.state : undefined,
                "data-confirmed-at": object.confirmedAt,
                // Allow pointerdown capture to reach the parent SVG: any
                // plotted evidence line can be the starting point for pan.
                // Stationary taps still select the original object.
                onClick: () => {
                  if (!suppressClick.current) choose(object);
                },
                onKeyDown: (e: React.KeyboardEvent<SVGGElement>) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    choose(object);
                  }
                },
              };
              return (
                <g key={object.id} {...props} opacity={recoveryLayout?chartHighlightedOpacity(chartVisualOpacity(visualRole),tier,highlightMode,dim):dim?.22:1} display={recoveryLayout&&visualRole==="hidden"?"none":undefined} data-vcd-salience={recoveryLayout?visualRole:undefined} data-vcd-highlight-tier={recoveryLayout?tier:undefined} data-vcd-highlight-near={dynamicHighlight.near.has(object.id)? "true":undefined} data-vcd-highlight-overlap={dynamicHighlight.overlap.has(object.id)?"true":undefined} data-vcd-reveal-stage={recoveryLayout&&visualRole!=="hidden"?analysisRevealStage(object.kind,dynamicHighlight.overlap.has(object.id))??undefined:undefined} className="v10-auto-object">
                  {object.kind.endsWith("zone") ? (
                    <>
                      {object.band && (
                        <rect
                          x={g.left}
                          width={g.right - g.left}
                          y={g.y(object.band[1])}
                          height={Math.max(2, g.y(object.band[0]) - g.y(object.band[1]))}
                          fill={color}
                          opacity={ai?.22:recoveryLayout?(active ? .10 : recoveryEvidencePriority.primary.has(object.id) ? .035 : .012):.08}
                        />
                      )}
                      <line
                        x1={g.left}
                        x2={g.right}
                        y1={g.y(object.price)}
                        y2={g.y(object.price)}
                        stroke="transparent"
                        strokeWidth="18"
                      />
                      <line
                        x1={g.left}
                        x2={g.right}
                        y1={g.y(object.price)}
                        y2={g.y(object.price)}
                        stroke={color}
                        opacity={active ? 1 : recoveryLayout ? (tier==="STANDARD"?.48:tier==="IMPORTANT"?.68:.9) : .65}
                        strokeWidth={(active ? 2 : 1)+highlight.strokeBoost}
                        strokeDasharray={ai?"9 2":"5 4"}
                      />
                      {labelPosition && (
                        <g
                          aria-hidden="true"
                          data-price-label-id={object.id}
                          data-price-label-y={labelPosition.y}
                          data-real-price-y={g.y(object.price)}
                        >
                          {labelPosition.shifted && (
                            <path
                              d={`M ${g.right - 2} ${g.y(object.price)} L ${g.right - 9} ${labelPosition.y - 4}`}
                              stroke={color}
                              strokeWidth="1"
                              opacity=".75"
                              fill="none"
                            />
                          )}
                          <rect
                            x={g.right - (mobile ? 104 : 116)}
                            y={labelPosition.y - 13}
                            width={mobile ? 104 : 116}
                            height="18"
                            rx="3"
                            fill={CHART_INK.labelBg}
                            stroke={color}
                            strokeOpacity={active ? ".75" : ".4"}
                            strokeWidth=".75"
                          />
                          <text
                            x={g.right - 5}
                            y={labelPosition.y}
                            textAnchor="end"
                            fill={color}
                            fontSize="10"
                          >
                            {object.side === "support" ? "S" : "R"}{recoveryLayout?" ":" · "}{f(object.price)}
                            <title>{object.side==="support"?(ru?"Поддержка":"Support"):(ru?"Сопротивление":"Resistance")} · {f(object.price)}</title>
                          </text>
                        </g>
                      )}
                    </>
                  ) : object.kind === "trendline" ? (
                    <>
                      <line
                        x1={x1}
                        y1={g.y(a.price)}
                        x2={x2}
                        y2={g.y(object.endPrice)}
                        stroke="transparent"
                        strokeWidth="20"
                      />
                      <line
                        x1={x1}
                        y1={g.y(a.price)}
                        x2={x2}
                        y2={g.y(object.endPrice)}
                        stroke={color}
                        strokeWidth={(active ? 2.2 : 1.5)+highlight.strokeBoost}
                        strokeDasharray={object.state === "BROKEN" ? "5 5" : undefined}
                      />
                      {(!recoveryLayout||active||(selectedId===null&&evidenceDensity==="detail"&&recoveryEvidencePriority.primary.has(object.id)))&&<text
                        x={g.x(g.atTime(b.time)) + 5}
                        y={g.y(b.price) - 9}
                        fill={color}
                        fontSize="10"
                      >
                        {object.state==="BROKEN"?(ru?"НАРУШЕНА":"BROKEN"):"TL"}
                        {lifecycle&&<title>{lifecycle}</title>}
                      </text>}
                    </>
                  ) : object.kind === "structure_event" && structure ? (
                    <g
                      className="v10-structure-break"
                      data-structure-kind={structure.candidate ? "SHIFT_CANDIDATE" : "BOS"}
                      data-structure-event-time={structure.eventTime}
                      data-structure-boundary={structure.boundaryPrice}
                      data-structure-close={structure.closePrice}
                    >
                      <line
                        x1={g.x(structure.pivotIndex)}
                        y1={g.y(structure.boundaryPrice)}
                        x2={g.x(structure.eventIndex)}
                        y2={g.y(structure.boundaryPrice)}
                        stroke={structure.candidate ? CHART_INK.candidate : CHART_INK.confirmed}
                        strokeWidth={(active ? 1.8 : 1.2)+highlight.strokeBoost}
                        strokeDasharray={structure.candidate ? "3 5" : "6 4"}
                        opacity={active ? 1 : 0.78}
                      />
                      <circle
                        cx={g.x(structure.pivotIndex)}
                        cy={g.y(structure.boundaryPrice)}
                        r={active ? 4 : 2.5}
                        fill={CHART_INK.plotDetail}
                        stroke={structure.candidate ? CHART_INK.candidate : CHART_INK.confirmed}
                        strokeWidth="1.5"
                      />
                      <line
                        x1={g.x(structure.eventIndex)}
                        x2={g.x(structure.eventIndex)}
                        y1={g.y(structure.boundaryPrice)}
                        y2={g.y(structure.closePrice)}
                        stroke="transparent"
                        strokeWidth="21"
                      />
                      <line
                        x1={g.x(structure.eventIndex)}
                        x2={g.x(structure.eventIndex)}
                        y1={g.y(structure.boundaryPrice)}
                        y2={g.y(structure.closePrice)}
                        stroke={structure.candidate ? CHART_INK.candidate : CHART_INK.confirmed}
                        strokeWidth={(active ? 2.6 : 1.8)+highlight.strokeBoost}
                        strokeDasharray={structure.candidate ? "3 3" : undefined}
                      />
                      <circle
                        cx={g.x(structure.eventIndex)}
                        cy={g.y(structure.closePrice)}
                        r={active ? 6 : 4}
                        fill={CHART_INK.plotBackground}
                        stroke={structure.candidate ? CHART_INK.candidate : CHART_INK.confirmed}
                        strokeWidth="2"
                      />
                      {structureBadge && (
                        <>
                          {structureBadge.shifted && (
                            <path
                              data-structure-label-leader={object.id}
                              d={`M ${g.x(structure.eventIndex)} ${g.y(structure.closePrice)} L ${structureBadge.x + 7} ${structureBadge.y + 18}`}
                              fill="none"
                              stroke={structure.candidate ? CHART_INK.candidate : CHART_INK.confirmed}
                              strokeWidth="1"
                              strokeDasharray="2 4"
                              opacity=".65"
                              pointerEvents="none"
                            />
                          )}
                          <rect
                            data-structure-label={structure.label}
                            data-structure-label-id={object.id}
                            data-structure-badge-x={structureBadge.x}
                            data-structure-badge-y={structureBadge.y}
                            x={structureBadge.x}
                            y={structureBadge.y}
                            width={recoveryLayout?(structure.candidate?(ru?74:72):48):(structure.candidate?78:65)}
                            height={recoveryLayout?18:22}
                            rx="4"
                            fill={CHART_INK.structureBg}
                            stroke={structure.candidate ? CHART_INK.candidateBorder : CHART_INK.confirmedBorder}
                          />
                          <text
                            x={structureBadge.x + 5}
                            y={structureBadge.y + (recoveryLayout?12:15)}
                            fill={structure.candidate ? CHART_INK.candidateText : CHART_INK.confirmedText}
                            fontSize={recoveryLayout?"9":"10"}
                            fontWeight="650"
                          >
                            {recoveryLayout?(structure.candidate?(ru?"СМЕНА?":"SHIFT?"):(ru?"ПРОБОЙ":"BOS")):structure.label}
                            <title>{structure.label} · {structure.candidate?(ru?"Возможная смена структуры, не подтверждена. Нажмите для объяснения.":"Possible structure shift, not confirmed. Select for explanation."):(ru?"Подтверждённый пробой структуры. Нажмите для объяснения.":"Confirmed structure break. Select for explanation.")}</title>
                          </text>
                        </>
                      )}
                    </g>
                  ) : object.kind === "fibonacci" ? (
                    result.fibonacci.map((fib) => {
                      const ratioLabel = priceLabelPositions.get(object.id + ":fib:" + fib.ratio);
                      return (
                        <g key={fib.ratio}>
                          <line
                            x1={x1}
                            x2={g.right}
                            y1={g.y(fib.price)}
                            y2={g.y(fib.price)}
                            stroke="transparent"
                            strokeWidth="12"
                          />
                          <line
                            x1={x1}
                            x2={g.right}
                            y1={g.y(fib.price)}
                            y2={g.y(fib.price)}
                            stroke={color}
                            strokeDasharray="2 6"
                            opacity=".6"
                          />
                          {ratioLabel && (
                            <g
                              aria-hidden="true"
                              data-fib-price-label={fib.ratio}
                              data-price-label-id={ratioLabel.id}
                              data-price-label-y={ratioLabel.y}
                              data-real-price-y={g.y(fib.price)}
                            >
                              {ratioLabel.shifted && (
                                <path
                                  d={`M ${g.right - 2} ${g.y(fib.price)} L ${g.right - 7} ${ratioLabel.y - 4}`}
                                  stroke={color}
                                  strokeWidth="1"
                                  opacity=".6"
                                  fill="none"
                                />
                              )}
                              <rect
                                x={g.right - 55}
                                y={ratioLabel.y - 12}
                                width="55"
                                height="17"
                                rx="3"
                                fill={CHART_INK.labelBg}
                                stroke={color}
                                strokeOpacity={active ? ".6" : ".32"}
                                strokeWidth=".7"
                              />
                              <text
                                x={g.right - 5}
                                y={ratioLabel.y}
                                fill={color}
                                textAnchor="end"
                                fontSize="9"
                              >
                                F · {fib.ratio}
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    })
                  ) : (
                    <>
                      <circle
                        cx={g.x(g.atTime(b.time))}
                        cy={g.y(b.price)}
                        r={active ? 7 : 5}
                        fill={CHART_INK.deepBackground}
                        stroke={color}
                      />
                      {(!recoveryLayout||active||(selectedId===null&&evidenceDensity!=="dense"&&recoveryEvidencePriority.primary.has(object.id)))&&<text
                        x={
                          g.x(g.atTime(b.time)) > g.right - 85
                            ? g.x(g.atTime(b.time)) - 7
                            : g.x(g.atTime(b.time)) + 7
                        }
                        textAnchor={g.x(g.atTime(b.time)) > g.right - 85 ? "end" : "start"}
                        y={g.y(b.price) - 10}
                        fill={color}
                        fontSize="10"
                      >
                        {object.label}
                      </text>}
                    </>
                  )}
                  {active &&
                    object.anchors
                      .filter((_, index, anchors) =>
                        anchors.length <= 2 || index === 0 || index === anchors.length - 1)
                      .map((p, index) => (
                      <g
                        key={p.time + ":" + index}
                        pointerEvents="none"
                        className="v11-evidence-anchor"
                      >
                        <circle
                          cx={g.x(g.atTime(p.time))}
                          cy={g.y(p.price)}
                          r="4.5"
                          fill={CHART_INK.deepBackground}
                          stroke={CHART_INK.evidenceOutline}
                          strokeWidth="1.6"
                        />
                        <text
                          x={g.x(g.atTime(p.time)) + 8}
                          y={g.y(p.price) + 15}
                          fill={CHART_INK.evidenceText}
                          fontSize="9.5"
                        >
                          {String.fromCharCode(65 + index)}
                        </text>
                      </g>
                    ))}
                </g>
              );
            });
  }, [
    aiIds,g, plottedObjects, structureVisuals, structureBadgePositions,
    priceLabelPositions, selectedId, drawingTool, mobile, ru,recoveryLayout,recoveryEvidencePriority,evidenceDensity,
    result.fibonacci, choose,highlightTiers,highlightMode,dynamicHighlight,
  ]);
  const closeCandleInspector=useCallback(()=>{
    setCandleDetailsOpen(false);
    requestAnimationFrame(()=>host.current?.querySelector<HTMLButtonElement>(".v21-ribbon-expand")?.focus({preventScroll:true}));
  },[]);
  useLayoutEffect(()=>{
    if(!candleDetailsOpen||inspectionBlocked||!pinnedVisible||!onInspectorChange)return;
    onInspectorChange({close:closeCandleInspector});
    host.current?.querySelector<HTMLButtonElement>(".v20-candle-heading button")?.focus({preventScroll:true});
    return ()=>onInspectorChange(null);
  },[candleDetailsOpen,inspectionBlocked,pinnedVisible,onInspectorChange,closeCandleInspector]);
  const rangeIndices=g?visibleRangeIndices(result.rows,rangeSelection??null,g.start,g.end):null;
  const rangeControls=rangeSelection&&onRangeClear&&<div className="v21-candle-ribbon" data-veto-range-controls role="group" aria-label={ru?"Диапазон CoPilot":"CoPilot range"}><div className="v21-ribbon-identity"><span>{rangeSelection.last===null?(ru?"A задана · выберите B":"A set · select B"):(ru?"Диапазон A–B":"Range A–B")}</span><small>{time(rangeSelection.first,ru)}{rangeSelection.last!==null?" — "+time(rangeSelection.last,ru):""} UTC</small></div><div className="v21-ribbon-actions">{rangeSelection.last!==null&&onRangeAsk&&<button type="button" data-veto-range-ask onClick={onRangeAsk}>{ru?"Анализ VETO":"Ask VETO"}</button>}<button type="button" onClick={onRangeClear}>{ru?"Сбросить":"Clear"}</button></div></div>;
  const candleRibbon=pinnedVisible&&candle&&pinned?(<div className="v21-candle-ribbon" data-v21-candle-ribbon data-close-time={candle.closeTime}
            aria-label={ru ? "Краткий обзор выбранной свечи" : "Selected candle quick readout"}>
            <div className="v21-ribbon-identity">
              <Crosshair size={14} aria-hidden="true"/>
              <span>{time(candle.closeTime,ru)} UTC</span>
              <strong className={candle.close >= candle.open ? "v20-candle-bull" : "v20-candle-bear"}>
                {changePct == null ? "—" : (changePct >= 0 ? "+" : "")+changePct.toFixed(2)+"%"}
              </strong>
            </div>
            {(!recoveryLayout||!candleDetailsOpen)&&<div className="v21-ribbon-metrics">
              <span>VOL <b>{f(candle.volume)}</b></span>
              <span>RVOL <b>{pinned.relativeVolume20 == null ? "—" : pinned.relativeVolume20.toFixed(2)+"×"}</b></span>
            </div>}
            <div className="v21-ribbon-actions">
              <button type="button" className="v24-pin-a" data-v24-pin-a
                aria-pressed={comparisonAnchorTime != null}
                aria-label={ru ? "Сравнить две закрытые свечи" : "Compare two closed candles"}
                title={ru ? "Сравнить две закрытые свечи" : "Compare two closed candles"}
                onClick={() => setComparisonAnchorTime((current) =>
                  current == null ? candle.closeTime : null)}>
                <Pin className="vt-short-action" size={15} aria-hidden="true"/><span className="vt-wide-action">A{comparisonAnchorTime == null ? (ru ? " · Закрепить" : " · Pin") :
                  (ru ? " · Сбросить" : " · Clear")}</span>
              </button>
              <button type="button" disabled={pinnedIndex <= g!.start}
                aria-label={ru ? "Предыдущая свеча" : "Previous candle"}
                onClick={() => setPinnedCloseTime(result.rows[pinnedIndex-1]!.closeTime)}>
                <ChevronLeft size={16}/>
              </button>
              <button type="button" disabled={pinnedIndex >= g!.end}
                aria-label={ru ? "Следующая свеча" : "Next candle"}
                onClick={() => setPinnedCloseTime(result.rows[pinnedIndex+1]!.closeTime)}>
                <ChevronRight size={16}/>
              </button>
              {onRangeBoundary&&<button type="button" data-veto-range-boundary aria-label={(ru?"Диапазон ":"Range ")+(rangeSelection&&rangeSelection.last===null?"B":"A")} disabled={result.status!=="READY"||waiting||sourceFailed||inspectionBlocked} onClick={()=>onRangeBoundary(candle.closeTime)}><span className="vt-wide-action">{ru?"Диапазон":"Range"}</span><MoveHorizontal className="vt-short-action" size={15} aria-hidden="true"/> {rangeSelection&&rangeSelection.last===null?"B":"A"}</button>}
              {onCandleAsk&&<button type="button" data-veto-point-ask aria-label={ru?"Спросить VETO":"Ask VETO"} disabled={result.status!=="READY"||waiting||sourceFailed} onClick={()=>onCandleAsk(candle.closeTime)}><span className="vt-wide-action">{ru?"Спросить":"Ask"}</span> VETO</button>}
              <button type="button" className="v21-ribbon-expand"
                aria-expanded={candleDetailsOpen&&!inspectionBlocked} aria-controls={candleDetailsOpen&&!inspectionBlocked?"v21-candle-details-"+clip:undefined}
                disabled={inspectionBlocked}
                onClick={() => setCandleDetailsOpen((value) => !value)}>
                {candleDetailsOpen ? (ru ? "Свернуть" : "Collapse") : (ru ? "Разобрать" : "Inspect")}
                <ChevronDown size={15} aria-hidden="true"/>
              </button>
              <button type="button" className="v21-ribbon-dismiss"
                aria-label={ru ? "Снять выделение свечи" : "Unpin candle"}
                onClick={() => {setPinnedCloseTime(null);setCandleDetailsOpen(false);}}>×</button>
            </div>
          </div>):null;
  return (
    <div className="v10-canvas" ref={host} data-v21-focus={pinnedVisible ? "candle" : selectedId ? "evidence" : "market"}
      data-v22-scenario-focus={visibleScenario ? "active" : "none"} data-vcd-evidence-density={recoveryLayout?evidenceDensity:undefined}>
      {evidenceNavigationFailed&&<p role="status" data-veto-range-navigation-unavailable>{ru?"Свеча недоступна в текущем графике. Откройте CoPilot и повторите запрос.":"Candle unavailable in the current chart. Reopen CoPilot and retry."}</p>}
      {recoveryLayout?<div className="vcd-plot-context">
        <details className="vcd-ohlcv" hidden={pinnedVisible}>
        <summary><span>{ru?"Свеча":"Bar"} · {hovered?time(hovered.closeTime,ru)+" UTC":"—"}</span>
          {hovered&&<span className="vt-ohlc"><span>O <i>{f(hovered.open)}</i></span><span>H <i>{f(hovered.high)}</i></span><span>L <i>{f(hovered.low)}</i></span></span>}
          <b>C {hovered?f(hovered.close):"—"}</b><ChevronDown size={13}/></summary>
        <div className="vcd-ohlcv-detail">
          {hovered&&<><span>O {f(hovered.open)}</span><span>H {f(hovered.high)}</span><span>L {f(hovered.low)}</span><span>C {f(hovered.close)}</span><span>V {f(hovered.volume)}</span><span>RVOL20 {inspection.relativeVolume20==null?"—":inspection.relativeVolume20.toFixed(2)+"×"}</span></>}
          {g?.forming&&<div data-forming-ohlcv={g.forming.source}>{ru?"Текущая свеча":"Forming bar"} · {g.forming.source==="stream"?"WS":"REST"} · O {f(g.forming.row.open)} · H {f(g.forming.row.high)} · L {f(g.forming.row.low)} · C {f(g.forming.row.close)} · V {f(g.forming.row.volume)}</div>}
        </div>
      </details>
        {rangeControls}
        {candleRibbon}
        {g?.liveWithheld&&<small role="status">{ru?"Текущие данные недоступны; закрытые свечи сохранены.":"Live data withheld; closed candles retained."}</small>}
        {manualPriceRange&&g&&g.rows.length>0&&visibleCandles===0&&<div data-veto-price-outside role="status"><small>{ru?"Свечи вне ручной шкалы цен.":"Candles are outside the manual price scale."}</small> <button type="button" onClick={()=>{updatePriceRange(null);setPriceZoom(1);}}>{ru?"Восстановить автошкалу":"Restore AutoScale"}</button></div>}
        <details className="vcd-autoanalysis-menu" ref={analysisMenu} onKeyDown={event=>{if(event.key==="Escape"&&event.currentTarget.open){event.preventDefault();event.stopPropagation();event.currentTarget.open=false;event.currentTarget.querySelector("summary")?.focus();}}}>
          <summary aria-label={ru?"Действия AutoAnalysis":"AutoAnalysis actions"} title={ru?"Действия AutoAnalysis":"AutoAnalysis actions"}>AutoAnalysis <ChevronDown size={12}/></summary>
          <div className="vcd-autoanalysis-actions" role="group" aria-label={ru?"Действия AutoAnalysis":"AutoAnalysis actions"}>
            <button type="button" data-vcd-reveal-action disabled={!revealAvailable||revealActive} onClick={()=>{if(!revealAvailable)return;if(analysisMenu.current)analysisMenu.current.open=false;setRevealActive(true);}}>{ru?"Обзор анализа":"Analysis reveal"}</button>
            {!revealAvailable&&<small>{ru?"Доступно для готового видимого анализа без режима Replay и при разрешённой анимации.":"Available for ready visible analysis outside Replay when motion is allowed."}</small>}
          </div>
        </details>
      </div>:<><div className="v10-ohlcv" aria-live="off">
        <span>{hover && hovered ? time(hovered.closeTime, ru) + " UTC" :
          (ru ? "Последнее закрытие · OHLCV" : "Last closed bar · OHLCV")}</span>
        {hovered && (
          <>
            <span>
              O <b>{f(hovered.open)}</b>
            </span>
            <span>
              H <b>{f(hovered.high)}</b>
            </span>
            <span>
              L <b>{f(hovered.low)}</b>
            </span>
            <span>
              C <b>{f(hovered.close)}</b>
            </span>
            <span>
              V <b>{f(hovered.volume)}</b>
            </span>
            <span>
              RVOL20{" "}
              <b>
                {inspection.relativeVolume20 == null
                  ? "—"
                  : inspection.relativeVolume20.toFixed(2) + "×"}
              </b>
            </span>
          </>
        )}
      </div>
      {g?.forming && <div className="v10-ohlcv v10-forming-ohlcv"
        data-forming-ohlcv={g.forming.source}>
        <span>{g.forming.source === "stream"
          ? (ru ? "Текущая свеча · WS" : "Forming bar · WS")
          : (ru ? "Текущая свеча · REST" : "Forming bar · REST")}</span>
        <span>O <b>{f(g.forming.row.open)}</b></span>
        <span>H <b>{f(g.forming.row.high)}</b></span>
        <span>L <b>{f(g.forming.row.low)}</b></span>
        <span>C <b>{f(g.forming.row.close)}</b></span>
        <span>V <b>{f(g.forming.row.volume)}</b></span>
      </div>}
      </>}
      {!g ? (
        <div className="v10-feed-empty" role="status" style={workspacePane||expandedLayout?{minHeight:height,height,boxSizing:"border-box"}:undefined}>
          <Crosshair size={28} />
          <strong>
            {waiting
              ? ru
                ? "Загружаем закрытые свечи"
                : "Loading closed candles"
              : sourceFailed
                ? ru
                  ? "Источник недоступен"
                  : "Source unavailable"
                : outsideAvailableRange
                  ? ru
                    ? "Дата раньше доступных свечей"
                    : "Selected date precedes available candles"
                  : ru
                    ? "Недостаточно истории"
                    : "Insufficient history"}
          </strong>
          <p>
            {outsideAvailableRange
              ? ru
                ? "Выбранная дата вне загруженной истории. Используйте «Сбросить положение»."
                : "The selected date is outside the loaded history. Use Reset viewport."
              : ru
                ? "Проверьте подключение или обновите источник. Котировки не подставляются."
                : "Check the connection or refresh the source. Prices are never substituted."}
          </p>
        </div>
      ) : (
        <svg
          ref={svg}
          viewBox={`0 0 ${width} ${height}`}
          className="v10-chart"
          style={workspacePane||expandedLayout||cellHeight!==null?{height}:undefined}
          data-v166-touch-mode={drawingTool==="cursor"?"page-scroll":"drawing"}
          data-v15-chart-ink="obsidian"
          data-v19-chart-theme={theme}
          data-price-view={chartStyle}
          role="group"
          tabIndex={0}
          aria-label={
            chartStyle!=="candles"?((ru?"График · ":"Chart · ")+({line:ru?"Линия":"Line",area:ru?"Область":"Area",bars:"OHLC"}[chartStyle])):ru
              ? "Свечной график. Стрелки — сдвиг, Shift+стрелки — выбор свечи, A — закрепить для сравнения, плюс и минус — масштаб."
              : "Candlestick chart. Arrow keys pan; Shift+arrows select candles; A pins comparison anchor; plus and minus zoom."
          }
          data-vcd-plot={recoveryLayout?"true":undefined}
          data-vcd-perf-highlight={recoveryLayout?highlightMode:"off"}
          data-vcd-perf-snapshot={result.lastCloseTime??undefined}
          data-vcd-perf-scope={performanceScope}
          data-vcd-perf-history={result.rows.length?JSON.stringify([result.rows[0]!.closeTime,result.rows.length]):undefined}
          data-vcd-perf-interval={interval}
          data-vcd-perf-scale={manualPriceRange?JSON.stringify(manualPriceRange):"auto"}
          data-vcd-perf-renderer={rendererMode}
          data-vcd-analysis-reveal={revealActive&&revealAvailable?"active":undefined}
          data-vcd-price-scale={recoveryLayout?(manualPriceRange?"manual":"auto"):undefined}
           data-vcd-price-axis-start={recoveryLayout?g.right:undefined}
           data-vcd-price-axis-top={recoveryLayout?g.top:undefined}
           data-vcd-price-axis-bottom={recoveryLayout?g.bottom:undefined}
          data-vcd-price-low={recoveryLayout?g.low:undefined} data-vcd-price-high={recoveryLayout?g.high:undefined}
          data-veto-live-withheld={g.liveWithheld?"true":undefined}
          data-veto-visible-candles={visibleCandles}
          data-bars={g.rows.length}
          data-end={g.rows.at(-1)?.closeTime}
          data-object-count={plottedObjects.length}
          onClick={(event) => {
            if (!g || drawingTool !== "cursor" || suppressClick.current) return;
            if ((event.target as Element).closest(
              "[data-object-id],[data-drawing-id],[data-manual-anchor],[data-v13-scenario-hit]"
            )) return;
            const p = position(event);
            if (!p || p.x < g.left || p.x > g.x(g.end) + g.bar / 2 ||
                p.y < g.top || p.y > g.bottom) return;
            const next = result.rows[g.index(p.x)];
            if (!next) return;
            selectCandle(next.closeTime);
          }}
          onDoubleClick={event => {
            const point = position(event);
            if (chartPriceGestureOrigin(point,g,true)){
              updatePriceRange(null);setPriceZoom(1);
            }
          }}
          onPointerDownCapture={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={(event)=>{
            if(touches.current.has(event.pointerId))abortPointerGesture();
          }}
          onLostPointerCapture={(event)=>{
            // Touch starts on an evidence label have implicit capture on the
            // child. Its loss bubbles when the plot takes over a pan or pinch.
            // Only retire the gesture if the plot actually lost this pointer.
            if(event.target!==event.currentTarget&&event.currentTarget.hasPointerCapture(event.pointerId))return;
            if(touches.current.has(event.pointerId))abortPointerGesture();
          }}
          onPointerLeave={(event) => {
            if(touches.current.has(event.pointerId)&&!event.currentTarget.hasPointerCapture(event.pointerId))abortPointerGesture();
            else if (!gesture.current) resetHover();
          }}
          onKeyDown={(event) => {
            if (event.currentTarget === event.target)
              event.currentTarget.dataset["v52PointerInput"] = "keyboard";
            // Interactive SVG evidence labels have their own keyboard actions.
            // Never hijack a key that belongs to a focused child control.
            if (event.currentTarget !== event.target) return;
            if (event.ctrlKey || event.metaKey || event.altKey) return;
            if (drawingTool === "cursor" && event.key.toLowerCase() === "a") {
              event.preventDefault();
              const time = pinnedVisible && candle ? candle.closeTime : result.rows[g.end]?.closeTime;
              if (time != null)
                setComparisonAnchorTime((previous) => previous === time ? null : time);
              return;
            }
            if (drawingTool === "cursor" && event.shiftKey &&
                (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
              event.preventDefault();
              const nextTime = stepObservedCandleTime(
                result.rows, g.start, g.end,
                pinnedVisible ? pinnedCloseTime : null,
                event.key === "ArrowLeft" ? -1 : 1,
              );
              if (nextTime != null) {
                setPinnedCloseTime(nextTime);
                setCandleDetailsOpen(false);
              }
              return;
            }
            if(recoveryLayout&&drawingTool==="cursor"&&(event.key==="ArrowUp"||event.key==="ArrowDown")){
              event.preventDefault();
              const origin=manualPriceRef.current??{low:g.low,high:g.high};
              const next=priceGestureTarget(origin,panPriceViewport(origin,event.key==="ArrowUp"?-20:20,g.bottom-g.top),manualPriceRef.current!==null);
              if(next)updatePriceRange(next);
              return;
            }
            if (["ArrowLeft", "ArrowRight", "+", "=", "-", "Home", "Escape"].includes(event.key))
              event.preventDefault();
            if (event.key === "ArrowLeft" || event.key === "ArrowRight")
              onViewport(
                panChartViewport(result.rows, viewport, event.key === "ArrowLeft" ? -10 : 10),
              );
            if (event.key === "+" || event.key === "=")
              onViewport(zoomChartViewport(result.rows, viewport, 0.8));
            if (event.key === "-") onViewport(zoomChartViewport(result.rows, viewport, 1.25));
            if (event.key === "Home") {
              updatePriceRange(null);setPriceZoom(1);
              onViewport({ ...viewport, endTime: null }, "latest");
              onReturnToLatest?.();
            }
            if (event.key === "Escape") {
              onSelect(null);
              setDraftRecord(null);
              setPinnedCloseTime(null);
              setComparisonAnchorTime(null);
              setCandleDetailsOpen(false);
            }
          }}
        >
          <defs>
            <clipPath id={clip}>
              <rect x={g.left} y={g.top} width={g.right - g.left} height={g.bottom - g.top} />
            </clipPath>
            {recoveryLayout&&<clipPath id={`${clip}-volume`}>
              <rect x={g.left} y={g.volumeTop} width={g.right-g.left} height={g.volumeHeight}/>
            </clipPath>}
          </defs>
          {priceGridMarks}
          {timeGridMarks}
          {rangeIndices&&<g clipPath={`url(#${clip})`} pointerEvents="none" data-veto-selected-range="true"><rect x={Math.max(g.left,g.x(rangeIndices.start)-g.bar/2)} y={g.top} width={Math.max(0,Math.min(g.right,g.x(rangeIndices.end)+g.bar/2)-Math.max(g.left,g.x(rangeIndices.start)-g.bar/2))} height={g.bottom-g.top} fill="#681A2B" fillOpacity=".16" stroke="var(--v20-pin-guide, #B9C8D5)" strokeDasharray="4 3" strokeWidth="1"/></g>}
          {pinnedVisible && pinnedIndex >= 0 && (
            <g pointerEvents="none" data-v20-selected-candle={pinnedCloseTime}>
              <line x1={g.x(pinnedIndex)} x2={g.x(pinnedIndex)}
                y1={g.top} y2={g.bottom} stroke="var(--v20-pin-guide, #B9C8D5)"
                strokeWidth="1" strokeDasharray="3 5" opacity=".85"/>
              <circle cx={g.x(pinnedIndex)} cy={g.y(result.rows[pinnedIndex]!.close)}
                r={Math.max(5, g.bar/2+3)} fill="none"
                stroke="var(--v20-pin-guide, #B9C8D5)" strokeWidth="1.5"/>
            </g>
          )}
          {g.futureBars > 0 && (
            <g
              data-v13-future-space="true"
              data-future-bars={g.futureBars}
              data-observed-last-x={g.x(g.end)}
              aria-label={ru
                ? "Пустые будущие интервалы, не рыночные свечи"
                : "Empty future intervals, not market candles"}
              pointerEvents="none"
            >
              <rect
                x={g.x(g.liveEnd) + (g.right - g.left) / g.span / 2}
                y={g.top}
                width={Math.max(0, g.right - g.x(g.liveEnd) - (g.right - g.left) / g.span / 2)}
                height={g.bottom - g.top}
                fill="var(--v19-future, #B8C6D8)"
                fillOpacity=".065"
              />
              <line
                x1={g.x(g.liveEnd) + (g.right - g.left) / g.span / 2}
                x2={g.x(g.liveEnd) + (g.right - g.left) / g.span / 2}
                y1={g.top}
                y2={g.bottom}
                stroke="var(--v19-future, #B8C6D8)"
                strokeWidth="1"
                strokeDasharray="3 5"
                opacity=".58"
              />
              {g.futureBars >= 5 &&
                g.right - g.x(g.liveEnd) - (g.right - g.left) / g.span / 2 > 134 && (
                <text
                  x={g.right - 7}
                  y={g.top + 17}
                  textAnchor="end"
                  fontSize="9"
                  fill={CHART_INK.futureText}
                >
                  {ru ? "БУДУЩИЕ ИНТЕРВАЛЫ" : "FUTURE TIME"}
                </text>
              )}
              <text
                x={g.right - 6}
                y={g.bottom - 8}
                textAnchor="end"
                fontSize="9"
                fill={CHART_INK.futureMuted}
              >
                +{g.futureBars} {ru ? "свеч." : "bars"}
              </text>
            </g>
          )}
          {g.forming && (() => {
            const bar = g.forming.row;
            const x = g.x(g.liveEnd);
            const ink = bar.close >= bar.open ? CHART_INK.bull : CHART_INK.bear;
            const volume = bar.volume / g.maxVolume * g.volumeHeight;
            return <g data-open-candle={g.forming.source} data-open-time={bar.openTime}
              data-open={bar.open} data-high={bar.high} data-low={bar.low}
              data-close={bar.close} data-volume={bar.volume} pointerEvents="none">
              <g clipPath={`url(#${clip})`}>
              <line x1={x} x2={x} y1={g.y(bar.high)} y2={g.y(bar.low)} stroke={ink} vectorEffect={recoveryLayout?"non-scaling-stroke":undefined}/>
              <rect x={x-g.bar/2} y={g.y(Math.max(bar.open,bar.close))}
                width={g.bar} height={Math.max(1,Math.abs(g.y(bar.open)-g.y(bar.close)))}
                fill={ink} fillOpacity={recoveryLayout?".86":".55"} stroke={ink} strokeDasharray="2 1"/>
              </g>
              <rect x={x-g.bar/2} y={g.volumeBottom-volume} width={g.bar} height={volume}
                fill={ink} fillOpacity=".45" clipPath={recoveryLayout?`url(#${clip}-volume)`:undefined}/>
            </g>;
          })()}
          {g.followsMarket && (() => {
            const close = g.rows.at(-1)!.close;
            const midY = g.mid == null ? null : g.y(g.mid);
            const closeY = g.y(close);
            const closeLabelY = midY == null || Math.abs(closeY-midY) >= (recoveryLayout?24:14) ? closeY
              : midY > g.bottom-28 ? midY-(recoveryLayout?26:16) : midY+(recoveryLayout?26:16);
            const label = (y: number, labelY: number, price: number, title: string, kind: string) =>
              <g data-price-line={kind} data-price={price} pointerEvents="none">
                <line clipPath={`url(#${clip})`} x1={g.left} x2={g.right} y1={y} y2={y}
                  stroke={kind === "mid" ? CHART_INK.textBright : CHART_INK.futureMuted}
                  strokeDasharray={kind === "mid" ? "5 3" : "2 4"} opacity=".8"/>
                {recoveryLayout&&recoveryAxisLabels.has(kind)&&Math.abs(recoveryAxisLabels.get(kind)!-y)>2&&<path data-vcd-axis-connector={kind} d={`M ${g.right} ${y} L ${g.right+3} ${recoveryAxisLabels.get(kind)!}`} fill="none" stroke={CHART_INK.futureMuted} strokeWidth="1"/>}
                {(!recoveryLayout||recoveryAxisLabels.has(kind))&&<text x={g.right+4} y={(recoveryLayout?recoveryAxisLabels.get(kind)!:labelY)-1} fontSize="9" fill={CHART_INK.textBright}
                  stroke={CHART_INK.plotBackground} strokeWidth="3" paintOrder="stroke">
                  <title>{title + " " + f(price)}</title>
                  {recoveryLayout?(kind==="mid"?"MID":ru?"Закр.":"Close"):title}<tspan x={g.right+4} dy="10">{f(price)}</tspan>
                </text>}
              </g>;
            return <>
              {label(closeY, closeLabelY, close, ru ? "Закрытие" : "Last close", "closed")}
              {midY != null && g.mid != null && label(midY, midY, g.mid, "Live MID", "mid")}
            </>;
          })()}
          {scenarioRail.length > 0 && g.futureBars > 0 && (
            <g
              data-v13-scenario-rail="true"
              role="group"
              data-vcd-reveal-stage={recoveryLayout?"scenarios":undefined}
              pointerEvents="none"
              aria-label={ru
                ? "Условные границы в будущей временной области, не прогноз"
                : "Conditional boundaries in future time, not forecasts"}
            >
              {scenarioRail.map((label) => {
                const step = (g.right - g.left) / g.span;
                const startX = g.x(g.liveEnd) + step / 2 + 2;
                const railWidth = g.right - startX;
                const lineY = g.y(label.trigger);
                const color = label.selected ? CHART_INK.conditionalSelected : CHART_INK.conditional; // conditional, not buy/sell
                const selected = label.selected;
                const tier=highlightTiers.get("scenario:"+label.id)??"STANDARD";
                const highlight=chartHighlightStyle(tier,highlightMode);
                const badgeY = scenarioBadgePositions.get(label.id);
                const hitBox = badgeY == null ? null : chartScenarioHitBox(
                  startX, g.right, badgeY, g.top, g.bottom,
                );
                const priceLabel = chartScenarioRailPrice(label.trigger);
                // A verified zone at the identical price already supplies the
                // numeric label. Keep the scenario target and keyboard hitbox,
                // but do not print that number a second time.
                const priceAlreadyLabeled=recoveryLayout&&visibleObjects.some(object=>
                  object.kind.endsWith("zone")&&object.price===label.trigger&&priceLabelPositions.has(object.id));
                const textLabel = priceAlreadyLabeled
                  ? (label.direction==="ABOVE"?"↑ IF":"↓ IF")
                  : hitBox && hitBox.width > 55
                    ? (label.direction === "ABOVE" ? "↑ " : "↓ ") + priceLabel
                    : priceLabel;
                return (
                  <g
                    key={label.id}
                    data-v13-scenario-condition={label.direction}
                    data-v13-scenario-source={label.evidenceId ?? ""}
                    data-confirmation="TWO_FUTURE_CONSECUTIVE_CLOSES"
                    data-condition-price={label.trigger}
                    data-condition-selected={selected}
                    data-vcd-highlight-tier={recoveryLayout?tier:undefined}
                    data-v63-scenario-badge={hitBox ? "visible" : "withheld"}
                  >
                    <line
                      x1={startX} x2={g.right}
                      y1={lineY} y2={lineY}
                      stroke={color}
                      strokeWidth={(selected ? 2 : 1.25)+highlight.strokeBoost}
                      strokeDasharray={selected ? "5 3" : "3 5"}
                      opacity={selected ? ".98" : ".58"}
                    />
                    {hitBox && badgeY != null && Math.abs(badgeY - lineY) > 2 && (
                      <path
                        d={`M ${g.right - 7} ${lineY} L ${g.right - 7} ${badgeY - 3}`}
                        stroke={color} strokeWidth="1" fill="none"
                        opacity=".55"
                      />
                    )}
                    {hitBox && (
                      <g>
                        <rect
                          data-v13-scenario-hit={label.direction}
                          role="button"
                          tabIndex={0}
                          aria-pressed={selected}
                          aria-label={ru
                            ? `Показать условие ${label.direction === "ABOVE" ? "выше" : "ниже"} ${f(label.trigger)}; два будущих закрытия`
                            : `Show conditional ${label.direction === "ABOVE" ? "above" : "below"} ${f(label.trigger)}; two future closes`}
                          onClick={(event) => {
                            event.stopPropagation();
                            onScenarioSelect(label.id);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              event.stopPropagation();
                              onScenarioSelect(label.id);
                            }
                          }}
                          x={hitBox.x} y={hitBox.y}
                          width={hitBox.width} height={hitBox.height}
                          rx="5"
                          fill={selected ? CHART_INK.conditionalSelectedBg : CHART_INK.conditionalBg}
                          stroke={color}
                          strokeWidth={selected ? "1.5" : "1"}
                          strokeOpacity={selected ? ".95" : ".55"}
                          pointerEvents="all"
                        />
                        <text
                          pointerEvents="none"
                          x={hitBox.x + hitBox.width / 2}
                          y={hitBox.y + 19}
                          textAnchor="middle"
                          fontSize={hitBox.width < 48 ? "8.5" : "9.5"}
                          fontWeight={selected ? "650" : "500"}
                          fill={selected ? CHART_INK.textBright : CHART_INK.textSecondary}
                        >
                          {textLabel}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          )}
          <g clipPath={`url(#${clip})`}>
            {chartStyle!=="candles"?priceMarks:rendererMode==="batch"?<g data-candle-geometry="observed-closed-bars" data-v79-batched="true"
              data-v79-rendered-bars={batchedMarks?.renderedBars}
              pointerEvents="none">
              <path d={batchedMarks?.bullWicks??""} stroke={CHART_INK.bull} fill="none" vectorEffect={recoveryLayout?"non-scaling-stroke":undefined}/>
              <path d={batchedMarks?.bearWicks??""} stroke={CHART_INK.bear} fill="none" vectorEffect={recoveryLayout?"non-scaling-stroke":undefined}/>
              <path d={batchedMarks?.bullBodies??""} fill={CHART_INK.bull}/>
              <path d={batchedMarks?.bearBodies??""} fill={CHART_INK.bear}/>
            </g>:<g data-candle-geometry="observed-closed-bars" data-v81-legacy="true"
              pointerEvents="none">{legacyCandleMarks}</g>}
            {comparisonAnchorIndex >= g.start && comparisonAnchorIndex <= g.end && (
              <g pointerEvents="none" aria-hidden="true" data-v24-candle-marker="A"
                data-v24-marker-time={comparisonAnchorTime}>
                <line x1={g.x(comparisonAnchorIndex)} x2={g.x(comparisonAnchorIndex)}
                  y1={g.top + 20} y2={g.bottom} stroke={CHART_INK.evidenceOutline}
                  strokeWidth="1.1" strokeDasharray="2 5" opacity=".58" />
                <rect x={g.x(comparisonAnchorIndex) - 9} y={g.top + 2} width="18" height="17"
                  rx="4" fill={CHART_INK.deepBackground} stroke={CHART_INK.evidenceOutline} />
                <text x={g.x(comparisonAnchorIndex)} y={g.top + 14}
                  fontSize="10" fontWeight="750" textAnchor="middle" fill={CHART_INK.evidenceText}>A</text>
              </g>
            )}
            {comparisonAnchorTime != null && pinnedVisible &&
              pinnedIndex !== comparisonAnchorIndex && (
              <g pointerEvents="none" aria-hidden="true" data-v24-candle-marker="B"
                data-v24-marker-time={candle?.closeTime}>
                <line x1={g.x(pinnedIndex)} x2={g.x(pinnedIndex)}
                  y1={g.top + 20} y2={g.bottom} stroke={CHART_INK.confirmed}
                  strokeWidth="1.1" strokeDasharray="2 5" opacity=".58" />
                <rect x={g.x(pinnedIndex) - 9} y={g.top + 2} width="18" height="17"
                  rx="4" fill={CHART_INK.deepBackground} stroke={CHART_INK.confirmed} />
                <text x={g.x(pinnedIndex)} y={g.top + 14}
                  fontSize="10" fontWeight="750" textAnchor="middle" fill={CHART_INK.confirmed}>B</text>
              </g>
            )}
            {emaMarks}
            {studyMarks}
            {evidenceMarks}
            {renderableDrawings.map((d) => {
              const activePreview = anchorPreview?.drawingId === d.id ? anchorPreview : null;
              const points = bodyPreview?.id===d.id?bodyPreview.points:activePreview
                ? d.points.map((p, i) =>
                    i === activePreview.anchorIndex ? activePreview.point : p,
                  )
                : d.points;
              const a = points[0]!,
                b = points[1];
              const plot = { ...g, x: (stamp: number) => g.x(g.atTime(stamp)) };
              const segments = drawingSegments(d.kind, points, plot);
              const showHandles =
                selectedDrawingId === d.id &&
                canEditDrawings && !d.locked &&
                drawingTool === "cursor" &&
                !replaying;
              return (
                <g
                  key={d.id}
                  role="button"
                  tabIndex={0}
                  aria-label={ru ? "Ручной рисунок" : "Manual drawing"}
                  aria-pressed={selectedDrawingId === d.id}
                  data-drawing-id={d.id}
                  data-manual-line={d.kind}
                  data-vcd-highlight-tier={recoveryLayout?(highlightTiers.get("manual:"+d.id)??"STANDARD"):undefined}
                  data-manual-body-moving={bodyPreview?.id===d.id?"true":undefined}
                  data-anchor-time-a={a.time}
                  data-anchor-time-b={b?.time}
                  pointerEvents={drawingTool === "cursor" ? undefined : "none"}
                  // A manual line is NOT a pan blocker. Let the chart's SVG
                  // receive pointerdown/move; moved gestures suppress click
                  // selection. Anchor handles stop propagation themselves.
                  onClick={() => {
                    if (!suppressClick.current) onSelectDrawing(d.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      e.stopPropagation();
                      onSelectDrawing(d.id);
                    }
                  }}
                >
                  {activePreview && drawingSegments(d.kind, d.points, plot).map(({ label, ...coords }, index) => (
                    <line key={index} {...coords} pointerEvents="none" data-manual-original-line="true"
                      stroke={CHART_INK.manual} strokeWidth="1.2" strokeDasharray="3 6" opacity=".45" />
                  ))}
                  {recoveryLayout&&d.kind==="rectangle"&&b&&<rect data-manual-zone-fill="true" x={Math.min(plot.x(a.time),plot.x(b.time))} y={Math.min(g.y(a.price),g.y(b.price))} width={Math.abs(plot.x(b.time)-plot.x(a.time))} height={Math.abs(g.y(b.price)-g.y(a.price))} fill={CHART_INK.manual} fillOpacity={selectedDrawingId===d.id ? .055 : .025} pointerEvents="none"/>}
                  {segments.map(({ label, ...coords }, index) => (
                    <g key={index}>
                      <line {...coords} data-manual-hit-line="true" stroke="transparent"
                        strokeWidth={mobile ? 24 : 18} />
                      <line {...coords} data-manual-visible-line="true" stroke={CHART_INK.manual}
                        strokeWidth={recoveryLayout?(selectedDrawingId===d.id?1.5:1)+chartHighlightStyle(highlightTiers.get("manual:"+d.id)??"STANDARD",highlightMode).strokeBoost:selectedDrawingId === d.id ? 2.5 : 1.5} vectorEffect={recoveryLayout?"non-scaling-stroke":undefined} pointerEvents="none" />
                      {label && <text x={coords.x1 + 4} y={coords.y1 - 3}
                        fill={CHART_INK.manual} fontSize="10" pointerEvents="none">{label}</text>}
                    </g>
                  ))}
                  {d.kind === "price-range" && b && (
                    <text x={Math.max(g.left, Math.min(plot.x(a.time), plot.x(b.time))) + 5}
                      y={Math.min(g.y(a.price), g.y(b.price)) - 6} fill={CHART_INK.manual}
                      fontSize="10" pointerEvents="none">
                      {((b.price / a.price - 1) * 100).toFixed(2)}% · {Math.abs(b.time - a.time) / NATIVE_FIXED_CHART_INTERVALS[interval]} {ru ? "инт." : "intervals"}
                    </text>
                  )}
                  {showHandles &&
                    points.map(
                      (point, index) =>
                        loadedCloseTimes.has(point.time) && (
                          <g
                            key={index}
                            data-manual-anchor={index}
                            data-anchor-preview={
                              activePreview?.anchorIndex === index ? "true" : "false"
                            }
                          >
                            <circle
                              data-manual-anchor-control={index}
                              role="button"
                              tabIndex={0}
                              aria-label={
                                ru
                                  ? `Опора ${index === 0 ? "A" : "B"} · перетаскивание или стрелки`
                                  : `Anchor ${index === 0 ? "A" : "B"} · drag or arrow keys`
                              }
                              className="v10-manual-anchor-hit"
                              cx={g.x(g.atTime(point.time))}
                              cy={g.y(point.price)}
                              r={recoveryLayout?20:mobile ? 17 : 13}
                              fill={CHART_INK.manual}
                              fillOpacity=".001"
                              stroke="transparent"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                              }}
                              onPointerDown={(e) => beginAnchorDrag(e, d, index)}
                              onPointerMove={(e) => moveAnchorDrag(e, d)}
                              onPointerUp={(e) => finishAnchorDrag(e, true)}
                              onPointerCancel={(e) => finishAnchorDrag(e, false)}
                              onLostPointerCapture={(e) => finishAnchorDrag(e, false)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  e.stopPropagation();
                                } else nudgeAnchor(e, d, index, point);
                              }}
                            />
                            <circle
                              pointerEvents="none"
                              cx={g.x(g.atTime(point.time))}
                              cy={g.y(point.price)}
                              data-manual-anchor-visual="true"
                              r={recoveryLayout?3.5:6}
                              fill={CHART_INK.anchorBg}
                              stroke={CHART_INK.anchorStroke}
                              strokeWidth={recoveryLayout?1.1:2}
                            />
                            <text
                              pointerEvents="none"
                              x={g.x(g.atTime(point.time)) + 10}
                              y={g.y(point.price) - 9}
                              fill={CHART_INK.anchorLabel}
                              fontSize="11"
                              fontWeight="700"
                            >
                              {index === 0 ? "A" : "B"}
                            </text>
                            {activePreview?.anchorIndex === index && (
                              <text
                                pointerEvents="none"
                                data-manual-anchor-price="true"
                                x={Math.min(g.right - 45, g.x(g.atTime(point.time)) + 12)}
                                y={g.y(point.price) + 22}
                                fontSize="10"
                                fill={CHART_INK.anchorPrice}
                              >
                                {f(point.price)}
                              </text>
                            )}
                          </g>
                        ),
                    )}
                </g>
              );
            })}
            {helixMarker && !replaying && (() => {
              const index = g.atTime(helixMarker.time);
              if (index < g.start || index > g.end) return null;
              const x = g.x(index);
              return <g data-helix-event-time={helixMarker.time} role="button" tabIndex={0}
                aria-label={(ru ? "Решение HELIX Paper " : "HELIX Paper decision ") + helixMarker.action}
                onClick={event => { event.stopPropagation(); onHelixMarker?.(); }}
                onKeyDown={event => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  event.stopPropagation();
                  onHelixMarker?.();
                }}>
                <line x1={x} x2={x} y1={g.top} y2={g.bottom} stroke={CHART_INK.manual}
                  strokeDasharray="3 4" pointerEvents="none" />
                <rect x={x} y={g.top} width="105" height="24" fill={CHART_INK.labelBg} rx="3" />
                <text x={x + 4} y={g.top + 15} fill={CHART_INK.textBright} fontSize="10">
                  HELIX PAPER · {helixMarker.action}
                </text>
              </g>;
            })()}
            {planPrices && onPlanPrice && drawingTool === "cursor" &&
              (["entry", "stop", "target"] as const).map(level => {
                const price = Number(planPrices[level]);
                if (!Number.isFinite(price) || price <= 0 || price < g.low || price > g.high) return null;
                const y = g.y(price);
                const color = level === "stop" ? CHART_INK.bear : level === "target" ? CHART_INK.bull : CHART_INK.manual;
                const updatePlanPrice = (event: PointerEvent<SVGLineElement>) => {
                  const point = position(event);
                  if (!point) return;
                  const next = g.price(Math.max(g.top, Math.min(g.bottom, point.y)));
                  if (next > 0) onPlanPrice(level, String(Number(next.toPrecision(10))));
                };
                return <g key={level} data-chart-plan-level={level}>
                  <line x1={g.left} x2={g.right} y1={y} y2={y} stroke={color}
                    strokeDasharray="5 4" pointerEvents="none" />
                  <text x={g.left + 4} y={y - 4} fill={color} fontSize="10" pointerEvents="none">
                    {level.toUpperCase()} · {f(price)}
                  </text>
                  <line x1={g.left} x2={g.right} y1={y} y2={y} stroke="transparent" strokeWidth={mobile ? 25 : 16}
                    style={{ cursor: "ns-resize", touchAction: "none" }}
                    onPointerDown={event => {
                      if (event.button !== 0 || planDrag.current !== null || touches.current.size) return;
                      event.stopPropagation();
                      event.preventDefault();
                      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { return; }
                      planDrag.current = event.pointerId;
                    }}
                    onPointerMove={event => { if (planDrag.current === event.pointerId) updatePlanPrice(event); }}
                    onPointerUp={event => {
                      if (planDrag.current !== event.pointerId) return;
                      updatePlanPrice(event);
                      planDrag.current = null;
                    }}
                    onLostPointerCapture={() => { planDrag.current = null; }}
                    onPointerCancel={() => { planDrag.current = null; }}
                    onClick={event => event.stopPropagation()} />
                </g>;
              })}
            {draft && (
              <g pointerEvents="none">
              {recoveryLayout&&drawingTool!=="cursor"&&DRAWING_TOOLS[drawingTool].anchors===2&&hover&&hover.index>=g.start&&hover.index<=g.end&&result.rows[hover.index]&&draft.time!==result.rows[hover.index]!.closeTime&&drawingSegments(drawingTool,[draft,{time:result.rows[hover.index]!.closeTime,price:magnet?nearestDrawingPrice(result.rows[hover.index]!,hover.price):hover.price}],{...g,x:stamp=>g.x(g.atTime(stamp))}).map(({label,...coords},index)=><line key={index} {...coords} data-draft-preview="true" stroke={CHART_INK.manual} strokeWidth="1" strokeDasharray="4 3" opacity=".7"/>)}
              <circle
                data-draft-anchor="true"
                cx={g.x(g.atTime(draft.time))}
                cy={g.y(draft.price)}
                r="5"
                fill={CHART_INK.manual}
              />
              </g>
            )}
            {visibleScenario?.trigger != null && (
              <g
                pointerEvents="none"
                data-conditional-scenario={visibleScenario.id}
                data-vcd-reveal-stage={recoveryLayout?"scenarios":undefined}
                data-vcd-highlight-tier={recoveryLayout?(highlightTiers.get("scenario:"+visibleScenario.id)??"STANDARD"):undefined}
                data-scenario-overlay="true"
                data-v104-current-slice-only="true"
              >
                <line
                  x1={g.futureBars > 0 && (!recoveryLayout||(g.right-g.left)*g.futureBars/g.span>=40) ? g.x(g.liveEnd) + (g.right - g.left) / g.span / 2 : g.left}
                  x2={g.right}
                  y1={g.y(visibleScenario.trigger)}
                  y2={g.y(visibleScenario.trigger)}
                  stroke={CHART_INK.conditionalSelected}
                  strokeDasharray="8 5"
                  strokeWidth={(g.futureBars > 0 ? 2.4 : 2.2)+chartHighlightStyle(highlightTiers.get("scenario:"+visibleScenario.id)??"STANDARD",highlightMode).strokeBoost}
                  opacity=".96"
                />
                {inlineScenarioBadge && <rect data-vcd-inline-scenario-badge="true"
                  x={inlineScenarioBadge.x}
                  y={inlineScenarioBadge.y}
                  width={inlineScenarioBadge.width}
                  height="22"
                  rx="3"
                  fill={CHART_INK.scenarioBg}
                  stroke={CHART_INK.scenarioBorder}
                />}
                {inlineScenarioBadge && <text
                  x={inlineScenarioBadge.x + 6}
                  y={inlineScenarioBadge.y + 14}
                  fill={CHART_INK.scenarioText}
                  fontSize="9"
                >
                  IF {visibleScenario.direction === "ABOVE" ? "↑" : "↓"} {f(visibleScenario.trigger)} · 2 {ru ? "закр." : "closes"}
                  <title>{ru?"Условие, не прогноз. Горизонт":"Conditional, not a forecast. Horizon"}: {visibleScenario.horizonBars} {ru?"свечей":"bars"}</title>
                </text>}
              </g>
            )}
            {linkedIndex >= g.start && linkedIndex <= g.end &&
              <line data-chart-linked-cursor x1={g.x(linkedIndex)} x2={g.x(linkedIndex)}
                y1={g.top} y2={g.bottom} stroke={CHART_INK.hoverText} strokeOpacity=".65" strokeDasharray="3 4" />}
            {hover && (
              <g pointerEvents="none" opacity={recoveryLayout?".78":".6"}>
                <line
                  x1={g.x(hover.index)}
                  x2={g.x(hover.index)}
                  y1={g.top}
                  y2={g.bottom}
                  stroke={CHART_INK.crosshair}
                  strokeDasharray="3 4"
                />
                <line
                  x1={g.left}
                  x2={g.right}
                  y1={g.y(hover.price)}
                  y2={g.y(hover.price)}
                  stroke={CHART_INK.crosshair}
                  strokeDasharray="3 4"
                />
              </g>
            )}
          </g>
          {!hover && g.rows.at(-1) && (!recoveryLayout || (!g.followsMarket&&recoveryAxisLabels.has("closed"))) && (
            <g
              pointerEvents="none"
              aria-label={ru ? "Закрытие последней видимой свечи" : "Last visible candle close"}
            >
              <line
                data-v58-visible-candle-close="true"
                clipPath={`url(#${clip})`}
                x1={g.left}
                x2={g.right}
                y1={g.y(g.rows.at(-1)!.close)}
                y2={g.y(g.rows.at(-1)!.close)}
                stroke={CHART_INK.lastCloseLine}
                strokeDasharray="2 5"
                opacity=".45"
              />
              <rect
                x={g.right + 1}
                width={width - g.right - 2}
                y={(recoveryLayout?(recoveryAxisLabels.get("closed")??g.y(g.rows.at(-1)!.close)):g.y(g.rows.at(-1)!.close)) - 10}
                height="20"
                fill={CHART_INK.lastCloseBadge}
              />
              <text x={g.right + 6} y={(recoveryLayout?(recoveryAxisLabels.get("closed")??g.y(g.rows.at(-1)!.close)):g.y(g.rows.at(-1)!.close)) + 4} fill={CHART_INK.darkText} fontSize="10">
                {f(g.rows.at(-1)!.close)}
              </text>
            </g>
          )}
          {hover && (!recoveryLayout||recoveryAxisLabels.has("hover")) && (
            <g pointerEvents="none">
              <rect
                x={g.right + 1}
                width={width - g.right - 2}
                y={(recoveryLayout?(recoveryAxisLabels.get("hover")??g.y(hover.price)):g.y(hover.price)) - 10}
                height="20"
                fill={CHART_INK.hoverBg}
              />
              <text x={g.right + 6} y={(recoveryLayout?(recoveryAxisLabels.get("hover")??g.y(hover.price)):g.y(hover.price)) + 4} fill={CHART_INK.hoverText} fontSize="10">
                {f(hover.price)}
              </text>
            </g>
          )}
          <line x1={g.left} x2={g.right} y1={g.volumeRule} y2={g.volumeRule} stroke={CHART_INK.volumeRule} />
          <text x={g.left} y={g.volumeLabel} className="v10-axis">
            {ru ? "ОБЪЁМ" : "VOLUME"} · {result.rows.length ? "OHLCV" : "—"}
          </text>
          {rendererMode==="batch"?<g data-volume-geometry="observed-base-volume" data-v79-batched="true"
            pointerEvents="none" opacity=".35" clipPath={recoveryLayout?`url(#${clip}-volume)`:undefined}>
            <path d={batchedMarks?.bullVolumes??""} fill={CHART_INK.bull}/>
            <path d={batchedMarks?.bearVolumes??""} fill={CHART_INK.bear}/>
          </g>:<g data-volume-geometry="observed-base-volume" data-v81-legacy="true"
            pointerEvents="none" clipPath={recoveryLayout?`url(#${clip}-volume)`:undefined}>{legacyVolumeMarks}</g>}
        </svg>
      )}
      {!recoveryLayout&&rangeControls}
      {pinnedVisible && candle && pinned && (
        <>
          {!recoveryLayout&&candleRibbon}
          {comparisonAnchor && (
            <section className="v24-candle-compare" data-v24-candle-comparison
              data-v24-compare-state={candleComparison ? "ready" : "choose-b"}
              data-v24-anchor-time={comparisonAnchor.closeTime}
              data-v24-target-time={candle.closeTime}
              aria-label={ru ? "Сравнение закрытых свечей A и B" : "Closed candle A/B comparison"}>
              <div className="v24-compare-heading">
                <strong>VETO / CANDLE A:B</strong>
                <span>A · {time(comparisonAnchor.closeTime,ru)} UTC</span>
                <span>B · {time(candle.closeTime,ru)} UTC</span>
              </div>
              {candleComparison ? (
                <div className="v24-compare-grid" role="group"
                  aria-label={ru ? "Измеренные различия A и B" : "Measured A/B differences"}>
                  <div><small>{ru ? "ЗАКРЫТИЕ B ОТ A" : "CLOSE B VS A"}</small>
                    <strong data-v24-close-delta>{candleComparison.closeChangePct >= 0 ? "+" : ""}
                      {candleComparison.closeChangePct.toFixed(2)}%</strong></div>
                  <div><small>{ru ? "ОБЪЁМ B / A" : "VOLUME B / A"}</small>
                    <strong data-v24-volume-ratio>{candleComparison.volumeRatio == null ?
                      "—" : candleComparison.volumeRatio.toFixed(2) + "×"}</strong></div>
                  <div><small>{ru ? "ДИАПАЗОН B / A" : "RANGE B / A"}</small>
                    <strong data-v24-range-ratio>{candleComparison.rangeRatio == null ?
                      "—" : candleComparison.rangeRatio.toFixed(2) + "×"}</strong></div>
                  <div><small>{ru ? "ШАГОВ МЕЖДУ СВЕЧАМИ" : "BAR STEPS"}</small>
                    <strong>{candleComparison.barsBetween}</strong></div>
                </div>
              ) : (
                <p>{ru
                  ? "A закреплена. Выберите другую, более позднюю закрытую свечу B на графике или стрелками."
                  : "A is pinned. Select a later closed candle B on the chart or with the arrows."}</p>
              )}
              <small>{ru ? "Измеренное сравнение закрытых свечей. Не прогноз, не причинное объяснение."
                : "Observed closed-candle comparison. Not a forecast or causal explanation."}</small>
            </section>
          )}
          {candleDetailsOpen && !inspectionBlocked && (
        <section id={"v21-candle-details-"+clip} className="v20-candle-inspector" data-v20-candle-inspector
          data-close-time={candle.closeTime} aria-label={ru ? "Паспорт выбранной свечи" : "Selected candle passport"}
          onKeyDown={event=>{if(event.key==="Escape"){event.preventDefault();event.stopPropagation();closeCandleInspector();}}}>
          <div className="v20-candle-heading">
            <span><Crosshair size={15} aria-hidden="true" /> <b>{ru?"Анализ свечи":"Candle inspector"}</b></span>
            <button type="button" onClick={closeCandleInspector}
              aria-label={ru ? "Закрыть паспорт свечи" : "Close candle passport"}>×</button>
          </div>
          {recoveryLayout&&<div className="vt-candle-source">{exactEvidenceScope?.source??(ru?"Источник на графике":"Chart feed")} · {interval.toUpperCase()} · {ru?"Закрыта":"Closed"} {replaying?(ru?" · История":" · Replay"):""}</div>}
          <div className="v20-candle-time">
            <strong>{time(candle.closeTime,ru)} UTC</strong>
            <span className={candle.close >= candle.open ? "v20-candle-bull" : "v20-candle-bear"}>
              {changePct == null ? "—" : (changePct >= 0 ? "+" : "")+changePct.toFixed(2)+"%"}
            </span>
          </div>
          <div className="v20-candle-stats">
            <div><small>{ru?"ОТКР.":"OPEN"}</small><b>{f(candle.open)}</b></div>
            <div><small>{ru?"МАКС.":"HIGH"}</small><b>{f(candle.high)}</b></div>
            <div><small>{ru?"МИН.":"LOW"}</small><b>{f(candle.low)}</b></div>
            <div><small>{ru?"ЗАКР.":"CLOSE"}</small><b>{f(candle.close)}</b></div>
          </div>
          <div className="v20-candle-volume">
            <div><small>{ru ? "ОБЪЁМ · БАЗОВЫЕ ЕД." : "VOLUME · BASE UNITS"}</small>
              <strong>{f(candle.volume)}</strong></div>
            <div><small>RVOL · 20</small><strong data-v20-rvol>
              {pinned.relativeVolume20 == null ? "—" : pinned.relativeVolume20.toFixed(2)+"×"}
            </strong></div>
            <div><small>{ru ? "СДЕЛКИ" : "TRADES"}</small>
              <strong>{Number.isFinite(candle.trades) ? candle.trades.toLocaleString("en-US") : "—"}</strong></div>
          </div>
           {recoveryLayout&&(onCandleAsk||onRangeBoundary)&&<div className="vt-mode">
             {onCandleAsk&&<button type="button" disabled={!exactReceipt} onClick={()=>{setCandleDetailsOpen(false);onCandleAsk(candle.closeTime)}}>{ru?"Спросить VETO":"Ask VETO"}</button>}
             {onRangeBoundary&&<button type="button" disabled={!exactReceipt} onClick={()=>{setCandleDetailsOpen(false);onRangeBoundary(candle.closeTime)}}>{rangeSelection?(ru?"Граница B":"Set B"):(ru?"Выбрать диапазон":"Select range")}</button>}
           </div>}
           {exactEvidenceScope&&<VetoExactCandleEvidence bar={exactReceipt} source={exactEvidenceScope.source} ru={ru} label={ru?"Точный паспорт OHLCV":"Exact OHLCV receipt"}/>}
           <VetoChartsV61CandleContext data={moveContext} ru={ru} replaying={replaying}/>
           <VetoChartsV62EffortResult data={effortContext} ru={ru} replaying={replaying}/>
          <div className="v21-candle-pattern" data-v21-candle-pattern>
            <span>{ru ? "ГЕОМЕТРИЯ СВЕЧИ" : "CANDLE GEOMETRY"}</span>
            <strong>{candleShape}</strong>
            <small>{ru ? "Верхняя тень" : "Upper wick"}: {upperWickFraction ?? "—"}% · {ru ? "нижняя" : "lower"}: {lowerWickFraction ?? "—"}%</small>
          </div>
          {exactEvidenceScope?.venue&&<VetoHistoricalCandleForensics forensic={forensic} source={exactEvidenceScope.source} ru={ru}/>}
          {priorLevel && levelDistancePct != null && (
            <div className="v21-candle-nearest" data-v21-nearest-level>
              <span>{ru ? "БЛИЖАЙШАЯ ЗОНА ТЕКУЩЕГО РЕЕСТРА" : "NEAREST CURRENT REGISTRY ZONE"}</span>
              <strong>{priorLevel.side === "support" ? "S" : "R"} · {f(priorLevel.price)}
                <em>{levelDistancePct >= 0 ? "+" : ""}{levelDistancePct.toFixed(2)}%</em>
              </strong>
              <small>{ru ? "Зона из текущего реестра с опорами до этой свечи; не исторический пересчёт." :
                "Current registry zone with earlier anchors; not a historical reconstruction."}</small>
              <button type="button" className="v21-open-level-evidence"
                onClick={() => {
                  setCandleDetailsOpen(false);
                  onSelect(priorLevel.id);
                }}>
                {ru ? "Почему этот уровень?" : "Why this level?"}
                <ArrowRight size={13} aria-hidden="true"/>
              </button>
            </div>
          )}
          <div className="v20-candle-evidence">
            <span>{ru ? "ТЕЛО / ДИАПАЗОН" : "BODY / RANGE"} <strong>{bodyFraction == null ? "—" : bodyFraction+"%"}</strong></span>
            <span>{ru ? "ЗАКРЫТИЕ В ДИАПАЗОНЕ" : "CLOSE LOCATION"} <strong>{closeLocation == null ? "—" : closeLocation+"%"}</strong></span>
          </div>
          <p data-v20-insight>
            {pinned.relativeVolume20 == null
              ? (ru ? "Для RVOL нужна история 20 предыдущих свечей." : "RVOL needs 20 previous observed candles.")
              : pinned.relativeVolume20 >= 1.5
                ? (ru ? "Объём выше среднего предыдущих 20 свечей минимум в 1,5 раза." :
                  "Volume is at least 1.5× the preceding 20-candle average.")
                : pinned.relativeVolume20 <= .7
                  ? (ru ? "Объём ниже 70% среднего предыдущих 20 свечей." :
                    "Volume below 70% of the preceding 20-candle average.")
                  : (ru ? "Объём составляет 70–150% среднего предыдущих 20 свечей." :
                    "Volume is 70–150% of the preceding 20-candle average.")}
          </p>
          {!exactEvidenceScope?.venue && confirmedHere.length > 0 && (
            <p className="v20-candle-event">{ru ? "Структурные наблюдения на свече: " : "Structure observations on this bar: "}
              {confirmedHere.map((o) => chartObjectLabel(o,ru)).join(" · ")}
            </p>
          )}
          <div className="v20-candle-footer">
            <span>{ru ? "Закрытые свечи · без прогнозов" : "Closed bars · no forecasts"}</span>
            <button type="button" disabled={!replayAvailable} onClick={() => {
              onCandleReplay(candle.closeTime);
              setPinnedCloseTime(null);
            }}>{ru ? "В Time Machine" : "Replay to candle"} <ArrowRight size={13}/></button>
          </div>
        </section>
          )}
        </>
      )}
      {visibleScenario && visibleScenario.trigger != null && (
        <section className="v22-scenario-focus" data-v22-scenario-focus
          data-scenario-id={visibleScenario.id}
          data-direction={visibleScenario.direction}
          data-trigger={visibleScenario.trigger}
          data-context-key={visibleScenario.contextKey}
          aria-label={ru ? "Исследование выбранного сценария" : "Selected scenario research"}>
          <header className="v22-scenario-header">
            <span className="v22-scenario-kicker">
              <Crosshair size={15} aria-hidden="true"/>
              VETO / SCENARIO FOCUS
            </span>
            <span className="v22-scenario-type">{ru ? "УСЛОВИЕ, НЕ ПРОГНОЗ" : "CONDITION, NOT FORECAST"}</span>
            <button type="button" className="v22-scenario-close"
              aria-label={ru ? "Снять выделение сценария" : "Clear scenario focus"}
              onClick={onScenarioDismiss}>×</button>
          </header>
          <div className="v22-scenario-main">
            <div className="v22-scenario-direction">
              <small>{visibleScenario.direction === "ABOVE"
                ? (ru ? "ЕСЛИ ЦЕНА ВЫШЕ" : "IF PRICE CLOSES ABOVE")
                : (ru ? "ЕСЛИ ЦЕНА НИЖЕ" : "IF PRICE CLOSES BELOW")}</small>
              <strong data-v22-trigger>{f(visibleScenario.trigger)}</strong>
              <span data-v22-distance>{scenarioTriggerGap == null ? "—" :
                (scenarioTriggerGap >= 0 ? "+" : "") + scenarioTriggerGap.toFixed(2) + "%"}{" "}
                {ru ? "от последнего закрытия" : "from last observed close"}</span>
            </div>
            <div className="v22-scenario-confirm">
              <small>{ru ? "ПОДТВЕРЖДЕНИЕ" : "CONFIRMATION"}</small>
              <strong data-v22-confirmation="2">
                {ru ? "2 последовательных закрытия" : "2 consecutive closed bars"}
              </strong>
              <span>{ru
                ? "После текущего среза, по выбранную сторону уровня"
                : "After this snapshot, on the specified side of the level"}</span>
            </div>
            <div className="v22-scenario-invalidation">
              <small>{ru ? "УСЛОВИЕ ОТМЕНЫ" : "INVALIDATION CONDITION"}</small>
              <strong data-v22-invalidation={scenarioConditions?.invalidation ?? ""}>
                {scenarioConditions?.invalidation == null ? "—" : `${scenarioConditions.invalidationOperator} ${f(scenarioConditions.invalidation)}`}
              </strong>
              <span>{scenarioConditions?.invalidation == null
                ? (ru ? "Не определена по текущим данным" : "Not established from observed evidence")
                : (ru ? "Закрытие свечи на границе или за ней; не стоп-лосс"
                  : "Candle closes at or beyond the opposing boundary; not a stop loss")}</span>
            </div>
          </div>
          <div className="v22-scenario-footer">
            <span className="v22-scenario-provenance">
              {ru ? "Источник" : "Source"}: {focusedScenarioEvidence
                ? chartObjectLabel(focusedScenarioEvidence, ru)
                : (ru ? "Подтверждённая структура" : "Confirmed observed structure")}
              {" · "}{visibleScenario.horizonBars} {ru ? "баров наблюдения" : "bars research horizon"}
            </span>
            <div className="v22-scenario-actions">
              <button type="button" className="v22-scenario-evidence"
                disabled={!focusedScenarioEvidence}
                onClick={() => {
                  if (focusedScenarioEvidence) onScenarioEvidence(focusedScenarioEvidence.id);
                }}>
                {ru ? "Почему этот уровень?" : "Why this boundary?"}
                <ArrowRight size={14} aria-hidden="true"/>
              </button>
              <button type="button" className="v22-scenario-reset"
                onClick={onScenarioDismiss}>{ru ? "Сбросить" : "Clear"}</button>
            </div>
          </div>
        </section>
      )}
      {g && studySeries.filter(({ study }) => isPaneStudy(study.id)).map(({ study, values }) => {
        const plotted = values.flatMap(series => series.slice(g.start, g.end + 1))
          .filter((value): value is number => value !== null && Number.isFinite(value));
        const oscillator = study.id === "rsi" || study.id === "stochastic" || study.id === "stoch-rsi" || study.id === "adx";
        const low = oscillator ? 0 : Math.min(0, ...plotted);
        const top = oscillator ? 100 : Math.max(0, ...plotted);
        const y = (value: number) => 53 - 42 * (value - low) / Math.max(top - low, 1e-12);
        const cursor = hover?.index ?? (linkedIndex >= 0 ? linkedIndex : g.end);
        const close = values[0]?.[cursor];
        return <section key={study.id + study.period} className="vc-chart-study-pane" data-chart-study-pane={study.id} data-study-period={study.period}>
          <span>{CHART_STUDIES.find(item => item.id === study.id)?.name} {study.period} · {close == null ? (ru ? "Недостаточно данных для свечи" : "No value at this candle") : f(close)}</span>
          <svg viewBox={`0 0 ${width} 61`} role="img" aria-label={study.id.toUpperCase()} preserveAspectRatio="none">
            {chartStudyReferenceLevels(study.id).map(level => <line key={level} x1={g.left} x2={g.right}
              y1={y(level)} y2={y(level)} stroke={CHART_INK.hoverText} strokeOpacity=".3" strokeDasharray="3 4" />)}
            {values.map((series, index) => <path key={index} d={studyPath(series, g.start, g.end, g.x, y)}
              fill="none" stroke={index ? CHART_INK.emaSlow : study.color} strokeWidth={study.width ?? 1.3}
              strokeDasharray={index === 2 ? "2 3" : study.dashed || index ? "4 3" : undefined} />)}
            {cursor >= g.start && cursor <= g.end && <line x1={g.x(cursor)} x2={g.x(cursor)} y1="0" y2="61"
              stroke={CHART_INK.hoverText} strokeOpacity=".35" strokeDasharray="3 4" />}
          </svg>
        </section>;
      })}
      <div
        className="v10-canvas-foot"
        title={recoveryLayout?(ru?"Сдвиг · Масштаб жестом или колесом · UTC":"Pan · Pinch or wheel to zoom · UTC"):ru ? "Сдвиг · Pinch / Ctrl + колесо · UTC" : "Pan · Pinch / Ctrl + wheel · UTC"}
      >
        {!recoveryLayout&&<div className="v85-mobile-tools" role="group"
          aria-label={ru?"Быстрые инструменты графика":"Quick chart tools"}
          data-v85-one-hand-tools="true">
          {([
            ["cursor",MousePointer2,ru?"Сдвиг":"Pan"],
            ["horizontal",Crosshair,ru?"Уровень":"Level"],
            ["trendline",TrendingUp,ru?"Тренд":"Trend"],
          ] as const).map(([tool,Icon,label])=><button type="button"
            key={tool}
            data-v85-tool={tool}
            title={label}
            aria-label={label}
            aria-pressed={drawingTool===tool}
            disabled={tool!=="cursor"&&(!canEditDrawings||!canAddDrawing||!g)}
            onClick={()=>onDrawingTool(tool)}
          ><Icon size={17}/><span>{label}</span></button>)}
          <button type="button" data-v85-undo="true"
            title={ru?"Отменить последнюю линию":"Undo last drawing change"}
            aria-label={ru?"Отменить последнее изменение рисунка":"Undo last drawing change"}
            disabled={!canUndoDrawing}
            onClick={onUndoDrawing}
          ><Undo2 size={17}/><span>{ru?"Отмена":"Undo"}</span></button>
          <button type="button" data-v85-drawing-list="true"
            title={ru?"Выбрать сохранённые линии":"Open saved drawings"}
            aria-label={ru?"Выбрать сохранённые линии":"Open saved drawings"}
            onClick={onShowDrawings}
          ><List size={17}/><span>{ru?"Линии":"Lines"}</span></button>
        </div>}
        {(!recoveryLayout||drawingTool!=="cursor")&&<span>
          {drawingTool !== "cursor" && DRAWING_TOOLS[drawingTool].anchors === 2
            ? draft
              ? ru
                ? (recoveryLayout?"Вторая опора: касание или удержание и перетаскивание":"Выберите вторую опору")
                : (recoveryLayout?"Second anchor: tap or hold and drag":"Choose second anchor")
              : ru
                ? "Выберите первую опору"
                : "Choose first anchor"
            : drawingTool !== "cursor"
              ? ru ? "Выберите опору" : "Choose an anchor"
              : hovered
                ? `${ru ? "Свеча" : "Candle"} · ${time(hovered.closeTime, ru)} UTC`
                : ru ? "Сдвиг: перетащите · Удерживайте для осмотра · Оси для масштаба"
                     : "Pan: drag · Touch: hold to inspect · Drag axes to scale"}
        </span>}
        {!recoveryLayout&&g && drawingTool === "cursor" && (
          <span className="v25-chart-shortcuts" aria-hidden="true">
            {ru ? "SHIFT + ←/→ · A: ЗАКРЕПИТЬ" : "SHIFT + ←/→ · A: PIN"}
          </span>
        )}
        {outsideHistory > 0 && (
          <span
            className="v10-hidden-drawings-note"
            role="status"
            title={
              ru
                ? "Сохранённые трендовые линии не удалены. Их исходные свечи вышли за пределы доступной истории."
                : "Saved trendlines are not deleted. Their anchor candles are outside the available history."
            }
          >
            {ru
              ? `${outsideHistory} линий вне истории`
              : `${outsideHistory} drawings outside history`}
          </span>
        )}
        {recoveryLayout&&!historyNotice&&drawingTool==="cursor"&&exactEvidenceScope&&<span className="vt-source"
          data-state={result.status==="READY"&&!waiting&&!sourceFailed&&!replaying?"ready":"history"}>
          <i/>{exactEvidenceScope.source.split("/")[0]} · {replaying?"Replay":sourceFailed?(ru?"Нет связи":"Offline"):waiting?(ru?"Обновление":"Updating"):result.status==="READY"?(ru?"Закрытые свечи":"Closed candles"):(ru?"Нет свежих данных":"Data unavailable")} · UTC
        </span>}
        {historyNotice}
        <div data-v85-zoom-controls="true" role="group" aria-label={ru?"Масштаб и положение графика":"Chart zoom and position"}>
          {recoveryLayout&&<button type="button" data-vcd-autoscale aria-pressed={!manualPriceRange} disabled={!g} title={ru?"Автоматическая шкала цен":"Automatic price scale"} aria-label={ru?"Автоматическая шкала цен":"AutoScale"} onClick={()=>{if(g){updatePriceRange(null);setPriceZoom(1);}}}>{ru?"Авто":"Auto"}</button>}
          <button
            type="button"
            disabled={!g}
            aria-label={ru ? "Увеличить масштаб" : "Zoom in"}
            onClick={() => onViewport(zoomChartViewport(result.rows, viewport, 0.8))}
          >
            <Plus size={15} />
          </button>
          <button
            type="button"
            disabled={!g}
            aria-label={ru ? "Уменьшить масштаб" : "Zoom out"}
            onClick={() => onViewport(zoomChartViewport(result.rows, viewport, 1.25))}
          >
            <Minus size={15} />
          </button>
          <button
            type="button"
            disabled={!g}
            aria-label={ru ? "Больше времени справа" : "More future time on the right"}
            title={ru ? "Дополнительные пустые интервалы, не прогноз" : "Extra empty time, not a prediction"}
            onClick={() => onViewport(
              panChartViewport(result.rows, viewport, Math.max(4, Math.round(viewport.count * 0.2))),
            )}
          >
            <ArrowRight size={15} />
          </button>
          <button
            type="button"
            disabled={!result.rows.length}
            aria-label={ru ? "Сбросить положение" : "Reset viewport"}
            onClick={() => {
              const count = recoveryLayout ? (width<500?28:width<900?48:76) : (mobile ? 40 : 120);
              updatePriceRange(null);setPriceZoom(1);
              onViewport({ count, endTime: null, futureBars: Math.round(count * (recoveryLayout?0.04:0.22)) }, "latest");
              onReturnToLatest?.();
            }}
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
