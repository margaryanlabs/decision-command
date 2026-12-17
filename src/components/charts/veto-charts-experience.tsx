import {useTerminalBack} from "./use-terminal-back";
import { ComparisonDock, MarketTape } from "./veto-terminal-insights";
import { Palette, LayoutDashboard, Ruler, RotateCcw as Restore, Pencil, Download as SaveImage, History as TimeHistory } from "lucide-react";
import {useResearchSession} from "@/components/research/session";
import {readStudy} from "@/domain/veto-research-context";
import {useChartControl} from "./veto-chart-control";
import {createPortal} from "react-dom";
import { VetoDecisionCockpit } from "./veto-decision-cockpit";
import { buildChartPaperReviewReceipt, buildProfessionalChartPaperReviewReceipt, chartPaperReviewContextState } from "@/domain/veto-charts-v139-paper-review";
import { accountAssetHref } from "@/domain/veto-charts-account-route";
import { VetoChartReplayPosition } from "./veto-chart-replay-position";
import { downloadChartPlot } from "@/lib/chart-plot-export";
import { VetoChartPriceAlerts } from "./veto-chart-price-alerts";
import { projectCopilotContext,currentCopilotPoint,type CopilotPoint } from "@/domain/veto-copilot-chart-context.mjs";
import {acceptNativeDrawing,type NativeDrawingProposal} from "@/domain/veto-copilot-drawing.mjs";
import { ChartWorkspaceComparison, useChartWorkspace } from "./veto-chart-workspace";
import {VetoChartTechnicalEvidence} from "./veto-chart-technical-evidence";
import {VetoExtendedTimeframeResearch} from "./veto-extended-timeframe-research";
import {VetoSmartHighlightSettings} from "./veto-chart-highlight-preference";
import {VetoMarketPicker} from "./veto-market-picker";
import {isTerminalTimeframe} from "@/domain/chart-timeframe-preferences";
import {WORKSPACE_INTERVALS,type WorkspaceInterval} from "@/domain/chart-workspace";
import { workspaceClosedAtOrBefore,publishChartWorkspaceCursor,type WorkspaceCursorState,type WorkspaceCursorOwner, type WorkspaceSize } from "@/domain/chart-workspace";
import type { ChartHelixMarker } from "@/domain/chart-helix-marker";
import { VetoChartPositionPlan, type ChartPlanLevel, type ChartPlanPrices } from "./veto-chart-position-plan";
import { readChartStudies, type ChartStudy } from "@/domain/chart-studies";
import {formatDrawingEditorPrice,resolveDrawingEditorPrice} from "@/domain/veto-price-format";
import { VetoChartStudies } from "./veto-chart-studies";
import {SynapseEntry,synapseContext} from "@/components/ai/veto-synapse";
import { lazy, Suspense, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { clampProfessionalDockWidth, professionalDockDefault, professionalDockLimit, professionalDockMin, professionalDockMax, professionalDockDivider, professionalPlotMin, professionalReviewOptions, primaryCanvasCandidateAllowed } from "@/domain/chart-professional-layout";
import { Link } from "@tanstack/react-router";
import {chartsWorkstationCloudReady,vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {readVetoAppearance,setVetoAppearancePreference,VETO_APPEARANCE_STORAGE_KEY} from "@/components/system/veto-appearance-toggle";
import {VetoChartsV79PerfHud} from "./veto-charts-v79-perf-hud";
import {v81RequestedRenderer,type V81RendererMode} from "@/domain/veto-charts-v81-renderer-comparison";
import {v84NextVisibleDrawingId} from "@/domain/veto-charts-v84-gesture-drawings";
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  BellRing,
  ChartCandlestick,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Crosshair,
  Download,
  Globe2,
  Layers3,
  List,
  MessageSquare,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Search,
  Sun,
  Moon,
  MousePointer2,
  Minus,
  Magnet,
  Pin,
  PinOff,
  Pause,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Radar,
  Redo2,
  SkipBack,
  SkipForward,
  Trash2,
  TrendingUp,
  Undo2,
  UserRound,
  X,
} from "lucide-react";
import {
  fetchCandles, fetchChartMarkets, type Candle, type ChartMarketCatalog,
} from "@/data/market/market-intelligence";
import { formatVetoPrice } from "@/domain/veto-price-format";
import {readRequestedChartMarket,readRequestedChartInterval,readRequestedChartClose,requestsChartComparison,verifyRequestedChartMarket} from "@/domain/veto-charts-v74-market-links";
import { buildVetoNow } from "@/domain/veto-charts-now";
import { buildV58ChartClarity } from "@/domain/veto-charts-v58-clarity";
import { buildV59MarketMap } from "@/domain/veto-charts-v59-market-map";
import { buildVetoLensPassport } from "@/domain/veto-charts-v70-lens-passport";
import { activeMobileChartDockTarget } from "@/domain/veto-charts-v64-mobile-flow";
import { inheritedChartPresentation, v60VisualMode, v60VisualPreset, V60_LAYER_OPTIONS, toggleV60Layer, resolveV60Selection, type V60VisualMode } from "@/domain/veto-charts-v60-display";
import { VetoChartsV58Clarity } from "./veto-charts-v58-clarity";
import {
  nextCatalogCheckDelay,
  shouldPollAfterResume,
  shouldRecheckCatalogAfterResume,
} from "@/domain/veto-market-catalog-freshness";
import {
  FALLBACK_MARKETS, isChartMarketCoin, searchMarkets, resolveVerifiedSelectedMarket,
  type VetoMarket,
} from "@/domain/veto-market-catalog";
import {
  analyzeAutoChart,analyzeNativeFixedChart,
  closedAutoChartCandles,closedNativeFixedCandles,
  MIN_AUTO_CHART_READY_BARS,
  type AutoChartInterval,
  type AutoChartResult,
} from "@/domain/auto-chart-analysis";
import { buildChartReplayWindow,buildNativeFixedReplayWindow, freezeChartReplayCandles } from "@/domain/auto-chart-replay";
import { isHistoricalAskSeedCurrent } from "@/domain/chart-replay-history-guard";
import {
  isChartCloseCurrent, isChartSourceFetchRecent, nextChartCandlePollDelay,
} from "@/domain/chart-source-receipt";
import { chartTimelineMarkers } from "@/domain/chart-timeline-markers";
import {
  buildChartEventStudy,
  eventStudyPhase,
  type ChartEventStudy,
} from "@/domain/chart-event-study";
import { compareChartEventStudy } from "@/domain/chart-event-comparison";
import { analyzeChartStructure } from "@/domain/veto-charts-structure";
import {
  buildChartIntelligence,
  chartObjectLayer,
  chartObjectLabel,
  chartSliceKey,
  chartContextKey,
  isCurrentChartAction,
  legacyLevelRef,
  visibleChartObjects,
  type ChartContext,
  type ChartLayer,
  type ChartMode,
  type ChartUIAction,
} from "@/domain/chart-intelligence";
import {
  commitDrawingHistory,
  emptyDrawingHistory,
  DEVICE_DRAWING_KEY,
  DRAWING_TOOLS,
  MAX_DRAWINGS_PER_MARKET,
  MAX_DRAWINGS_TOTAL,
  isDrawingKind,
  type DrawingKind,
  type DrawingTool,
  flattenDrawingHistories,
  isSupportedManualDrawingStore,
  restoreDrawingHistories,
  renderableManualDrawings,
  moveManualDrawingAnchor,
  translateManualDrawing,
  changeDrawingFlag,
  type ManualChartDrawing,
  updateMarketDrawingHistory,
  drawingsForChartSlice,
  redoDrawingHistory,
  undoDrawingHistory,
  type DrawingHistory,
  type DrawingHistories,
  type DrawingPoint,
} from "@/domain/chart-drawings";
import {
  chartObjectFocusViewport,
  chartWindow,
  chartFutureBars,
  sameChartViewport,
  type ChartViewport,
} from "@/domain/chart-viewport";
import { describeChartObject } from "@/domain/chart-analyst-tools";
import {
  buildChartScenarios,
  resolveChartScenarioSelection,
  type ChartScenario,
  type SelectedChartScenario,
} from "@/domain/chart-scenarios";
import type { ScenarioWatch } from "@/domain/veto-charts-scenario-watch";
import { useI18n } from "@/lib/i18n";
import { VETO_TERMINAL_SHELL, VETO_DRAWING_COPY, VETO_DRAWING_KIND_LABELS } from "@/lib/veto-terminal-shell-copy";
import { chartsProductSite } from "@/lib/veto-charts-public-seo";
import {nativeCandleSpan} from "@/domain/chart-native-intervals";
import {activeRange,markRangeBoundary,analyzeSelectedRange,type RangeSelection} from "@/domain/veto-copilot-selected-range";
import {planRangeEvidenceNavigation,type RangeEvidenceRequest} from "@/domain/veto-range-evidence-navigation";
import type {ExactCandleEvidence} from "@/domain/veto-exact-candle-evidence";
import {acceptKeyLevelsPlan,projectKeyLevelsOverlay,type KeyLevelsPlan} from "@/domain/veto-copilot-key-levels";
import {continuityHref,currentContinuityAllowed} from "@/domain/veto-global-continuity";
import { chartAiAssetHref, decisionAiNavigationAvailable } from "@/domain/veto-pcc-ai-handoff";
import { VetoSaveTodayResume } from "./veto-today-resume";
import { VetoLanguageSwitcher } from "@/components/charts/veto-language-switcher";
import { VetoLegalLinks } from "./veto-charts-legal-links";
import { VetoChartsCanvas } from "./veto-charts-canvas";
import { useChartMidQuote } from "./veto-live-mid-quote";
import { useChartOpenCandle } from "./use-chart-open-candle";
import { reconcileClosedCandles } from "@/data/market/chart-open-candle";
import { VetoChartsV97ScenarioFocus } from "./veto-charts-v97-scenario-focus";
import { VetoChartsV125DecisionSurface } from "./veto-charts-v125-decision-surface";
import { VetoChartsV129PaperDock } from "./veto-charts-v129-paper-dock";
import { sourceStatusLabel } from "./veto-market-picker";
import { VetoChartsV137DecisionHud } from "./veto-charts-v137-chart-decision-hud";
import {v197DismissDecisionHud} from "@/domain/veto-charts-v197-overlay-policy";
import type {ChartPaperReviewReceipt} from "@/domain/veto-charts-v139-paper-review";
import { VetoChartsV102MobileQa } from "./veto-charts-v102-mobile-qa";
import { preserveViewportForScenarioSwitch } from "@/domain/veto-charts-v101-viewport-intent";
import { v104ScenarioPlotVisibility, v104ReturnToLatestViewport } from "@/domain/veto-charts-v104-scenario-viewport";
import { VetoLiveMarketStrip } from "./veto-live-market-strip";
import { VetoChartsCexFlow } from "./veto-charts-cex-flow";
import { VetoBinanceFuturesContext } from "./veto-binance-futures-context";
import {chartVenueCapabilities} from "@/domain/chart-venue-capabilities";
import {VetoChartsVenueResearch} from "./veto-charts-v165-venue-research";
import {VetoChartsVenueOverview} from "./veto-charts-v167-market-overview";
import { VetoChartsCommandPalette, type VetoPaletteAction } from "./veto-charts-command-palette";
import { VetoChartsErrorBoundary } from "./veto-charts-error-boundary";
import {
  VetoChartsContextPanel,
  type ChartSpace,
  type ContextTab,
} from "./veto-charts-context-panel";
import {
  VetoTerminalHeader, VetoTerminalMarket, VetoTerminalTabs,
  VetoTerminalChartActions, VetoTerminalIntelligence,
} from "./veto-terminal-v18";
import "./veto-charts-v10.css";
import "./veto-charts-v11.css";
import "./veto-charts-community-bridge.css";
import "./veto-lens.css";
import "./veto-terminal-v18.css";
import "./veto-terminal-v19.css";
import "./veto-terminal-v25.css";
import "./veto-charts-command-palette.css";
import "./veto-terminal-source-receipt.css";
import "./veto-watch-center.css";
import "./veto-market-explorer.css";
import "./veto-charts-v46-mobile.css";
import "./veto-charts-v47-first-fold.css";
import "./veto-charts-v52-mobile-trading.css";
import "./veto-charts-v53-mid-guide.css";
import "./veto-charts-v63-focus.css";
import "./veto-charts-v64-mobile.css";
import "./veto-charts-v65-touch-lens.css";
import "./veto-charts-v70-lens-passport.css";
import "./veto-charts-v74-market-links.css";
import "./veto-charts-v84-gestures.css";
import "./veto-charts-v85-one-hand.css";
import "./veto-charts-v86-entry.css";
import "./veto-charts-v91-intelligence-brand.css";
import "./veto-charts-v92-terminal.css";
import "./veto-charts-v93-terminal-focus.css";
import "./veto-charts-v94-inspector.css";
import "./veto-charts-v95-rationale.css";
import "./veto-charts-v96-scenario-proof.css";
import "./veto-charts-v164-market-study.css";
import "./veto-charts-v165-venue-research.css";
import "./veto-charts-v97-scenario-focus.css";
import "./veto-charts-v98-scenario-switcher.css";
import "./veto-charts-v99-scenario-distance.css";
import "./veto-charts-v100-compact-scenario.css";
import "./veto-charts-v101-touch-focus.css";
import "./veto-charts-v102-mobile-qa.css";
import "./veto-charts-v104-scenario-visibility.css";
import "./veto-charts-v105-muted-red.css";
import "./veto-charts-v125-decision-surface.css";
import "./veto-charts-v129-paper-dock.css";
import "./veto-charts-academy-entry.css";
import "./veto-autotrade.css";
import "./veto-charts-v161-mobile-polish.css";
import "./veto-charts-v166-mobile-scroll-sources.css";
import "./veto-charts-v167-market-overview.css";
import "./veto-charts-v194-mobile-clarity.css";
import "./veto-charts-v197-overlay-arbitration.css";
import "./veto-charts-v198-mobile-command-bar.css";
import "./veto-chart-professional-review.css";
import "./veto-chart-design-recovery.css";
import "./veto-terminal-precision.css";
import "./veto-terminal-experience.css";
import { Layers3 as LayerStack, ChartNoAxesCombined, ScanLine, Radio, PanelsTopLeft, ChartSpline, LayoutGrid as ToolGrid } from "lucide-react";
import "./veto-responsive-terminal.css";

// Separate public observer / owner-scoped server Paper Engine; never real orders.
// Lazy loading keeps the main chart bundle and first fold unchanged.
const VetoTerminalNativePreview = lazy(()=>import("./veto-terminal-native-preview"));
const VetoPrivateAutoTrade = lazy(() =>
  import("./veto-auto-paper-live").then(m => ({default:m.VetoAutoPaperLive})));
// V169: opt-in source-scoped research, no trading permissions.
const VetoV169ResearchDesk = lazy(() =>
  import("./veto-charts-v169-research-desk").then(m => ({default:m.VetoChartsV169ResearchDesk})));

const CORE_SYMBOLS = ["BTC", "ETH", "SOL"] as const;
type SymbolName = string;
const INTERVALS: AutoChartInterval[] = ["5m", "15m", "1h", "4h", "1d"];
type Snapshot = {
  key: string;
  rows: Candle[];
  openSnapshot: Candle | null;
  fetchedAt: number;
  pending: boolean;
  failed: boolean;
};
const ChartHelixJournal = lazy(() => import("./veto-helix-command-center")
  .then(module => ({ default: module.VetoHelixCommandCenter })));
const EMPTY: Snapshot = { key: "", rows: [], openSnapshot: null, fetchedAt: 0, pending: true, failed: false };
type View = {
  viewport: ChartViewport;
  layers: ChartLayer[];
  mode: ChartMode;
  selectedId: string | null;
  studies: ChartStudy[];
  researchRenderer?: "svg" | "canvas";
};
const EMPTY_STUDIES: ChartStudy[] = [];
const initialView = (count = 84, futureRatio = 0.22): View => ({
  viewport: { count, endTime: null, futureBars: Math.round(count * futureRatio) },
  layers: ["levels", "structure"],
  mode: "intelligence",
  selectedId: null,
  studies: EMPTY_STUDIES,
});
const fmt = formatVetoPrice;
const date = (n: number | null, ru: boolean) =>
  n == null
    ? "—"
    : new Date(n).toLocaleString(ru ? "ru-RU" : "en-US", {
        timeZone: "UTC",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }) + " UTC";
const DRAWING_KEY = DEVICE_DRAWING_KEY,
  WORKSPACE_KEY = "veto-charts-workspace-v10";
function readyScenarioCandidates(context: ChartContext): ChartScenario[] {
  if (context.replaying || context.result.status !== "READY") return [];
  return buildChartScenarios(context).filter(
    (item) => item.state === "CONDITIONAL" && item.trigger != null,
  );
}

export function VetoChartsExperience() {
  const { locale, t: translate } = useI18n();
  const ru = locale === "ru";
  const labels = VETO_TERMINAL_SHELL[locale];
  const drawingsText = VETO_DRAWING_COPY[locale];
  const kindLabels = VETO_DRAWING_KIND_LABELS[locale];
  const [autoTradeOpen,setAutoTradeOpen] = useState(false);
  const [focusedPaperRunId,setFocusedPaperRunId]=useState<string|null>(null);
  const [paperReview,setPaperReview]=useState<ChartPaperReviewReceipt|null>(null);
  const standaloneReview = import.meta.env.VITE_CHARTS_REVIEW === "true";
  // Enable the accepted SVG professional shell in the commercial Charts app.
  // Keep QA, native renderer experiments, and diagnostic query flags separate.
  const productionProfessional = !standaloneReview && import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true";
  const reviewOptions = professionalReviewOptions(standaloneReview && typeof window !== "undefined",
    typeof window === "undefined" ? "" : window.location.hostname,
    typeof window === "undefined" ? "" : window.location.search);
  const professionalPreview = productionProfessional || reviewOptions.professional;
  // Owner visual review is separate from the technical renderer candidate.
  const designQuery = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
  const designRecovery = professionalPreview && (productionProfessional || designQuery.get("design") !== "legacy");
  const nativePreview = reviewOptions.native && (!designRecovery || designQuery.get("nativeCanvas") === "1");
  const [designSection,setDesignSection]=useState<"chart"|"intelligence"|"decisions"|"live"|"more">("chart");
  const [designSize,setDesignSize]=useState<"peek"|"half"|"full">("half");
  const [foldPanelShare,setFoldPanelShare]=useState<30|40|50>(40);
  const [designDesktop,setDesignDesktop]=useState<"intelligence"|"decisions"|"live"|"more"|null>(null);
  const [designDecisionTarget,setDesignDecisionTarget]=useState<HTMLDivElement|null>(null);
  const [decisionChapter,setDecisionChapter]=useState<"scenarios"|"challenge"|"risk"|"watch"|"evidence">("scenarios");
  const [designContextTarget,setDesignContextTarget]=useState<HTMLDivElement|null>(null);
  const [designMtfTarget,setDesignMtfTarget]=useState<HTMLDivElement|null>(null);
  const nativeInteractive = reviewOptions.nativeInteractive;
  const [nativeComparisonOpen,setNativeComparisonOpen]=useState(()=>reviewOptions.compareOpen);
  const [nativePrimaryRequested,setNativePrimaryRequested]=useState(false);
  const [nativePrimaryError,setNativePrimaryError]=useState(false);
  const [pickingScope,pickRange]=useState<string|null>(null);
  const [chartStyle,setChartStyle]=useState<"candles"|"line"|"area"|"bars">("candles");
  const [extendedResearch,setExtendedResearch]=useState<WorkspaceInterval|null>(null);
  const [professionalDockWidth, setProfessionalDockWidth] = useState(Math.max(374,professionalDockDefault));
  const professionalWorkAreaRef = useRef<HTMLElement>(null);
  const professionalDrag = useRef<{id:number;initial:number} | null>(null);
  const [professionalDockMaxWidth, setProfessionalDockMaxWidth] = useState(professionalDockMax);
  const [professionalDockSpace, setProfessionalDockSpace] = useState<"mobile" | "stacked" | "rail">("mobile");
  useEffect(() => {
    if (!professionalPreview || !professionalWorkAreaRef.current) return;
    const area = professionalWorkAreaRef.current;
    const desktop = window.matchMedia("(min-width:901px)");
    const update = () => {
      const width = area.clientWidth;
      setProfessionalDockMaxWidth(professionalDockLimit(width));
      setProfessionalDockSpace(!desktop.matches ? "mobile" :
        width >= professionalDockMin + professionalDockDivider + professionalPlotMin ? "rail" : "stacked");
    };
    const observer = new ResizeObserver(update);
    observer.observe(area); desktop.addEventListener("change", update); update();
    return () => { observer.disconnect(); desktop.removeEventListener("change", update); };
  }, [professionalPreview,extendedResearch]);
  // Binance catalog is always available; source availability is independently checked.
  const binanceDataApproved = true;
  // Production members must not disappear when developer-only review mode
  // is OFF. Release configuration opts into the same secured Charts features.
  const memberExperienceEnabled = standaloneReview ||
    import.meta.env["VITE_VETO_CHARTS_MEMBER_EXPERIENCE"] === "true";
  const existingUserOnly=import.meta.env["VITE_VETO_CHARTS_EXISTING_USER_ONLY"]==="true"||
    import.meta.env["VITE_VETO_CHARTS_EXISTING_USER_QA"]==="true";
  const [memberOwnerId,setMemberOwnerId]=useState<string|null>(null);
  const memberSignedIn=memberOwnerId!==null;
  useEffect(()=>{
    if(!memberExperienceEnabled)return;
    const auth=vetoChartsSupabase();
    if(!auth)return;
    let mounted=true,authChanged=false;
    void auth.auth.getUser().then(({data,error})=>{
      if(mounted&&!authChanged)setMemberOwnerId(error ? null : data.user?.id ?? null);
    }).catch(()=>{if(mounted&&!authChanged)setMemberOwnerId(null);});
    const {data:{subscription}}=auth.auth.onAuthStateChange((_event,session)=>{
      authChanged=true;
      if(mounted)setMemberOwnerId(session?.user?.id ?? null);
    });
    return()=>{mounted=false;subscription.unsubscribe();};
  },[memberExperienceEnabled]);
  // Diagnostics never run for ordinary visitors. The overlay measures only
  // local browser-frame cadence, and no telemetry leaves the device.
  const perfProbe=standaloneReview&&typeof window!=="undefined"&&
    new URLSearchParams(window.location.search).get("perf")==="1";
  const mobileQaPreview=standaloneReview&&typeof window!=="undefined"&&
    new URLSearchParams(window.location.search).get("qa")==="1";
  const [rendererMode,setRendererMode]=useState<V81RendererMode>(()=>
    v81RequestedRenderer(typeof window!=="undefined"?window.location.search:"",standaloneReview));
  const changeDiagnosticRenderer=useCallback((mode:V81RendererMode)=>{
    if(!perfProbe)return;
    setRendererMode(mode);
    const url=new URL(window.location.href);
    url.searchParams.set("renderer",mode);
    window.history.replaceState(window.history.state,"",url.pathname+url.search+url.hash);
  },[perfProbe]);
  const [requestedSavedMarket,setRequestedSavedMarket]=useState<string|null>(()=>
    typeof window!=="undefined"
      ? readRequestedChartMarket(window.location.search) : null);
  // Timeframe only accompanies a separately verified market identity.
  const [requestedSavedInterval]=useState<AutoChartInterval|null>(()=>
    typeof window!=="undefined"
      ?readRequestedChartInterval(window.location.search):null);
  const [requestedClose, setRequestedClose] = useState(() =>
    typeof window === "undefined" ? null : readRequestedChartClose(window.location.search));
  const [linkedReplayClose, setLinkedReplayClose] = useState<number | null>(null);
  const [linkedReplayError, setLinkedReplayError] = useState(false);
  const [requestedComparison]=useState(()=>
    typeof window!=="undefined"&&requestsChartComparison(window.location.search));
  const [savedMarketLinkError,setSavedMarketLinkError]=useState(false);
  const [workspace, setWorkspace, workspaceSaveStatus] = useChartWorkspace();
  const [activeWorkspacePane,setActiveWorkspacePane]=useState(0);
  const [expandedWorkspacePane,setExpandedWorkspacePane]=useState<number|null>(null);
  useEffect(()=>{setActiveWorkspacePane(0);setExpandedWorkspacePane(null);},[workspace.size]);
  const selectWorkspacePane=(index:number)=>{if(index<0||index>=workspace.size||index===activeWorkspacePane)return;setActiveWorkspacePane(index);setWorkspaceCursorState(null);};
  const expandWorkspacePane=(index:number)=>{if(index<0||index>=workspace.size)return;setActiveWorkspacePane(index);setExpandedWorkspacePane(previous=>previous===index?null:index);setWorkspaceCursorState(null);};
  const [workspaceCursorState,setWorkspaceCursorState]=useState<WorkspaceCursorState>(null);
  const workspaceCursor=workspaceCursorState?.time??null;
  const publishWorkspaceCursor=useCallback((owner:WorkspaceCursorOwner,time:number|null)=>{
    setWorkspaceCursorState(previous=>publishChartWorkspaceCursor(previous,owner,time));
  },[]);
  const svgWorkspaceCursor=useCallback((time:number|null)=>publishWorkspaceCursor("svg",time),[publishWorkspaceCursor]);
  const nativeWorkspaceCursor=useCallback((time:number|null)=>publishWorkspaceCursor("native",time),[publishWorkspaceCursor]);
  const comparisonWorkspaceCursor=useCallback((paneId:string,time:number|null)=>publishWorkspaceCursor(`comparison:${paneId}`,time),[publishWorkspaceCursor]);
  const [plotExportError, setPlotExportError] = useState(false);
  const [symbol, setSymbol] = useState<SymbolName>("BTC");
  const [markets, setMarkets] = useState<VetoMarket[]>(FALLBACK_MARKETS);
  const [catalogStatus, setCatalogStatus] = useState<"loading" | "ready" | "degraded">("loading");
  const [catalogSources, setCatalogSources] = useState<ChartMarketCatalog["sources"] | undefined>();
  // The exchange catalog is an ephemeral verified source, not permanent
  // proof that every former listing is still available.
  const [catalogReload, setCatalogReload] = useState(0);
  const lastCatalogAttemptRef = useRef(0);
  const lastResumePollRef = useRef(Date.now());
  // An actual offline → online transition must be allowed to recover even
  // shortly after mounting; subsequent focus/online bursts stay throttled.
  const connectivityLostRef = useRef(false);
  const [perpOk, setPerpOk] = useState(false);
  const [spotOk, setSpotOk] = useState(false);
  const [binanceSpotOk, setBinanceSpotOk] = useState(false);
  const [binanceUsdmOk, setBinanceUsdmOk] = useState(false);
  const selectedVerifiedMarket = requestedSavedMarket ? null : resolveVerifiedSelectedMarket(
    symbol, markets, perpOk, spotOk, binanceSpotOk, binanceUsdmOk,
  );
  const workspaceMarkets = useMemo(() => workspace.size > 1 ? markets.filter(market =>
    resolveVerifiedSelectedMarket(market.coin, [market], perpOk, spotOk, binanceSpotOk, binanceUsdmOk)
  ) : [], [workspace.size, markets, perpOk, spotOk, binanceSpotOk, binanceUsdmOk]);
  const binanceSelected = symbol.startsWith("BINANCE:");
  const candleVenue=symbol.startsWith("BINANCE:SPOT:")?"binance-spot" as const:symbol.startsWith("BINANCE:USDM:")?"binance-usdm" as const:"hyperliquid" as const;
  const selectedBinanceCatalogStatus = binanceSelected && !selectedVerifiedMarket
    ? (symbol.startsWith("BINANCE:SPOT:") ? catalogSources?.binanceSpot : catalogSources?.binanceUsdm) ?? "loading"
    : null;
  const researchOnlySelected = binanceSelected || symbol.includes(":");
  const selectedIdentityReady = !!selectedVerifiedMarket;
  const [interval, setIntervalValue] = useState<AutoChartInterval>("4h");
  useEffect(() => setWorkspaceCursorState(null), [symbol, interval, workspace.size, workspace.linked]);
  const [views, setViews] = useState<Record<string, View>>({});
  const [defaultCount, setDefaultCount] = useState(84);
  const [source, setSource] = useState<Snapshot>(EMPTY);
  const [reload, setReload] = useState(0),
    [clock, setClock] = useState(0);
  const [replay, setReplay] = useState<{ rows: Candle[]; fetchedAt: number; index: number } | null>(
    null,
  );
  useEffect(()=>setWorkspaceCursorState(null),[!!replay]);
  // Exchange metadata is discovered independently of candle polling.
  // A missing market listing may never be represented as full market coverage.
  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;
    lastCatalogAttemptRef.current = Date.now();
    // A cached listing is not a fresh exchange receipt: during each retry
    // the picker must not label an old Spot/perp identity as VERIFIED.
    setCatalogStatus("loading");
    setPerpOk(false);
    setSpotOk(false);
    setBinanceSpotOk(false);
    setBinanceUsdmOk(false);
    setCatalogSources(undefined);
    void fetchChartMarkets(controller.signal, {
      includeBinance: binanceDataApproved,
      onProgress(result) {
        if (!mounted) return;
        setMarkets(result.markets);
        setPerpOk(result.perpOk);
        setSpotOk(result.spotOk);
        setBinanceSpotOk(result.binanceSpotOk);
        setBinanceUsdmOk(result.binanceUsdmOk);
        setCatalogSources(result.sources);
      },
    }).then(result => {
      if (mounted) setCatalogStatus(result.coverageComplete ? "ready" : "degraded");
    }).catch(() => {
      if (mounted) setCatalogStatus("degraded");
    });
    return () => {
      mounted = false;
      controller.abort();
    };
  }, [catalogReload, binanceDataApproved]);
  useEffect(() => {
    // A "ready" catalog is a bounded exchange observation, not a permanent
    // assertion of currently listed coins. Retry partial metadata more slowly;
    // do not poll a hidden/offline browser tab.
    const delay = nextCatalogCheckDelay(catalogStatus, Date.now(), lastCatalogAttemptRef.current);
    if (delay === null) return;
    const timer = window.setTimeout(() => {
      if (document.visibilityState !== "hidden" && navigator.onLine)
        setCatalogReload(value => value + 1);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [catalogStatus, catalogReload]);
  useEffect(() => {
    // A resumed Android tab should revalidate the exchange rather than
    // leaving a failed source on screen until the next 60-second poll.
    // Throttle focus/online/visibility events so one unlock never floods
    // Hyperliquid with repeated market and candle requests.
    const onOffline = () => { connectivityLostRef.current = true; };
    const onResume = (event: Event) => {
      if (document.visibilityState === "hidden" || !navigator.onLine) return;
      const now = Date.now();
      const networkRestored = event.type === "online" && connectivityLostRef.current;
      if (!shouldPollAfterResume(now, lastResumePollRef.current, networkRestored)) return;
      connectivityLostRef.current = false;
      lastResumePollRef.current = now;
      setClock(now);
      setReload(value => value + 1);
      if (shouldRecheckCatalogAfterResume(
        catalogStatus, now, lastCatalogAttemptRef.current, networkRestored,
      )) setCatalogReload(value => value + 1);
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onResume);
    window.addEventListener("focus", onResume);
    document.addEventListener("visibilitychange", onResume);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onResume);
      window.removeEventListener("focus", onResume);
      document.removeEventListener("visibilitychange", onResume);
    };
  }, [catalogStatus]);
  const [eventStudy, setEventStudy] = useState<ChartEventStudy | null>(null);
  // A deliberate, one-shot Ask draft bound to the exact replayed market slice.
  // Drafting a question never sends it and never generates a model forecast.
  const [historicalAskSeed, setHistoricalAskSeed] = useState<{
    nonce: number; question: string; sliceKey: string;
  } | null>(null);
  const [playing, setPlaying] = useState(false),
    [replaySpeed, setReplaySpeed] = useState<1 | 2 | 4>(1),
    [timelineOpen, setTimelineOpen] = useState(false);
  const [tab, setTab] = useState<ContextTab>("overview"),
    [space, setSpace] = useState<ChartSpace>("charts");
  // One transaction arbitrates conflicting review overlays; closing a previous
  // overlay cannot close its successor. Legacy terminal keeps its existing rules.
  type Overlay = "asset"|"panel"|"more"|"quick"|"tools"|"chartMore"|"chartMode"|"timeframe";
  const [overlays,setOverlays]=useState<Record<Overlay,boolean>>({asset:false,panel:false,more:false,quick:false,tools:false,chartMore:false,chartMode:false,timeframe:false});
  const overlaySetters=useMemo(()=>{
    const setter=(key:Overlay)=>(value:boolean|((old:boolean)=>boolean))=>setOverlays(old=>{
      const next=typeof value==="function"?value(old[key]):value;
      if(!next||!designRecovery)return old[key]===next?old:{...old,[key]:next};
      return {asset:false,panel:false,more:false,quick:false,tools:false,chartMore:false,chartMode:false,timeframe:false,[key]:true};
    });
    return {asset:setter("asset"),panel:setter("panel"),more:setter("more"),quick:setter("quick"),tools:setter("tools"),chartMore:setter("chartMore"),chartMode:setter("chartMode"),timeframe:setter("timeframe")};
  },[designRecovery]);
  const {asset:assetOpen,panel:panelOpen,more:moreOpen,quick:quickOpen,tools:toolsExpanded,chartMore:chartMoreOpen,chartMode:chartModeOpen,timeframe:timeframeOpen}=overlays;
  const {asset:setAssetOpen,panel:setPanelOpen,more:setMoreOpen,quick:setQuickOpen,tools:setToolsExpanded,chartMore:setChartMoreOpen,chartMode:setChartModeOpen,timeframe:setTimeframeOpen}=overlaySetters;
  const settingsCategories=["appearance","scales","indicators","layers","drawings","layout","navigation","workspace","export"] as const;
  type SettingsCategory=(typeof settingsCategories)[number];
  const [settingsCategory,setSettingsCategory]=useState<SettingsCategory>("appearance");
  const [settingsDetail,setSettingsDetail]=useState(false);
  const [railExpanded,setRailExpanded]=useState(true);
  const [railPinned,setRailPinned]=useState(true);
  const [railHidden,setRailHidden]=useState(false);
  const [showPriceGrid,setShowPriceGrid]=useState(true);
  const [showTimeGrid,setShowTimeGrid]=useState(true);
  const chooseSettingsCategory=(category:SettingsCategory)=>{setSettingsCategory(category);setSettingsDetail(true);if(window.matchMedia("(max-width:900px)").matches)requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>("#v16-advanced-controls .vcd-settings-back")?.focus({preventScroll:true}));};
  const returnToSettingsCategories=()=>{setSettingsDetail(false);requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('[data-vcd-settings-tab="'+settingsCategory+'"]')?.focus({preventScroll:true}));};
  useEffect(()=>{
    if(!designRecovery)return;
    const media=window.matchMedia("(min-width:600px)");
    const update=()=>setRailExpanded(media.matches);
    update();media.addEventListener("change",update);
    return()=>media.removeEventListener("change",update);
  },[designRecovery]);
  const settingsNames:Record<SettingsCategory,readonly [string,string]>={appearance:["Внешний вид","Appearance"],scales:["Шкалы и сетка","Scales & Grid"],layout:["Компоновка","Layout"],indicators:["Индикаторы","Indicators"],layers:["Слои AutoCharts","AutoCharts Layers"],drawings:["Инструменты рисования","Drawing Tools"],navigation:["Навигация и жесты","Navigation & Gestures"],workspace:["Рабочая область","Workspace"],export:["Экспорт","Export"]};
  const [researchDock, setResearchDock] = useState<"ask"|"scenarios"|"memory"|null>(null),
    [focus, setFocusState] = useState(false);
  // Keep the synchronous intent separate from the asynchronous browser API.
  const focusIntent=useRef(false);
  const ownedFullscreen=useRef(false);
  const setFocus=useCallback((next:boolean)=>{focusIntent.current=next;setFocusState(next);},[]);
  useEffect(()=>{if(focus||replay||extendedResearch){setActiveWorkspacePane(0);setExpandedWorkspacePane(null);setWorkspaceCursorState(null);}},[focus,!!replay,extendedResearch]);
  const [decisionBeside, setDecisionBeside] = useState(false);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [analysisFullscreen, setAnalysisFullscreen] = useState(false);
  const [lensOpen, setLensOpen] = useState(false);
  const [lensExpanded, setLensExpanded] = useState(false);
  useEffect(()=>{if(designRecovery&&assetOpen){setLensOpen(false);setLensExpanded(false);setAnalysisFullscreen(false);}},[designRecovery,assetOpen]);
  const [noticeSession,setNoticeSession]=useState<{owner:string|null;items:ScenarioWatch[]}>({owner:memberOwnerId,items:[]});
  const watchNotice=noticeSession.owner===memberOwnerId?noticeSession.items:[];
  const setWatchNotice=useCallback((update:(items:ScenarioWatch[])=>ScenarioWatch[])=>{
    setNoticeSession(old=>({owner:memberOwnerId,items:update(old.owner===memberOwnerId?old.items:[])}));
  },[memberOwnerId]);
  useLayoutEffect(()=>{setNoticeSession(old=>old.owner===memberOwnerId?old:{owner:memberOwnerId,items:[]});},[memberOwnerId]);
  const [watchFocusNonce, setWatchFocusNonce] = useState(0);
  const [watchFollowRequest, setWatchFollowRequest] = useState<{
    nonce: number; scenario: ChartScenario;
  } | null>(null);
  const receiveWatchEvents = useCallback((confirmed: ScenarioWatch[]) => {
    setWatchNotice(previous => {
      const known = new Set(previous.map(watch => watch.id));
      const fresh = confirmed.filter(watch => !known.has(watch.id));
      return fresh.length ? [...previous, ...fresh] : previous;
    });
  }, [setWatchNotice]);
  // A visual preference only. Never coupled to the saved chart workspace,
  // drawings or replay state, so corrupt storage cannot reset user analysis.
  const [terminalTheme, setTerminalTheme] = useState<"dark" | "light">("dark");
  useEffect(() => {
    // The product-wide theme switch and the chart renderer must use the same
    // persisted preference. Never store a second contradictory theme.
    setTerminalTheme(readVetoAppearance());
    const onAppearance = (event: Event) => {
      const value = (event as CustomEvent<"dark"|"light">).detail;
      setTerminalTheme(value === "light" ? "light" : "dark");
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === VETO_APPEARANCE_STORAGE_KEY || event.key === null)
        setTerminalTheme(readVetoAppearance());
    };
    window.addEventListener("veto:appearance-change",onAppearance);
    window.addEventListener("storage",onStorage);
    return () => {
      window.removeEventListener("veto:appearance-change",onAppearance);
      window.removeEventListener("storage",onStorage);
    };
  }, []);
  const chooseTerminalTheme = (value:"dark"|"light") => {
    setTerminalTheme(value);
    setVetoAppearancePreference(value);
  };
  useEffect(() => {
    // Match browser/system toolbar to the chosen surface on Android/WebView.
    // Restore prior document settings when this route is unmounted.
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const previousMeta = meta?.getAttribute("content");
    const previousColorScheme = document.documentElement.style.colorScheme;
    const previousBodyBackground = document.body.style.backgroundColor;
    const previousHtmlBackground = document.documentElement.style.backgroundColor;
    if (meta) meta.setAttribute("content", terminalTheme === "light" ? "#ffffff" : "#000000");
    document.documentElement.style.colorScheme = terminalTheme;
    document.body.style.backgroundColor = terminalTheme === "light" ? "#ffffff" : "#000000";
    document.documentElement.style.backgroundColor = terminalTheme === "light" ? "#ffffff" : "#000000";
    return () => {
      if (meta && previousMeta !== null && previousMeta !== undefined)
        meta.setAttribute("content", previousMeta);
      document.documentElement.style.colorScheme = previousColorScheme;
      document.body.style.backgroundColor = previousBodyBackground;
      document.documentElement.style.backgroundColor = previousHtmlBackground;
    };
  }, [terminalTheme]);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const exitOwnedFullscreen=useCallback(()=>{
    if(workspaceRef.current&&document.fullscreenElement===workspaceRef.current)
      void document.exitFullscreen().catch(()=>{});
  },[]);
  // Every route out of chart focus (including navigation and Replay) must
  // release only our own native fullscreen, never another component's.
  useEffect(()=>{if(!focus)exitOwnedFullscreen();},[focus,exitOwnedFullscreen]);
  useEffect(()=>{
    const root=workspaceRef.current;
    return()=>{if(root&&document.fullscreenElement===root)void document.exitFullscreen().catch(()=>{});};
  },[]);
  // The Android keyboard can shrink the visual viewport without changing
  // the layout viewport. Bound auxiliary surfaces, never resize the plot.
  useEffect(()=>{
    if(!designRecovery)return;
    const root=workspaceRef.current,visual=window.visualViewport;
    if(!root)return;
    let frame=0;
    const sync=()=>{
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        const top=Math.max(0,visual?.offsetTop??0);
        const height=visual?.height??window.innerHeight;
        root.style.setProperty("--vcd-visual-height",Math.max(0,height)+"px");
        root.style.setProperty("--vcd-visual-top",top+"px");
        root.style.setProperty("--vcd-visual-inset",Math.max(0,window.innerHeight-top-height)+"px");
      });
    };
    sync();visual?.addEventListener("resize",sync);visual?.addEventListener("scroll",sync);window.addEventListener("resize",sync);
    return()=>{cancelAnimationFrame(frame);visual?.removeEventListener("resize",sync);visual?.removeEventListener("scroll",sync);window.removeEventListener("resize",sync);for(const key of ["--vcd-visual-height","--vcd-visual-top","--vcd-visual-inset"])root.style.removeProperty(key);};
  },[designRecovery]);
  const inspectorToggleRef = useRef<HTMLButtonElement>(null);
  const moreTriggerRef = useRef<HTMLButtonElement>(null);
  const morePanelRef = useRef<HTMLDivElement>(null);
  const lensTriggerRef = useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(!designRecovery||!toolsExpanded)return;
    const trigger=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const panel=document.getElementById("v16-advanced-controls");
    const frame=requestAnimationFrame(()=>panel?.querySelector<HTMLButtonElement>(".vcd-tools-heading button")?.focus({preventScroll:true}));
    return()=>{cancelAnimationFrame(frame);if(trigger?.isConnected&&(document.activeElement===document.body||panel?.contains(document.activeElement)))trigger.focus({preventScroll:true});};
  },[designRecovery,toolsExpanded]);
  useEffect(() => {
    if (!moreOpen) return;
    // The popup precedes the dock in document order; move keyboard focus
    // into the first real action instead of leaving Tab stranded at the dock.
    morePanelRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")
      ?.focus({ preventScroll: true });
  }, [moreOpen]);
  useEffect(() => {
    const onShortcut = (event: globalThis.KeyboardEvent) => {
      if(extendedResearch)return;
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey &&
          event.key.toLowerCase() === "k") {
        event.preventDefault();
        setQuickOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, [extendedResearch]);
  useEffect(() => {
    if (!lensOpen) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      setLensOpen(false);
      setLensExpanded(false);
      lensTriggerRef.current?.focus({preventScroll:true});
    };
    document.addEventListener("keydown",onEscape);
    return () => document.removeEventListener("keydown",onEscape);
  },[lensOpen]);
  const closePanel = useCallback(() => {
    setAnalysisFullscreen(false);
    setPanelOpen(false);
    setInspectorCollapsed(true);
    if(designRecovery){setDesignSection("chart");setDesignDesktop(null);setLensOpen(false);setLensExpanded(false);}
    if (window.matchMedia("(min-width:901px)").matches) inspectorToggleRef.current?.focus({preventScroll: true});
  }, [designRecovery]);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if(focusIntent.current){event.preventDefault();setFocus(false);exitOwnedFullscreen();return;}
      if(designRecovery&&(assetOpen||timeframeOpen||chartModeOpen||chartMoreOpen))return; // active picker owns Escape and focus restoration
      if(designRecovery&&extendedResearch&&toolsExpanded)return; // native research settings dialog owns Escape
      if(designRecovery&&toolsExpanded){event.preventDefault();if(settingsDetail&&window.matchMedia("(max-width:900px)").matches){returnToSettingsCategories();return;}setToolsExpanded(false);requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('[data-vcd-market] button[aria-controls="v16-advanced-controls"]')?.focus({preventScroll:true}));return;}
      if(designRecovery&&(quickOpen||lensOpen))return; // active command palette or lens owns Escape
      if(moreOpen){event.preventDefault();setMoreOpen(false);requestAnimationFrame(()=>{const trigger=document.querySelector<HTMLButtonElement>('[data-vcd-more-directory]');if(trigger?.getClientRects().length)trigger.focus({preventScroll:true});else moreTriggerRef.current?.focus({preventScroll:true});});return;}
      // Escape closes the active professional section, not the drawing rail.
      // Do not mutate the market, viewport, saved drawings or Replay.
      if(designRecovery&&!extendedResearch&&!analysisFullscreen&&(designSection!=="chart"||designDesktop!==null||(panelOpen&&window.matchMedia("(max-width:900px)").matches))){
        event.preventDefault();
        const section=designDesktop??designSection;
        closePanel();setTimelineOpen(false);setHelixPanelOpen(false);setHelixMarker(null);setPositionPlanKey(null);
        requestAnimationFrame(()=>{
          const mobileChart=workspaceRef.current?.querySelector<HTMLButtonElement>('.vcd-mobile-dock button[data-vcd-section="chart"]');
          const desktopTrigger=workspaceRef.current?.querySelector<HTMLButtonElement>('[data-terminal-open="'+section+'"]');
          if(mobileChart?.getClientRects().length)mobileChart.focus({preventScroll:true});
          else if(desktopTrigger?.getClientRects().length)desktopTrigger.focus({preventScroll:true});
        });
        return;
      }
      if(designRecovery&&!railHidden&&railExpanded&&window.matchMedia("(max-width:599px)").matches){event.preventDefault();setRailExpanded(false);return;}
      setAnalysisFullscreen(false);
      setFocus(false);
      setMoreOpen(false);
    };
    const fullscreen = () => {
      const own=!!workspaceRef.current&&document.fullscreenElement===workspaceRef.current;
      const wasOwned=ownedFullscreen.current;
      ownedFullscreen.current=own;
      if(own&&!focusIntent.current){exitOwnedFullscreen();return;}
      if(wasOwned&&!own)setFocus(false);
      // Unrelated fullscreen events must not close mobile in-app focus.
    };
    document.addEventListener("keydown", escape);
    document.addEventListener("fullscreenchange", fullscreen);
    return () => {
      document.removeEventListener("keydown", escape);
      document.removeEventListener("fullscreenchange", fullscreen);
    };
  }, [moreOpen,designRecovery,toolsExpanded,panelOpen,analysisFullscreen,assetOpen,timeframeOpen,chartModeOpen,chartMoreOpen,settingsDetail,settingsCategory,railExpanded,railHidden,extendedResearch,closePanel,quickOpen,lensOpen,designSection,designDesktop,setFocus,exitOwnedFullscreen]);
  const toggleFocus = async () => {
    if (focusIntent.current) {
      setFocus(false);
      exitOwnedFullscreen();
    } else {
      // Focus owns the chart, not a previously selected auxiliary surface.
      if(designRecovery&&!extendedResearch){
        setToolsExpanded(false);setChartModeOpen(false);setChartMoreOpen(false);
        setLensOpen(false);setQuickOpen(false);
      }
      setFocus(true);
      if (!designRecovery) setPanelOpen(false);
      setAnalysisFullscreen(false);
      // The CSS focus view stays active when native fullscreen is unavailable.
      if (!document.fullscreenEnabled) return;
      try {
        await workspaceRef.current?.requestFullscreen?.();
        if(!focusIntent.current)exitOwnedFullscreen();
      } catch {
        /* in-app focus */
      }
    }
  };
  const [layout, setLayout] = useState("rail");
  const [selectedScenario, setSelectedScenario] = useState<SelectedChartScenario | null>(null);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!copyMessage) return;
    const timer = window.setTimeout(() => setCopyMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [copyMessage]);
  const drawingsMenuRef = useRef<HTMLDetailsElement>(null);
  const dockTouch = useRef<string | null>(null);
  const dockGesture = useRef<{ name: string; x: number; y: number } | null>(null);
  const [magnet, setMagnet] = useState(false);
  const [helixPanelOpen, setHelixPanelOpen] = useState(false);
  const [helixMarker, setHelixMarker] = useState<ChartHelixMarker | null>(null);
  const helixDecisionRef = useRef<HTMLDivElement>(null);
  const [positionPlan, setPositionPlan] = useState<{ key: string; prices: ChartPlanPrices } | null>(null);
  const [suggestedPlan, setSuggestedPlan] = useState<{ key: string; revision: number; side: "LONG" | "SHORT" } | null>(null);
  const [positionPlanKey, setPositionPlanKey] = useState<string | null>(null);
  const [drawingTool, setDrawingTool] = useState<DrawingTool>("cursor");
  const [histories, setHistories] = useState<DrawingHistories>({});
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null),
    [editPrices, setEditPrices] = useState<string[]>([]);
  const [drawingEditorExpanded,setDrawingEditorExpanded]=useState(false);
  useEffect(()=>setDrawingEditorExpanded(false),[selectedDrawingId]);
  const [storageReady, setStorageReady] = useState(false),
    [storageError, setStorageError] = useState(false);
  const workspaceStoredRef=useRef<string|null|undefined>(undefined);
  const key = symbol + ":" + interval,
    view = views[key] ?? initialView(defaultCount, designRecovery ? 0.04 : 0.22),
    history = histories[key] ?? emptyDrawingHistory();
  const extendedKey=extendedResearch===null?null:symbol+":"+extendedResearch;
  const extendedView=extendedKey===null?null:views[extendedKey]??{...initialView(defaultCount, designRecovery ? 0.04 : 0.22),...inheritedChartPresentation(view)};
  const planPrices = positionPlan?.key === key ? positionPlan.prices : { entry: "", stop: "", target: "" };
  const planEditing = positionPlanKey === key;
  const setPlanPrice = useCallback((level: ChartPlanLevel, price: string) => {
    setPositionPlan(current => ({
      key,
      prices: { ...(current?.key === key ? current.prices : { entry: "", stop: "", target: "" }), [level]: price },
    }));
  }, [key]);
  const changeDrawingHistory = useCallback(
    (update: (current: DrawingHistory) => DrawingHistory) =>
      setHistories((current) => {
        const next=updateMarketDrawingHistory(current,key,update);
        return next===current||isSupportedManualDrawingStore(flattenDrawingHistories(next))?next:current;
      }),
    [key],
  );
  const setView = useCallback(
    (patch: Partial<View>) =>
      setViews((old) => ({
        ...old,
        [key]: { ...(old[key] ?? initialView(defaultCount, designRecovery ? 0.04 : 0.22)), ...patch },
      })),
    [key, defaultCount, designRecovery],
  );
  const onViewport = useCallback((viewport: ChartViewport) => {
    // Touch sensors emit redundant pinch/pan frames. Avoid invalidating the
    // entire chart tree when the confirmed viewport has not moved a pixel.
    setViews((old) => {
      const current=old[key]??initialView(defaultCount, designRecovery ? 0.04 : 0.22);
      if(sameChartViewport(current.viewport,viewport))return old;
      return {...old,[key]:{...current,viewport}};
    });
  },[key,defaultCount,designRecovery]);

  useEffect(() => {
    setDefaultCount(designRecovery?(window.innerWidth<600?28:window.innerWidth<=900?48:76):(window.matchMedia("(max-width:700px)").matches?40:120));
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(DRAWING_KEY) ?? "[]");
      // Unknown/legacy entries must remain recoverable in localStorage. An
      // automatic filter + write would silently delete them on first mount.
      if (!isSupportedManualDrawingStore(stored)) throw new Error("UNSUPPORTED_DRAWING_STORE");
      setHistories(restoreDrawingHistories(stored));
      const workspaceRaw=localStorage.getItem(WORKSPACE_KEY);
      const saved: unknown = JSON.parse(workspaceRaw ?? "null");
      if (saved && typeof saved === "object") {
        const item = saved as { symbol?: unknown; interval?: unknown; views?: unknown };
        if (isChartMarketCoin(item.symbol)) setSymbol(item.symbol);
        if (INTERVALS.includes(item.interval as AutoChartInterval))
          setIntervalValue(item.interval as AutoChartInterval);
        if (item.views && typeof item.views === "object") {
          const validated: Record<string, View> = {};
          for (const [name, value] of Object.entries(item.views)) {
            if (
              !(() => {
                const separator = name.lastIndexOf(":");
                return separator > 0 &&
                  isChartMarketCoin(name.slice(0, separator)) &&
                  (INTERVALS.includes(name.slice(separator + 1) as AutoChartInterval) ||
                    (professionalPreview && WORKSPACE_INTERVALS.includes(name.slice(separator + 1) as WorkspaceInterval)));
              })() ||
              !value ||
              typeof value !== "object"
            )
              continue;
            const v = value as View;
            if (
              !["clean", "intelligence", "scenarios", "forensic"].includes(v.mode) ||
              !Array.isArray(v.layers) ||
              !v.viewport ||
              !Number.isFinite(v.viewport.count)
            )
              continue;
            validated[name] = {
              mode: v.mode,
              layers: v.layers.filter((l) =>
                ["levels", "ema", "fibonacci", "pivots", "trendlines", "structure"].includes(l),
              ),
              studies: readChartStudies(v.studies),
              ...(professionalPreview && (v.researchRenderer==="svg"||v.researchRenderer==="canvas") ? {researchRenderer:v.researchRenderer}:{}),
              selectedId: typeof v.selectedId === "string" ? v.selectedId : null,
              viewport: {
                count: Math.max(20, Math.min(240, v.viewport.count)),
                endTime: Number.isFinite(v.viewport.endTime) ? v.viewport.endTime : null,
                futureBars: Number.isFinite(v.viewport.futureBars)
                  ? Math.max(0, Math.min(48, Math.round(v.viewport.futureBars!)))
                  : 0, // Missing futureBars is the canonical zero-margin viewport.
              },
            };
          }
          setViews(validated);
        }
      } else if (window.matchMedia("(max-width: 700px)").matches)
        setViews({ "BTC:4h": { ...initialView(designRecovery ? 28 : 40, designRecovery ? 0.04 : 0.22) } });
      workspaceStoredRef.current=workspaceRaw;
    } catch {
      workspaceStoredRef.current=undefined;
      setStorageError(true);
    }
    setStorageReady(true);
    const variant = new URLSearchParams(window.location.search).get("layout");
    if (["rail", "dock", "minimal"].includes(variant ?? "")) setLayout(variant!);
    setClock(Date.now());
    const timer = window.setInterval(() => setClock(Date.now()), 15_000);
    return () => window.clearInterval(timer);
    // Initial hydration only; the provider retains the chosen locale afterward.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const restoreDrawings = (event: StorageEvent) => {
      if (event.key !== DRAWING_KEY || !event.newValue) return;
      try {
        const stored: unknown = JSON.parse(event.newValue);
        if (!isSupportedManualDrawingStore(stored)) throw new Error("UNSUPPORTED_DRAWING_STORE");
        setHistories(restoreDrawingHistories(stored));
      } catch {
        setStorageError(true);
      }
    };
    window.addEventListener("storage", restoreDrawings);
    return () => window.removeEventListener("storage", restoreDrawings);
  }, []);
  // A viewport gesture must never serialize the entire manual drawing
  // ledger. Persist drawings only after an actual drawing change.
  useEffect(() => {
    if (!storageReady || storageError) return;
    try {
      const serialized=JSON.stringify(flattenDrawingHistories(histories));
      localStorage.setItem(DRAWING_KEY,serialized);
      if(localStorage.getItem(DRAWING_KEY)!==serialized)throw new Error("DRAWING_STORE_READBACK_FAILED");
    } catch {
      setStorageError(true);
    }
  }, [storageReady, storageError, histories]);

  const pendingWorkspaceRef=useRef<string|null>(null);
  const workspaceTimerRef=useRef<number|null>(null);
  const flushWorkspace=useCallback(()=>{
    if(workspaceTimerRef.current!=null){
      window.clearTimeout(workspaceTimerRef.current);
      workspaceTimerRef.current=null;
    }
    const payload=pendingWorkspaceRef.current;
    pendingWorkspaceRef.current=null;
    if(payload==null)return;
    try{
      const baseline=workspaceStoredRef.current;
      if(baseline===undefined||localStorage.getItem(WORKSPACE_KEY)!==baseline)throw new Error("WORKSPACE_STORE_CONFLICT");
      localStorage.setItem(WORKSPACE_KEY,payload);
      if(localStorage.getItem(WORKSPACE_KEY)!==payload)throw new Error("WORKSPACE_STORE_READBACK_FAILED");
      workspaceStoredRef.current=payload;
    }catch{
      workspaceStoredRef.current=undefined;
      setStorageError(true);
    }
  },[]);
  useEffect(()=>{
    // A failed hydration is NOT permission to overwrite the user's saved data
    // with the empty React default. Preserve the raw bytes for recovery.
    if(!storageReady||storageError){
      pendingWorkspaceRef.current=null;
      if(workspaceTimerRef.current!=null){
        window.clearTimeout(workspaceTimerRef.current);
        workspaceTimerRef.current=null;
      }
      return;
    }
    try{
      pendingWorkspaceRef.current=JSON.stringify({symbol,interval,views});
    }catch{setStorageError(true);return;}
    if(workspaceTimerRef.current!=null)
      window.clearTimeout(workspaceTimerRef.current);
    // Android dragging can emit dozens of pan/zoom updates per second.
    // One bounded asynchronous write per settled gesture avoids blocking
    // the main rendering thread with repeated JSON serialization.
    workspaceTimerRef.current=window.setTimeout(()=>flushWorkspace(),220);
    return()=>{
      if(workspaceTimerRef.current!=null){
        window.clearTimeout(workspaceTimerRef.current);
        workspaceTimerRef.current=null;
      }
    };
  },[storageReady,storageError,symbol,interval,views,flushWorkspace]);
  useEffect(()=>{
    const onHidden=()=>{if(document.visibilityState==="hidden")flushWorkspace();};
    window.addEventListener("pagehide",flushWorkspace);
    document.addEventListener("visibilitychange",onHidden);
    return()=>{
      window.removeEventListener("pagehide",flushWorkspace);
      document.removeEventListener("visibilitychange",onHidden);
      flushWorkspace();
    };
  },[flushWorkspace]);
  useEffect(() => {
    // A watchlist link is only a request. Never display an unverified ticker
    // as a live instrument, including when the exchange catalog is offline.
    if (!storageReady || !requestedSavedMarket) return;
    const verified=verifyRequestedChartMarket(requestedSavedMarket,markets,perpOk,spotOk,binanceSpotOk,binanceUsdmOk);
    if(!verified && catalogStatus==="loading") return;
    if(verified){
      setSymbol(verified);
      if(requestedSavedInterval)setIntervalValue(requestedSavedInterval);
      if (requestedClose !== null) setLinkedReplayClose(requestedClose);
      // The comparison is implemented in the native Hyperliquid inspector.
      // Venue-specific research has its own layout and keeps the chart open.
      if(requestedComparison&&!verified.includes(":")){
        setSpace("research");
        setPanelOpen(true);
        setInspectorCollapsed(false);
      }
      setSavedMarketLinkError(false);
    }else{
      setSavedMarketLinkError(true);
    }
    setRequestedSavedMarket(null);
    setRequestedClose(null);
  },[storageReady,requestedSavedMarket,requestedSavedInterval,requestedComparison,requestedClose,
    catalogStatus,markets,perpOk,spotOk,binanceSpotOk,binanceUsdmOk]);
  const requestRestRecovery = useRef<(() => void) | null>(null);
  const candleReconciliation = useRef<{ key: string; rows: readonly Candle[] } | null>(null);
  const onSocketRecovery = useCallback(() => requestRestRecovery.current?.(), []);
  useEffect(() => {
    // Wait for the catalog decision before polling the restored/default chart.
    if (requestedSavedMarket||extendedResearch!==null) return;
    let cancelled = false,
      busy = false;
    let confirmed: readonly Candle[] = candleReconciliation.current?.key === key
      ? candleReconciliation.current.rows : [];
    let proposed = new Map<number, Candle>();
    let recoverAfterRequest = false;
    let backoffUntil = 0;
    let controller: AbortController | null = null;
    let timer: number | undefined;
    const run = async () => {
      if (cancelled || busy) return;
      if (document.visibilityState === "hidden" || !navigator.onLine) {
        timer = window.setTimeout(() => void run(), 60_000);
        return;
      }
      busy = true;
      // Freeze the source observation boundary BEFORE asking the provider.
      // A request crossing a candle close must not promote a still-forming
      // snapshot to a final bar merely because response.json() finished later.
      const requestStartedAt = Date.now();
      // Keep the timeout tied to THIS request. A late timer must never
      // abort the next poll, and a transport that resolves after abort must
      // not turn an expired request into a successful source receipt.
      const requestController = new AbortController();
      controller = requestController;
      // Abort alone is not a deadline: a transport can ignore AbortSignal
      // and leave the poll permanently busy. Race it against an explicit
      // rejection so the UI fails closed and the next refresh can retry.
      let timeout: number | undefined;
      const deadline = new Promise<never>((_, reject) => {
        timeout = window.setTimeout(() => {
          requestController.abort();
          reject(new Error("CHART_SOURCE_TIMEOUT"));
        }, 15_000);
      });
      let lastCloseTime: number | null = null;
      let failed = false;
      try {
        const rows = await Promise.race([
          fetchCandles(symbol, interval, 240, requestController.signal),
          deadline,
        ]);
        // Some transports or response.json() paths may finish after abort.
        // Treat that result as a failed poll, not fresh verified market data.
        if (requestController.signal.aborted) throw new Error("CHART_SOURCE_TIMEOUT");
        // The provider snapshot was requested at requestStartedAt. Use the
        // request boundary because closedAutoChartCandles compares closeTime
        // strictly before that instant. A bar closing in flight stays separate.
        const observedClosedRows = professionalPreview
          ?closedNativeFixedCandles(rows.filter(row=>row.openTime<=requestStartedAt),candleVenue,interval,requestStartedAt)
          :closedAutoChartCandles(rows, interval, requestStartedAt);
        lastCloseTime = observedClosedRows.at(-1)?.closeTime ?? null;
        const latest = rows.at(-1);
        const openSnapshot = latest && latest.openTime <= requestStartedAt &&
          latest.closeTime >= requestStartedAt ? latest : null;
        if (!cancelled) {
          const now = Date.now();
          const merged = reconcileClosedCandles(confirmed, observedClosedRows, proposed, interval);
          confirmed = merged.rows;
          proposed = merged.pending;
          if (merged.accepted) candleReconciliation.current = { key, rows: confirmed };
          failed = !merged.accepted;
          setSource(old => ({
            key,
            rows: merged.accepted ? [...merged.rows] : old.key === key ? old.rows : [],
            openSnapshot: merged.accepted ? openSnapshot : old.key === key ? old.openSnapshot : null,
            fetchedAt: merged.accepted ? now : old.key === key ? old.fetchedAt : 0,
            pending: false,
            failed: !merged.accepted,
          }));
          setClock(now);
        }
      } catch (error) {
        failed = true;
        proposed.clear();
        const upstreamCode = error instanceof Error ? error.message.match(/(?:HTTP_|info )(429|451)$/)?.[1] : undefined;
        if (upstreamCode) backoffUntil = Date.now() + (upstreamCode === "429" ? 120_000 : 300_000);
        if (!cancelled)
          setSource((old) => ({
            key,
            rows: old.key === key ? old.rows : [],
            openSnapshot: old.key === key ? old.openSnapshot : null,
            fetchedAt: old.key === key ? old.fetchedAt : 0,
            pending: false,
            failed: true,
          }));
      } finally {
        if (timeout !== undefined) window.clearTimeout(timeout);
        busy = false;
        if (!cancelled) {
          const now = Date.now();
          const delay = recoverAfterRequest ? 0 : nextChartCandlePollDelay(interval, now, lastCloseTime, failed);
          recoverAfterRequest = false;
          timer = window.setTimeout(() => void run(), Math.max(delay, backoffUntil - now));
        }
      }
    };
    // A same-market manual retry must enter a visible, non-actionable loading
    // state. Preserve previously observed bars for context, but do not present
    // their old receipt as fresh verified evidence until this fetch succeeds.
    setSource((old) =>
      old.key === key
        ? { ...old, pending: true, failed: false }
        : { ...EMPTY, key },
    );
    // A saved Binance ticker is a preference, not verified until its own
    // source catalog succeeds; avoid making an unsupported source request.
    if (binanceSelected && !selectedIdentityReady) {
      const pending = selectedBinanceCatalogStatus === "loading";
      setSource({ ...EMPTY, key, pending, failed: !pending });
      return;
    }
    const recover = () => {
      if (cancelled || document.hidden || !navigator.onLine || Date.now() < backoffUntil) return;
      if (busy) {
        recoverAfterRequest = true;
        return;
      }
      if (timer !== undefined) window.clearTimeout(timer);
      void run();
    };
    requestRestRecovery.current = recover;
    window.addEventListener("online", recover);
    document.addEventListener("visibilitychange", recover);
    void run();
    return () => {
      cancelled = true;
      requestRestRecovery.current = null;
      window.removeEventListener("online", recover);
      document.removeEventListener("visibilitychange", recover);
      controller?.abort();
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [key, symbol, interval, reload, binanceSelected, selectedIdentityReady, selectedBinanceCatalogStatus, requestedSavedMarket,professionalPreview,candleVenue,extendedResearch]);
  const current = source.key === key ? source : EMPTY;
  const liveMid = useChartMidQuote(symbol, !extendedResearch && !replay && selectedIdentityReady && !binanceSelected);
  const { candle: openCandle, phase: candleStreamPhase } = useChartOpenCandle(
    symbol, interval, !extendedResearch && !replay && selectedIdentityReady,
    current.openSnapshot, current.fetchedAt, clock, onSocketRecovery,
  );
  const closed = useMemo(
    () => professionalPreview?closedNativeFixedCandles(current.rows,candleVenue,interval,current.fetchedAt):closedAutoChartCandles(current.rows, interval, current.fetchedAt),
    [current.rows, current.fetchedAt, interval,professionalPreview,candleVenue],
  );
  // A historical session must remain physically frozen across the 15-second
  // wall clock tick and 60-second live source refresh. Only a replay cursor
  // change, its frozen source or a market/timeframe switch can recompute it.
  // The live workspace still expires stale candles against the actual clock.
  const frozenRows = replay?.rows ?? null;
  const frozenIndex = replay?.index ?? null;
  const frozenFetchedAt = replay?.fetchedAt ?? null;
  const liveRows = replay ? null : closed;
  const liveClock = replay ? null : clock;
  const liveFetchedAt = replay ? null : current.fetchedAt;
  const historical = useMemo(
    () => frozenRows&&frozenIndex!==null&&frozenFetchedAt!==null
      ?buildNativeFixedReplayWindow(frozenRows,frozenIndex,frozenFetchedAt,
        candleVenue,interval)
      :buildChartReplayWindow(liveRows??[],null,liveClock||liveFetchedAt||0),
    [frozenRows, frozenIndex, frozenFetchedAt, liveRows, liveClock, liveFetchedAt,candleVenue,interval],
  );
  // A recent HTTP reply can still lack the latest settled exchange bar.
  // Replay uses its own frozen observation boundary.
  const liveSourceUntrusted = !replay &&
    (current.failed || current.pending || !isChartSourceFetchRecent(current.fetchedAt, clock) ||
      !isChartCloseCurrent(closed.at(-1)?.closeTime ?? null, interval, clock) ||
      (binanceSelected && !selectedIdentityReady));
  const result: AutoChartResult = useMemo(() => {
    const analysis = professionalPreview?analyzeNativeFixedChart(historical.candles,candleVenue,interval,historical.asOf):analyzeAutoChart(historical.candles, interval, historical.asOf);
    return liveSourceUntrusted
      ? { ...analysis, status: analysis.rows.length ? "STALE" : "INSUFFICIENT" }
      : analysis;
  }, [historical, interval, liveSourceUntrusted,professionalPreview,candleVenue]);
  const structure = useMemo(() => analyzeChartStructure(result), [result]);
  const asOf = result.lastCloseTime == null ? historical.asOf : result.lastCloseTime + 1;
  const candleSource = binanceSelected ? "Binance/klines" as const : "Hyperliquid/candleSnapshot" as const;
  const objects = useMemo(
    () => buildChartIntelligence(result, structure, symbol, interval, asOf, candleSource),
    [result, structure, symbol, interval, asOf, candleSource],
  );
  // The comparison is explicitly retrospective: each fixed checkpoint is
  // analyzed from its own candle prefix, independent of the active cursor.
  const comparison = useMemo(
    () =>
      eventStudy && frozenRows && frozenFetchedAt != null
        ? compareChartEventStudy(eventStudy, frozenRows, frozenFetchedAt, symbol, interval)
        : null,
    [eventStudy, frozenRows, frozenFetchedAt, symbol, interval],
  );
  // A successful exchange catalog and current closed-candle receipt enable
  // technical research on every venue; execution privileges stay separate.
  const marketCapabilities=chartVenueCapabilities({
    symbol,verifiedMarket:selectedIdentityReady,result,objects,requestedSource:candleSource,
  });
  const selected = useMemo(()=>resolveV60Selection(objects,view,chartObjectLayer),[objects,view.mode,view.layers,view.selectedId]);
  const selectedExplanation = selected ? describeChartObject(selected, ru) : null;
  // A settled replacement snapshot may invalidate a stored ID. Do not
  // resurrect it on a later refresh, or clear it during an initial load.
  useEffect(()=>{
    if(result.status==="READY"&&view.selectedId&&!selected){setView({selectedId:null});setLensOpen(false);setLensExpanded(false);}
  },[result.status,view.selectedId,selected,setView]);
  const displayedWindow = chartWindow(result.rows, view.viewport);
  const nativePrimaryActive=primaryCanvasCandidateAllowed({professional:professionalPreview,native:nativePreview,requested:nativePrimaryRequested,ready:result.status==="READY",hasVisibleBars:displayedWindow.rows.length>0,verifiedMarket:selectedIdentityReady,sourceTrusted:!liveSourceUntrusted,focused:focus,perfProbe});
  const restoreSvg=()=>{setNativePrimaryRequested(false);setNativePrimaryError(true);};
  const v104PlotVisibility = v104ScenarioPlotVisibility(displayedWindow.end, result.rows.length, result.status === "READY");
  const context: ChartContext = {
    symbol,
    interval,
    asOf,
    result,
    structure,
    objects,
    replaying: !!replay,
    selectedObjectId: selected?.id ?? null,
    visibleWindow: {
      firstCloseTime: displayedWindow.rows[0]?.closeTime ?? null,
      lastCloseTime: displayedWindow.rows.at(-1)?.closeTime ?? null,
      bars: displayedWindow.rows.length,
      futureBars: chartFutureBars(view.viewport, result.rows),
    },
    activeScenarioId: null,
  };
  // The owning workspace retires a Time Capsule Ask seed as soon as its exact
  // historical candle prefix changes. Without this, scrubbing away and back
  // could resurrect a question originally meant for a different moment.
  const activeChartSliceKey = useMemo(()=>chartSliceKey(context),[symbol,interval,asOf,result,!!replay]);
  const copilotReview = standaloneReview && import.meta.env["VITE_VETO_COPILOT_REVIEW"] === "true" && !extendedResearch && workspace.size === 1 && !researchOnlySelected;
  const rangeScope=selectedIdentityReady&&!liveSourceUntrusted&&result.status==="READY"&&!extendedResearch&&!researchOnlySelected&&workspace.size===1&&requestedClose===null&&linkedReplayClose===null&&!linkedReplayError&&!savedMarketLinkError
    ?JSON.stringify([memberOwnerId,activeChartSliceKey,candleSource]):null;
  const copilotPointAvailable = copilotReview && !liveSourceUntrusted && (!nativePrimaryActive||!!rangeScope&&(!!replay||!current.pending&&!current.failed)&&drawingTool==="cursor") &&
    projectCopilotContext(context,selectedVerifiedMarket??null,candleSource,null,activeChartSliceKey).status==="READY_LOCAL";
  const [rangeSelection,setRangeSelection]=useState<RangeSelection|null>(null);
  const selectedRange=activeRange(rangeSelection,rangeScope);
  const [localPin,setLocalPin]=useState<{scope:string;time:number}|null>(null);
  const reportPinnedBar=useCallback((time:number|null)=>{
    setLocalPin(rangeScope&&time?{scope:rangeScope,time}:null);
  },[rangeScope]);
  const localPoint=localPin&&localPin.scope===rangeScope&&displayedWindow.rows.some(bar=>bar.closeTime===localPin.time)?localPin.time:null;
  const [rangeAsk,setRangeAsk]=useState<RangeSelection|null>(null);
  const rangeReport=useMemo(()=>rangeAsk&&selectedRange&&rangeAsk===selectedRange?analyzeSelectedRange(result.rows,rangeAsk,rangeScope,asOf,nativeCandleSpan(candleVenue,interval)):null,[rangeAsk,selectedRange,result.rows,rangeScope,asOf,candleVenue,interval]);
  const [evidenceNavigation,setEvidenceNavigation]=useState<RangeEvidenceRequest|null>(null);
  const evidenceNavigationNonce=useRef(0);
  const [evidenceNavigationNotice,setEvidenceNavigationNotice]=useState<{scope:string;failed:boolean}|null>(null);
  const consumeEvidenceNavigation=(nonce:number,applied:boolean)=>{
    setEvidenceNavigation(old=>old?.nonce===nonce?null:old);
    if(!applied&&evidenceNavigation?.nonce===nonce&&rangeScope)setEvidenceNavigationNotice({scope:rangeScope,failed:true});
  };
  useLayoutEffect(()=>{
    pickRange(null);
    setRangeSelection(old=>activeRange(old,rangeScope));
    setRangeAsk(old=>activeRange(old,rangeScope));
    setEvidenceNavigation(old=>old?.scope===rangeScope?old:null);
    setEvidenceNavigationNotice(old=>old?.scope===rangeScope?old:null);
  },[rangeScope]);
  function navigateRangeEvidence(scope:string,bar:ExactCandleEvidence):boolean{
    if(scope!==rangeScope||!panelOpen||tab!=="ask"||space!=="charts"||drawingTool!=="cursor"||(!replay&&(current.pending||current.failed)))return false;
    const plan=planRangeEvidenceNavigation(result.rows,displayedWindow.rows,view.viewport,rangeReport,rangeScope,bar,asOf,nativeCandleSpan(candleVenue,interval),++evidenceNavigationNonce.current);
    if(!plan)return false;
    setEvidenceNavigationNotice(null);
    setEvidenceNavigation(plan.request);
    if(plan.viewport!==view.viewport)onViewport(plan.viewport);
    closePanel();
    setLensOpen(false);setLensExpanded(false);
    return true;
  }
  function selectRangeBoundary(closeTime:number){
    if(!rangeScope)return;
    if(selectedRange&&selectedRange.last===null&&selectedRange.first!==closeTime)pickRange(null);
    setRangeSelection(old=>markRangeBoundary(old,rangeScope,displayedWindow.rows,closeTime));
    setRangeAsk(null);
  }
  function clearRange(){setRangeSelection(null);setRangeAsk(null);}
  function askRange(){
    if(!selectedRange||selectedRange.last===null||!rangeScope)return;
    setRangeAsk(selectedRange);setPointAsk(null);setHistoricalAskSeed(null);openTab("ask");
  }
  const [pointAsk,setPointAsk]=useState<CopilotPoint|null>(null);
  const pointNonce=useRef(0);
  const activePoint=currentCopilotPoint(pointAsk,copilotPointAvailable,activeChartSliceKey,context.selectedObjectId,displayedWindow.rows);
  // Keep an invalidated point visibly unavailable until the user selects a new
  // candle or leaves Ask. Never silently substitute a general remote reference.
  useLayoutEffect(()=>{
    if(!pointAsk)return;
    if(!panelOpen||tab!=="ask"||space!=="charts"||!copilotReview){setPointAsk(null);return;}
    if(!activePoint&&!pointAsk.retired)setPointAsk({...pointAsk,retired:true});
  },[pointAsk,activePoint,panelOpen,tab,space,copilotReview]);
  // Keep the review's captured snapshot immutable, but disclose whether the
  // visible professional chart still represents that exact verified slice.
  const paperReviewContext=professionalPreview&&paperReview?chartPaperReviewContextState(paperReview,{
    symbol,interval,sliceKey:activeChartSliceKey,lastClose:result.lastCloseTime,
    visibleClose:context.visibleWindow?.lastCloseTime??null,
    trusted:marketCapabilities.paperBot&&!liveSourceUntrusted&&!extendedResearch&&result.status==="READY",
    replaying:!!replay,
  }):null;
  const lensPassport = lensOpen && selected ? buildVetoLensPassport(context, selected) : null;
  useEffect(() => {
    if (historicalAskSeed &&
        !isHistoricalAskSeedCurrent(historicalAskSeed, context.replaying, activeChartSliceKey)) {
      setHistoricalAskSeed(null);
    }
  }, [historicalAskSeed, context.replaying, activeChartSliceKey]);
  // Display-only technical geometry is valid on verified closed candles across venues.
  // Keep VETO Decision, trading actions and Paper Bot gated separately below.
  const baseVisible = useMemo(()=>visibleChartObjects(objects,view.mode,view.layers,selected?.id??null),[objects,view.mode,view.layers,selected?.id]);
  const keyLevelsScope=selectedIdentityReady&&!liveSourceUntrusted&&result.status==="READY"&&!extendedResearch&&!researchOnlySelected&&workspace.size===1
    ?JSON.stringify([memberOwnerId,activeChartSliceKey,candleSource,view.mode,view.layers]):null;
  const [keyLevelsPlan,setKeyLevelsPlan]=useState<KeyLevelsPlan|null>(null);
  const activeKeyLevels=keyLevelsPlan?.scope===keyLevelsScope?keyLevelsPlan:null;
  useLayoutEffect(()=>{setKeyLevelsPlan(old=>old?.scope===keyLevelsScope?old:null);},[keyLevelsScope]);
  const autoVisible=projectKeyLevelsOverlay(baseVisible,objects,activeKeyLevels,keyLevelsScope);
  function applyKeyLevels(proposal:KeyLevelsPlan):boolean{
    if(!keyLevelsScope||!panelOpen||tab!=="ask"||space!=="charts")return false;
    const accepted=acceptKeyLevelsPlan(proposal,context,candleSource,keyLevelsScope,chartContextKey(context));
    if(!accepted)return false;
    setKeyLevelsPlan(accepted);
    if(typeof window!=="undefined"&&window.matchMedia("(max-width:900px)").matches)closePanel();
    return true;
  }
  // A discovery shortcut resolves the existing registry ID; it creates neither
  // an object nor a forecast, and never overrides an explicit user selection.
  const discoveryObject = autoVisible.find(
    (object) =>
      object.state !== "CANDIDATE" && object.state !== "BROKEN" && object.kind !== "swing",
  );
  const scenario = marketCapabilities.conditionalScenarios
    ? resolveChartScenarioSelection(context, selectedScenario) : null;
  context.activeScenarioId = scenario?.id ?? null;
  const quickScenarios = marketCapabilities.conditionalScenarios
    ? readyScenarioCandidates(context) : [];
  // Source-backed briefing stays visible above the mobile chart. It is a
  // projection of verified CLOSED candles, not an order or prediction.
  const marketRead = buildVetoNow(result, quickScenarios, !!replay, activeChartSliceKey);
  // Same immutable candle revision; no MID price or arbitrary projection.
  const marketClarity = buildV58ChartClarity(marketRead, objects, symbol, interval);
  const marketMap = buildV59MarketMap({
    clarity: marketClarity, structure, scenarios: quickScenarios,
    objects, rows: result.rows, symbol, interval, sliceKey: activeChartSliceKey,
  });
  const helixChartMarket = !replay && selectedIdentityReady && /^BINANCE:USDM:(BTC|ETH|SOL)USDT$/.test(symbol);
  const activeHelixMarker = helixChartMarket && (toolsExpanded||designRecovery) && helixPanelOpen &&
    helixMarker?.market === symbol ? helixMarker : null;
  const focusHelixMarker = useCallback((marker: ChartHelixMarker | null) => {
    setHelixMarker(marker);
  }, []);
  const markedHelixCandle = activeHelixMarker && result.rows.find(bar =>
    bar.openTime <= activeHelixMarker.time && bar.closeTime >= activeHelixMarker.time);
  const canAddDrawing = history.present.length < MAX_DRAWINGS_PER_MARKET &&
    Object.values(histories).reduce((total, item) => total + item.present.length, 0) < MAX_DRAWINGS_TOTAL;
  const drawings = history.present,
    selectedDrawing = drawings.find((d) => d.id === selectedDrawingId);
  const drawingPriceText=(price:number)=>formatDrawingEditorPrice(price,selectedVerifiedMarket);
  // Undo/delete/hide must not leave an editor attached to an invisible object.
  useEffect(()=>{if(selectedDrawingId&&(!selectedDrawing||selectedDrawing.hidden))setSelectedDrawingId(null);},[selectedDrawingId,selectedDrawing]);
  // Undo/Redo and canvas drag can replace a selected drawing's canonical
  // anchors while its numeric form is still mounted. Synchronize only when
  // saved points actually change, never on each keystroke of an unsaved edit.
  useLayoutEffect(() => {
    setEditPrices(selectedDrawing?.points.map((point) => drawingPriceText(point.price)) ?? []);
  }, [selectedDrawing?.id, selectedDrawing?.points,selectedVerifiedMarket?.coin,selectedVerifiedMarket?.tickSize,selectedVerifiedMarket?.szDecimals]);
  const loadedDrawingCloseTimes = new Set(result.rows.map((row) => row.closeTime));
  const displayableDrawingIds = new Set(
    renderableManualDrawings(drawings, false, loadedDrawingCloseTimes).map((drawing) => drawing.id),
  );
  const planReady = !replay && !extendedResearch && !liveSourceUntrusted && selectedIdentityReady && result.status === "READY" &&
    selectedVerifiedMarket?.assetClass === "crypto" &&
    ["USD", "USDC", "USDT"].includes(selectedVerifiedMarket.quote);
  const ready = result.status === "READY",
    replayMax = (replay?.rows ?? closed).length - 1,
    replayMin = MIN_AUTO_CHART_READY_BARS - 1,
    canReplay = replayMax >= Math.max(64, replayMin);
  const replaying = !!replay;
  const lastKnownStructure = replaying && ready
    ? objects.filter((item) =>
        item.kind === "structure_event" &&
        result.lastCloseTime != null &&
        item.confirmedAt <= result.lastCloseTime &&
        item.state !== "CANDIDATE" &&
        item.state !== "BROKEN")
      .sort((a,b) => b.confirmedAt - a.confirmedAt || a.id.localeCompare(b.id))[0]
    : undefined;
  // Marker positions come only from the current causal object registry. The
  // full frozen series supplies navigation coordinates, never future events.
  const temporalMarkers = useMemo(
    () =>
      chartTimelineMarkers(
        objects,
        (replay?.rows ?? closed).map((bar) => bar.closeTime),
        result.lastCloseTime,
      ),
    [objects, replay?.rows, closed, result.lastCloseTime],
  );
  useEffect(() => {
    if (!playing || !replaying) return;
    const timer = window.setInterval(
      () =>
        setReplay((old) =>
          old ? { ...old, index: Math.min(old.rows.length - 1, old.index + 1) } : null,
        ),
      Math.round(900 / replaySpeed),
    );
    return () => window.clearInterval(timer);
  }, [playing, replaying, replaySpeed]);
  useEffect(() => {
    if (replay && replay.index >= replay.rows.length - 1) setPlaying(false);
  }, [replay]);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (
        replaying ||
        storageError ||
        !storageReady ||
        !(event.ctrlKey || event.metaKey) ||
        /INPUT|TEXTAREA|SELECT/.test((event.target as HTMLElement)?.tagName) ||
        (event.target as HTMLElement)?.isContentEditable
      )
        return;
      if (event.key.toLowerCase() === "z") {
        event.preventDefault();
        changeDrawingHistory((old) =>
          event.shiftKey ? redoDrawingHistory(old) : undoDrawingHistory(old),
        );
      }
      if (event.key.toLowerCase() === "y") {
        event.preventDefault();
        changeDrawingHistory(redoDrawingHistory);
      }
    };
    if(extendedResearch)return;
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [changeDrawingHistory, replaying, storageError, storageReady,extendedResearch]);
  useEffect(()=>{
    if(!designRecovery || !timelineOpen)return;
    setDesignSection("more");setDesignDesktop("more");
  },[designRecovery,timelineOpen]);
  // The shared Escape handler owns section closing and focus restoration.
  // Do not register a second listener that can bypass active overlay priority.
  const openTab = (next: ContextTab) => {
    if (researchOnlySelected) {
      setResearchDock(next==="ask"?"ask":"scenarios");
      setMoreOpen(false);setPanelOpen(false);return;
    }
    if (designRecovery && !researchOnlySelected && !researchActive && next==="scenarios") {
      setSpace("charts");setTab("overview");setPanelOpen(false);setMoreOpen(false);
      setDesignSection("decisions");setDesignDesktop("decisions");setDesignSize("half");setDecisionChapter("scenarios");
      setLensOpen(false);setLensExpanded(false);setFocus(false);setTimelineOpen(false);
      return;
    }
    if (next === "scenarios") setView({ mode: "scenarios" });
    setSpace("charts");
    setTab(next);
    if(designRecovery&&!researchOnlySelected&&!researchActive){
      setDesignSection("intelligence");setDesignDesktop("intelligence");setDesignSize("half");setToolsExpanded(false);
    }
    setPanelOpen(true);
    setInspectorCollapsed(false);
    setFocus(false);
    setMoreOpen(false);
    setTimelineOpen(false);
    // Mobile sheets own the same viewport as Lens. Desktop has a separate
    // inspector, and existing V58 desktop tap-to-prove keeps Lens visible.
    if (window.matchMedia("(max-width:900px)").matches) {
      setLensOpen(false);
      setLensExpanded(false);
    }
  };
  function askLocalCandle(closeTime:number){
    if(!designActive||copilotReview||!rangeScope||localPoint!==closeTime||liveSourceUntrusted||playing)return;
    setRangeAsk(null);setHistoricalAskSeed(null);setPointAsk(null);
    openTab("ask");
  }
  function askSelectedCandle(closeTime:number){
    // The review boundary is still mandatory. Within it, an expired click
    // opens Ask with an explicit invalid-selection state, not a silent no-op.
    if(!copilotReview)return;
    const projection=projectCopilotContext(context,selectedVerifiedMarket??null,candleSource,{kind:"CANDLE",closeTime},activeChartSliceKey);
    const valid=!liveSourceUntrusted&&(!nativePrimaryActive||!!rangeScope&&(!!replay||!current.pending&&!current.failed)&&drawingTool==="cursor")&&displayedWindow.rows.some(row=>row.closeTime===closeTime)&&
      projection.status==="READY_LOCAL"&&projection.focus?.kind==="CANDLE";
    setRangeAsk(null);
    setHistoricalAskSeed(null);
    setPointAsk({closeTime,sliceKey:activeChartSliceKey,objectId:context.selectedObjectId,nonce:++pointNonce.current,retired:!valid});
    openTab("ask");
  }
  const followDecisionScenario = (candidate: ChartScenario) => {
    if(replaying||!ready||candidate.state!=="CONDITIONAL"||candidate.contextKey!==chartSliceKey(context))return;
    setWatchFollowRequest(previous=>({nonce:(previous?.nonce??0)+1,scenario:candidate}));
    openTab("scenarios");
    if(designRecovery)setDecisionChapter("watch");
    setWatchFocusNonce(n=>n+1);
  };
  const askAboutReplay = () => {
    if (!replay || !ready || result.lastCloseTime == null) return;
    const question = ru
      ? "Что подтверждено по структуре на этом историческом срезе, и какие есть ограничения?"
      : "What structure is confirmed at this historical snapshot, and what are its limitations?";
    setRangeAsk(null);setPointAsk(null);
    setHistoricalAskSeed((old) => ({
      nonce: (old?.nonce ?? 0) + 1,
      question,
      sliceKey: chartSliceKey(context),
    }));
    setPlaying(false);
    setTimelineOpen(false);
    openTab("ask");
  };
  const explainReplayStructure = () => {
    if (!replay || !lastKnownStructure) return;
    setPlaying(false);
    setTimelineOpen(false);
    inspect(lastKnownStructure.id, false, false);
  };
  const selectDrawingTool = (tool: DrawingTool) => {
    // The quick dock and advanced toolbar always update the SAME tool.
    // Editing an old line must not silently persist when starting a new one.
    if(tool!=="cursor"){
      setSelectedDrawingId(null);
      setEditPrices([]);
    }
    pickRange(null);setDrawingTool(tool);
  };
  const toggleDrawingFlag=(id:string,flag:"locked"|"hidden")=>{
    if(replay||storageError||!storageReady)return;
    changeDrawingHistory(old=>changeDrawingFlag(old,id,flag));
    if(flag==="hidden"&&selectedDrawingId===id)setSelectedDrawingId(null);
  };
  const openMobileDrawingList=()=>{
    chooseSettingsCategory("drawings");
    setRailExpanded(false);
    setToolsExpanded(true);
    setPanelOpen(false);
    setMoreOpen(false);
    if(designRecovery){setDesignSection("chart");setDesignDesktop(null);}
    selectDrawingTool("cursor");
    if(drawingsMenuRef.current)drawingsMenuRef.current.open=true;
    // The controls are normally collapsed. Reveal the existing list without
    // adding a duplicate bottom sheet or blocking the observed candle plot.
    window.requestAnimationFrame(()=>{
      document.querySelector(".v10-user-drawings-menu")?.scrollIntoView({
        block:"nearest",behavior:"smooth",
      });
    });
  };
  const chooseMarket = (s: SymbolName, tf: AutoChartInterval = interval) => {
    if (!isChartMarketCoin(s) ||
        !resolveVerifiedSelectedMarket(
          s, markets, perpOk, spotOk, binanceSpotOk, binanceUsdmOk,
        ) || !INTERVALS.includes(tf)) return;
    setRequestedSavedMarket(null);
    setRequestedClose(null);
    setLinkedReplayClose(null);
    setLinkedReplayError(false);
    setSavedMarketLinkError(false);
    if (s === symbol && tf === interval) return;
    setSymbol(s);
    setIntervalValue(tf);
    setReplay(null);
    // A symbol switch invalidates every paper launch context. HIP-3 charts
    // are currently observational; they cannot inherit a crypto paper run.
    setAutoTradeOpen(false);
    setPaperReview(null);
    setFocusedPaperRunId(null);
    setEventStudy(null);
    setHistoricalAskSeed(null);
    setPlaying(false);
    setReplaySpeed(1);
    setSelectedScenario(null);
    setResearchDock(null);
    setSelectedDrawingId(null);
    setLensOpen(false);
    setEditPrices([]);
    setDrawingTool("cursor");
    if (drawingsMenuRef.current) drawingsMenuRef.current.open = false;
  };
  // New venues and builder derivatives are chart-only until their analysis
  // and execution models are independently proven.
  const hip3Selected = symbol.includes(":") && !binanceSelected;
  function inspect(id: string, recenter = true, openEvidence = true) {
    const object = objects.find((o) => o.id === id);
    if (!object) return;
    setView({
      selectedId: id,
      layers: [...new Set([...view.layers, chartObjectLayer(object)])],
      mode: view.mode === "clean" ? "intelligence" : view.mode,
      viewport: chartObjectFocusViewport(
        result.rows,
        view.viewport,
        object.anchors.map((anchor) => anchor.time),
        recenter,
      ),
    });
    setSelectedDrawingId(null);
    // A market-object tap opens the VETO LENS explanation on the chart.
    // The complete inspector remains an explicit, secondary action.
    if (!openEvidence) {
      setTimelineOpen(false);
      setChartMoreOpen(false);
      setChartModeOpen(false);
      setLensExpanded(false);
      setLensOpen(true);
      if(designRecovery&&!researchOnlySelected&&window.matchMedia("(max-width:900px)").matches){
        // The professional Lens lives inside the Context portal. Opening the
        // outer group alone leaves its body empty; activate its real host.
        openTab("context");setLensOpen(true);setLensExpanded(false);return;
      }
    }
    if (openEvidence || window.matchMedia("(min-width:901px)").matches) openTab("evidence");
  }
  function startReplay(time?: number, keepStudy = false) {
    if (!canReplay) return;
    const rows = replay?.rows ?? closed;
    const index =
      time == null ? Math.max(replayMin, rows.length - 49) : rows.findIndex((c) => c.closeTime === time);
    // Never replace an explicitly requested older timestamp with a later one.
    // A prefix below the analysis minimum cannot produce READY evidence.
    if (index < replayMin) return;
    const fetchedAt=replay?.fetchedAt??current.fetchedAt;
    const candidate=buildNativeFixedReplayWindow(rows,index,fetchedAt,candleVenue,interval);
    if(candidate.cursor!==index||candidate.candles.at(-1)?.closeTime!==rows[index]?.closeTime)return;
    if (!keepStudy) setEventStudy(null);
    setHistoricalAskSeed(null);
    // Freeze the original candle series only ONCE. Switching event study
    // checkpoints must reuse that frozen array: it must not recompute both
    // retrospective snapshots or accidentally incorporate a later poll.
    setReplay((old) => ({
      rows: old?.rows ?? freezeChartReplayCandles(rows),
      fetchedAt: old?.fetchedAt ?? current.fetchedAt,
      index,
    }));
    // A conditional hypothesis belongs to its precise analysis snapshot.
    // Replay has a different causal cursor, so an old scenario must retire.
    setSelectedScenario(null);
    setPlaying(false);
    setTimelineOpen(true);
    setView({ selectedId: null, viewport: { ...view.viewport, endTime: null } });
    setPanelOpen(false);
  }
  useEffect(() => {
    if (linkedReplayClose === null || !selectedIdentityReady || current.pending || current.failed) return;
    const index = closed.findIndex(bar => bar.closeTime === linkedReplayClose);
    if (canReplay && index >= replayMin) {
      startReplay(linkedReplayClose);
      // A link opens the historical chart. The controls are an overlay on
      // phones and can still be opened explicitly through Tools.
      if (designRecovery && window.matchMedia("(max-width:900px)").matches) setTimelineOpen(false);
    }
    else setLinkedReplayError(true);
    setLinkedReplayClose(null);
    // Resolve once against the exact market's accepted REST snapshot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedReplayClose, selectedIdentityReady, current, closed, canReplay, replayMin]);

  function runAction(action: ChartUIAction) {
    if (!isCurrentChartAction(action, context)) return;
    if (action.type === "highlight") inspect(action.objectId);
    else if (action.type === "replay") startReplay(action.time);
    else if (action.type === "event_study") {
      const selectedEvent = objects.find((o) => o.id === action.objectId);
      const study = selectedEvent ? buildChartEventStudy(selectedEvent, result.rows) : null;
      if (!study) return;
      const checkpoint = action.phase === "before" ? study.beforeCloseTime : study.eventCloseTime;
      if (!(replay?.rows ?? closed).some((bar) => bar.closeTime === checkpoint)) return;
      setEventStudy(study);
      startReplay(checkpoint, true);
    } else
      setView({
        selectedId:
          action.enabled && action.layer === "fibonacci"
            ? (objects.find((o) => o.kind === "fibonacci")?.id ?? view.selectedId)
            : view.selectedId,
        mode: view.mode === "clean" ? "intelligence" : view.mode,
        layers: action.enabled
          ? [...new Set([...view.layers, action.layer])]
          : view.layers.filter((l) => l !== action.layer),
      });
  }
  function evidencePayload() {
    const displayed = chartWindow(result.rows, view.viewport);
    const mode = replay
      ? "POINT_IN_TIME_REPLAY"
      : view.viewport.endTime != null && displayed.end < result.rows.length - 1
        ? "PANNED_CURRENT_ANALYSIS"
        : "CURRENT_SNAPSHOT";
    return {
      schema: "veto-charts/10.1",
      source: candleSource,
      symbol,
      interval,
      priceType: "LAST_CLOSED_CANDLE",
      asOf,
      reconstruction: !!replay,
      viewport: {
        mode,
        requestedEndTime: view.viewport.endTime,
        firstVisibleCloseTime: displayed.rows[0]?.closeTime ?? null,
        lastVisibleCloseTime: displayed.rows.at(-1)?.closeTime ?? null,
        visibleBars: displayed.rows.length,
        // The *analysis* of a panned snapshot still uses the full candle set.
        analysisAsOf: asOf,
      },
      objects,
      analysis: result,
      structure,
      candles: result.rows,
      // User sketches drawn later are not evidence available at a replay cursor.
      manualObjects: drawingsForChartSlice(drawings, !!replay),
      manualObjectsVisibility: replay ? "EXCLUDED_FROM_REPLAY" : "USER_LOCAL_ANNOTATIONS",
      serverSigned: false,
    };
  }
  async function copyEvidence() {
    if (!ready || researchOnlySelected) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(evidencePayload(), null, 2));
      setCopyMessage(ru ? "Доказательства скопированы" : "Evidence copied");
    } catch {
      setCopyMessage(
        ru
          ? "Копирование недоступно. Используйте JSON."
          : "Clipboard unavailable. Use JSON export.",
      );
    }
  }
  function exportEvidence() {
    if (!ready || researchOnlySelected) return;
    const data = evidencePayload();
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `veto-${symbol}-${interval}-evidence.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function returnToCurrent() {
    setReplay(null);
    setEventStudy(null);
    setHistoricalAskSeed(null);
    setSelectedScenario(null);
    setPlaying(false);
    setTimelineOpen(window.matchMedia("(min-width:901px)").matches);
    setView({ selectedId: null, viewport: { ...view.viewport, endTime: null } });
  }
  function exportEventComparison() {
    if (researchOnlySelected || !comparison || !eventStudy || !replay) return;
    // Separate, explicit retrospective export. The ordinary cursor-evidence
    // export stays strictly point-in-time and excludes these future columns.
    const payload = {
      schema: "veto-charts/event-study-comparison/1",
      symbol,
      interval,
      source: candleSource,
      objectId: eventStudy.objectId,
      structureKind: eventStudy.kind,
      direction: eventStudy.direction,
      boundaryPrice: eventStudy.boundaryPrice,
      eventCloseTime: eventStudy.eventCloseTime,
      beforeCloseTime: eventStudy.beforeCloseTime,
      retrospective: true,
      recordedForecast: false,
      historicalDataWasFetchedLater: true,
      serverSigned: false,
      observedCloseChange: comparison.closeChange,
      observedCloseChangePct: comparison.closeChangePct,
      eventImpulsePreAtr: comparison.eventImpulsePreAtr,
      before: comparison.before,
      atConfirmation: comparison.at,
      explanation:
        "Independent reconstructed closed-candle prefixes, not prospective signals or realized trading performance.",
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `veto-${symbol}-${interval}-event-comparison.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function exportPlot(format: "png" | "svg") {
    setPlotExportError(false);
    const canvas = document.querySelector<SVGSVGElement>(".v17-price-canvas .v10-canvas svg.v10-chart");
    const closedAt = displayedWindow.rows.at(-1)?.closeTime;
    if (!canvas || closedAt == null) { setPlotExportError(true); return; }
    const source = (replay ? "Replay · " : result.status === "READY" ? "" : "Stale · ") + candleSource;
    try {
      await downloadChartPlot(canvas, { format, market: symbol, timeframe: interval, closedAt, source,
        background: terminalTheme === "light" ? "#fff" : "#0a0a0c" });
    } catch { setPlotExportError(true); }
  }
  function acceptCopilotDrawing(proposal:NativeDrawingProposal):boolean {
    if(!copilotReview||!panelOpen||space!=="charts"||tab!=="ask"||replay||activePoint||nativePrimaryActive||storageError||!storageReady||!canAddDrawing||!selected)return false;
    const snapshot=projectCopilotContext(context,selectedVerifiedMarket??null,candleSource,{kind:"OBJECT",id:selected.id},chartContextKey(context));
    const accepted=acceptNativeDrawing(proposal,snapshot);
    if(!accepted)return false;
    const points=accepted.points.map(p=>({time:p.time,price:p.price}));
    if(points.length!==DRAWING_TOOLS[accepted.kind].anchors||points.some(p=>!loadedDrawingCloseTimes.has(p.time)||!Number.isFinite(p.price)||p.price<=0)||new Set(points.map(p=>p.time)).size!==points.length)return false;
    if(drawings.some(d=>d.kind===accepted.kind&&JSON.stringify(d.points)===JSON.stringify(points)))return false;
    createDrawing(accepted.kind,points);
    return true; // dispatched to existing owner; not a durable-storage acknowledgement
  }
  function createDrawing(kind: DrawingKind, points: DrawingPoint[]) {
    if (replay || storageError || !storageReady) return; // A drawing created now must never be attributed to a historical slice.
    if (!canAddDrawing || points.length !== DRAWING_TOOLS[kind].anchors ||
      points.some(p=>!loadedDrawingCloseTimes.has(p.time)||!Number.isFinite(p.price)||p.price<=0)||
      new Set(points.map(p=>p.time)).size!==points.length) return;
    const drawing = {
      id: crypto.randomUUID(),
      origin: "USER" as const,
      symbol,
      interval,
      kind,
      points,
    };
    changeDrawingHistory((old) => commitDrawingHistory(old, [...old.present, drawing]));
    setDrawingTool("cursor");
    setSelectedDrawingId(drawing.id);
    setEditPrices(points.map((p) => drawingPriceText(p.price)));
    setView({ selectedId: null });
  }
  function updateDrawingAnchor(drawingId: string, anchorIndex: number, point: DrawingPoint) {
    if (replay || storageError || !storageReady) return;
    // Recheck market membership and the latest closed bars at the commit
    // boundary; never trust a pointer-held drawing from a previous render.
    const known = drawings.find((d) => d.id === drawingId);
    const proposed =
      known && moveManualDrawingAnchor(known, anchorIndex, point, loadedDrawingCloseTimes);
    if (!proposed) return;
    changeDrawingHistory((old) => {
      const drawing = old.present.find((item) => item.id === drawingId);
      if (!drawing || drawing.symbol !== symbol || drawing.interval !== interval) return old;
      const updated = moveManualDrawingAnchor(
        drawing,
        anchorIndex,
        point,
        new Set(result.rows.map((bar) => bar.closeTime)),
      );
      if (!updated) return old;
      return commitDrawingHistory(
        old,
        old.present.map((item) => (item.id === drawingId ? updated : item)),
      );
    });
    // The numeric editor mirrors the saved anchor values; this updates after
    // the pointer release rather than creating a history entry each frame.
    if (selectedDrawingId === drawingId) setEditPrices(proposed.points.map((p) => drawingPriceText(p.price)));
  }
  function translateDrawing(original:ManualChartDrawing,timeDelta:number,priceDelta:number){
    if(replay||storageError||!storageReady||original.symbol!==symbol||original.interval!==interval)return;
    changeDrawingHistory(old=>{
      const current=old.present.find(item=>item.id===original.id);
      if(!current||JSON.stringify(current)!==JSON.stringify(original))return old;
      const next=translateManualDrawing(current,timeDelta,priceDelta,loadedDrawingCloseTimes);
      return next?commitDrawingHistory(old,old.present.map(item=>item.id===current.id?next:item)):old;
    });
  }
  const focusScenarioLevel = (id: string) => {
    // A focus request must belong to the exact selected scenario and the
    // currently verified candle revision. Reuse existing selection/viewport
    // primitives so the real chart highlights the actual level, not a decal.
    if (!ready || !scenario || scenario.contextKey !== activeChartSliceKey ||
        scenario.evidenceObjectId !== id) return;
    const object = objects.find(item => item.id === id);
    if (!object || object.symbol !== symbol || object.interval !== interval ||
        object.confirmedAt > context.asOf ||
        object.source !== marketCapabilities.candleSource ||
        !marketCapabilities.conditionalScenarios) return;
    setView({
      selectedId: id,
      layers: [...new Set([...view.layers, chartObjectLayer(object)])],
      mode: view.mode === "clean" ? "intelligence" : view.mode,
      viewport: chartObjectFocusViewport(
        result.rows, view.viewport,
        object.anchors.map(anchor => anchor.time), false,
      ),
    });
    setSelectedDrawingId(null);
    setLensOpen(false);
    setPanelOpen(false);
    setMoreOpen(false);
  };
  const showScenarioOnChart = (candidate: ChartScenario) => {
    // Reject stale cards before they can become selected. The rendering
    // resolver still independently validates the precise candle revision.
    if (candidate.state !== "CONDITIONAL" ||
        candidate.contextKey !== activeChartSliceKey ||
        !buildChartScenarios(context).some(record =>
          record.id === candidate.id &&
          record.contextKey === candidate.contextKey &&
          record.state === "CONDITIONAL")) return;
    const switchingInSameSlice = preserveViewportForScenarioSwitch(
      selectedScenario, scenario, candidate, activeChartSliceKey,
    );
    setSelectedScenario((previous) =>
      previous?.id === candidate.id && previous.contextKey === candidate.contextKey
        ? null
        : { id: candidate.id, contextKey: candidate.contextKey },
    );
    setView({
      selectedId: null,
      mode: view.mode === "scenarios" ? "scenarios" : "intelligence",
      // First selection returns to the latest closed candle. Switching an
      // existing current-slice condition must preserve user pan/zoom.
      ...(switchingInSameSlice ? {} : {
        viewport: {
          ...view.viewport,
          endTime: null,
          futureBars: view.viewport.futureBars ?? 0,
        },
      }),
    });
    if(designActive)designNavigate("chart");
    else setPanelOpen(false);
  };
  const chooseSpace = (next: ChartSpace) => {
    if (researchOnlySelected) {
      setResearchDock(next==="memory"?"memory":"scenarios");
      setMoreOpen(false);setPanelOpen(false);return;
    }
    setSpace(next);
    if(designRecovery){setDesignSection(next==="charts"||next==="research"?"intelligence":"more");setDesignDesktop(next==="charts"||next==="research"?"intelligence":"more");setToolsExpanded(false);if(next==="research"){setSpace("charts");setTab("context");}}
    setPanelOpen(true);
    setInspectorCollapsed(false);
    setFocus(false);
    setMoreOpen(false);
    setTimelineOpen(false);
  };
  const navigateDock = (name: "chart" | "overview" | "scenarios" | "ask" | "memory" | "more") => {
    if (researchOnlySelected && (name === "ask" || name === "scenarios" || name === "memory")) {
      setResearchDock(name);
      setPanelOpen(false);
      setMoreOpen(false);
      setTimelineOpen(false);
      // Even re-tapping the active dock item must scroll to its section.
      scrollToVenueResearch();
      return;
    }
    if (name === "chart") {
      // Return to candles without resetting Replay, viewport, or saved drawings.
      setResearchDock(null);
      if (researchOnlySelected) window.requestAnimationFrame(() => {
        document.querySelector(".v10-chart-column")?.scrollIntoView({
          behavior:"smooth",block:"start",
        });
      });
      setPanelOpen(false);
      setTimelineOpen(false);
      setMoreOpen(false);
      setAnalysisFullscreen(false);
    } else if (name === "more") {
      setResearchDock(null);
      // A single mobile surface: don't layer More over an open analysis sheet.
      setPanelOpen(false);
      setTimelineOpen(false);
      setMoreOpen((old) => !old);
    } else {
      setTimelineOpen(false);
      if (name === "memory") chooseSpace("memory");
      else openTab(name);
    }
  };
  const selectV60Mode = (choice: V60VisualMode) => {
    // Research-only venues can view technical layers; this does not authorize decisions or trades.
    // Presentation preference only: never modify OHLCV, market identity,
    // viewport, history, drawings or replay cursor.
    const currentChoice=v60VisualMode(view.mode);
    if(currentChoice===choice && view.mode!=="scenarios")return;
    setView(v60VisualPreset(choice));
    setSelectedScenario(null);
    setLensOpen(false);
    // Leave inspector, panel layout and fullscreen geometry untouched.
    // Display mode is not a layout navigation action.
  };
  const switchMode = (mode: ChartMode) => {
    if (researchOnlySelected && mode==="scenarios" && !marketCapabilities.conditionalScenarios) {
      setResearchDock("scenarios");return;
    }
    setView({ mode });
    setAnalysisFullscreen(false);
    setSpace("charts");
    if (mode === "scenarios") openTab("scenarios");
    else {
      setPanelOpen(false);
      setInspectorCollapsed(mode === "clean");
    }
  };
  const paletteActions: VetoPaletteAction[] = [
    ...markets.map((asset) => ({
      id: "market-" + asset.coin,
      group: "market" as const,
      labelRu: asset.base + " / " + asset.quote + " · " +
        (asset.kind === "spot" ? "Spot" : "Perpetual"),
      labelEn: asset.base + " / " + asset.quote + " · " +
        (asset.kind === "spot" ? "Spot" : "Perpetual"),
      keywords: [asset.coin, asset.base, asset.quote, asset.label, asset.kind,
        asset.venue, ...(asset.coin === "BTC" ? ["bitcoin", "биткоин"] :
          asset.coin === "ETH" ? ["ethereum", "эфир"] :
          asset.coin === "SOL" ? ["solana", "солана"] : [])].join(" "),
      featured: asset.coin === symbol || CORE_SYMBOLS.some(x => x === asset.coin),
      active: symbol === asset.coin,
      execute: () => chooseMarket(asset.coin),
    })),
    ...INTERVALS.map((tf) => ({
      id: "tf-" + tf,
      group: "timeframe" as const,
      labelRu: "Интервал " + tf.toUpperCase(),
      labelEn: "Timeframe " + tf.toUpperCase(),
      keywords: tf + " период timeframe таймфрейм " + tf.toUpperCase(),
      featured: tf === interval,
      active: interval === tf,
      execute: () => chooseMarket(symbol, tf),
    })),
    {id:"workspace-chart",group:"workspace",labelRu:"График",labelEn:"Chart",
      keywords:"main candles terminal основной рынок",featured:true,
      active:!panelOpen && !timelineOpen&&(!designRecovery||designSection==="chart"),execute:()=> {
        if(designRecovery&&!researchActive&&!researchOnlySelected)designNavigate("chart");
        else navigateDock("chart");
      }},
    {id:"workspace-analysis",group:"workspace",labelRu:"Аналитика",
      labelEn:"Market analysis",keywords:"обзор structure intelligence",
      featured:true,active:panelOpen && tab==="overview" && space==="charts",
      execute:()=>openTab("overview")},
    {id:"workspace-scenarios",group:"workspace",labelRu:"Сценарии",
      labelEn:"Scenarios",keywords:"условия boundaries scenario",
      featured:true,active:panelOpen && tab==="scenarios" && space==="charts",
      execute:()=>openTab("scenarios")},
    {id:"workspace-ask",group:"workspace",labelRu:"Спросить VETO",
      labelEn:"Ask VETO",keywords:"question ai вопрос ассистент",
      featured:true,active:panelOpen && tab==="ask" && space==="charts",
      execute:()=>openTab("ask")},
    {id:"research-evidence",group:"research",labelRu:"Инспектор доказательств",
      labelEn:"Evidence Inspector",keywords:"evidence details evidence доказательства",
      featured:true,active:panelOpen && tab==="evidence" && space==="charts",
      execute:()=>openTab("evidence")},
    {id:"research-history",group:"research",labelRu:"Машина времени",
      labelEn:"Time Machine",keywords:"replay история время capsule",
      featured:true,active:timelineOpen,execute:()=> {
        setTimelineOpen(true);setPanelOpen(false);setMoreOpen(false);
      }},
    {id:"research-radar",group:"research",labelRu:"Рыночный радар",labelEn:"Market Radar",
      keywords:"радар market opportunities",active:panelOpen && space==="radar",
      execute:()=>chooseSpace("radar")},
    {id:"research-memory",group:"research",labelRu:"Рыночная память",labelEn:"Market Memory",
      keywords:"память наблюдения memory",active:panelOpen && space==="memory",
      execute:()=>chooseSpace("memory")},
    {id:"research-lab",group:"research",labelRu:"Лаборатория исследований",labelEn:"Research Lab",
      keywords:"лаборатория исследование lab what changed что изменилось сравнение decision delta",active:panelOpen && space==="research",
      execute:()=>chooseSpace("research")},
    {id:"appearance-black",group:"appearance",labelRu:"Чёрная тема",
      labelEn:"True Black theme",keywords:"dark noir black цвет фон тёмная",
      active:terminalTheme==="dark",execute:()=>chooseTerminalTheme("dark")},
    {id:"appearance-white",group:"appearance",labelRu:"Белая тема",
      labelEn:"White theme",keywords:"light белый светлая фон цвет",
      active:terminalTheme==="light",execute:()=>chooseTerminalTheme("light")},
    {id:"workspace-tools",group:"workspace",labelRu:"Инструменты графика",
      labelEn:"Chart tools",keywords:"drawings рисование индикаторы layers",
      execute:()=>{setToolsExpanded(true);setPanelOpen(false);}},
    {id:"workspace-focus",group:"workspace",labelRu:"Полный экран графика",
      labelEn:"Focus chart",keywords:"fullscreen расширить maximize фокус",
      execute:()=>{if(!focus)void toggleFocus();}},
  ];
  const mobileDockActive = researchOnlySelected && researchDock
    ? researchDock
    : activeMobileChartDockTarget({panelOpen, timelineOpen, moreOpen, space, tab});
  // The old parent ref was left unattached when the V165 research section was
  // extracted into a child component. Resolve the real mounted target instead.
  // Double RAF allows mobile layout, sticky header and fixed dock to settle.
  const scrollToVenueResearch = () => {
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      document.getElementById("vc164-readonly-study")?.scrollIntoView({
        behavior: "smooth", block: "start",
      });
    }));
  };
  useEffect(() => {
    if(!researchOnlySelected || !researchDock) return;
    scrollToVenueResearch();
  },[researchDock,researchOnlySelected]);
  // V197: overlay arbitration from integrated V206, without changing market or order logic.
  useEffect(()=>{
    if(timelineOpen && window.matchMedia("(max-width:700px)").matches){
      setLensOpen(false);
      setLensExpanded(false);
    }
  },[timelineOpen]);
  useEffect(()=>{
    if(lensOpen||panelOpen||autoTradeOpen||moreOpen||quickOpen||focus){
      setChartMoreOpen(false);
      setChartModeOpen(false);
    }
    if(timelineOpen){
      setChartMoreOpen(false);
      setChartModeOpen(false);
    }
  },[lensOpen,panelOpen,autoTradeOpen,moreOpen,quickOpen,focus,timelineOpen]);
  const decisionHudDismissed=v197DismissDecisionHud({
    lensOpen,inspectorOpen:panelOpen,paperOpen:autoTradeOpen,
    moreOpen:moreOpen||chartMoreOpen||chartModeOpen||timelineOpen,
    paletteOpen:quickOpen,chartFocused:focus,
  });
  function openExtendedResearch(tf:WorkspaceInterval){
    if(!professionalPreview||!selectedVerifiedMarket||tf===extendedResearch||isTerminalTimeframe(tf)||!WORKSPACE_INTERVALS.includes(tf))return;
    setAutoTradeOpen(false);setPaperReview(null);setFocusedPaperRunId(null);setQuickOpen(false);setLensOpen(false);setLensExpanded(false);
    setPanelOpen(false);setTimelineOpen(false);setMoreOpen(false);setChartMoreOpen(false);setChartModeOpen(false);setFocus(false);
    setToolsExpanded(false);setAssetOpen(false);setTimeframeOpen(false);
    if(!extendedResearch){setDesignSection("chart");setDesignDesktop(null);}
    const targetKey=symbol+":"+tf;
    setViews(old=>old[targetKey]?old:{...old,[targetKey]:{...initialView(defaultCount, designRecovery ? 0.04 : 0.22),...inheritedChartPresentation(extendedView??view),researchRenderer:extendedView?.researchRenderer??(nativePrimaryRequested?"canvas":"svg")}});
    setReplay(null);setSelectedScenario(null);setHistoricalAskSeed(null);setWorkspaceCursorState(null);
    setPlaying(false);setExtendedResearch(tf);
  }
  const researchActive=professionalPreview&&extendedResearch!==null&&extendedView!==null&&extendedKey!==null;
  function exitExtendedResearch(){
    setAssetOpen(false);setTimeframeOpen(false);setToolsExpanded(false);setExtendedResearch(null);setReload(n=>n+1);setDesignSection("chart");setDesignDesktop(null);
    setFocus(false);exitOwnedFullscreen();
  }
  function chooseExtendedMarket(next:string){
    if(!extendedResearch||!extendedView||next===symbol||!isChartMarketCoin(next)||
       !resolveVerifiedSelectedMarket(next,markets,perpOk,spotOk,binanceSpotOk,binanceUsdmOk))return;
    const target=next+":"+extendedResearch;
    setViews(old=>old[target]?old:{...old,[target]:{...initialView(defaultCount, designRecovery ? 0.04 : 0.22),...inheritedChartPresentation(extendedView),researchRenderer:extendedView.researchRenderer??"svg"}});
    chooseMarket(next,interval);
    setWorkspaceCursorState(null);
  }
  const researchMarketPicker=researchActive?(<VetoMarketPicker ru={ru} coin={symbol} markets={markets} status={catalogStatus} perpOk={perpOk} spotOk={spotOk} binanceSpotOk={binanceSpotOk} binanceUsdmOk={binanceUsdmOk} {...(catalogSources===undefined?{}:{sources:catalogSources})} onRetry={()=>setCatalogReload(n=>n+1)} onSelect={chooseExtendedMarket} {...(designRecovery?{controlledOpen:assetOpen,onOpenChange:setAssetOpen}:{})}/>):null;
  const researchContent=researchActive&&extendedResearch&&extendedView&&extendedKey?<main className="v10-main" data-vcp-unified-research data-vcd-research-shell={designRecovery?"true":undefined}>
    {!designRecovery&&<section className="v18-market" data-v18-market><div className="v18-market-hero">
      {researchMarketPicker}
      {!designRecovery&&<span>{ru?"Исследование · только закрытые свечи":"Research · closed bars only"}</span>}
    </div></section>}
    <section className="v10-work-area"><div className="v10-chart-column"><VetoExtendedTimeframeResearch chartStyle={chartStyle} onChartStyle={setChartStyle} key={symbol+":"+extendedResearch} professionalShell={designRecovery} marketPicker={designRecovery?researchMarketPicker:undefined} rendererLab={nativePreview} {...(designRecovery?{section:designSection==="intelligence"||designSection==="decisions"?designSection:"chart",onSectionChange:(section:"chart"|"intelligence"|"decisions")=>{setDesignSection(section);setAssetOpen(false);setTimeframeOpen(false);setToolsExpanded(false);},timeframeOpen,onTimeframeOpenChange:setTimeframeOpen,showPriceGrid,showTimeGrid,settingsOpen:toolsExpanded,onSettingsOpenChange:setToolsExpanded,onPriceGridChange:setShowPriceGrid,onTimeGridChange:setShowTimeGrid}:{})} market={selectedVerifiedMarket} interval={extendedResearch} ru={ru} theme={terminalTheme} presentation={extendedView} onPresentation={patch=>setViews(old=>({...old,[extendedKey]:{...(old[extendedKey]??extendedView),...patch}}))} onInterval={openExtendedResearch} onTerminalInterval={tf=>{const target=symbol+":"+tf;setViews(old=>old[target]?old:{...old,[target]:{...initialView(defaultCount, designRecovery ? 0.04 : 0.22),...inheritedChartPresentation(extendedView)}});chooseMarket(symbol,tf);exitExtendedResearch()}} onExit={exitExtendedResearch}/></div></section>
  </main>:null;
  const designActive=designRecovery&&!researchActive&&!researchOnlySelected;
  // A split dock is a sibling of the chart. Only a surface covering the
  // plot, or an explicit modal, should take over its pointer session.
  const [splitDock,setSplitDock]=useState(false);
  useEffect(()=>{
    const media=window.matchMedia("(min-width:901px), (min-width:700px) and (min-height:540px)");
    const update=()=>setSplitDock(media.matches);
    update();media.addEventListener("change",update);
    return ()=>media.removeEventListener("change",update);
  },[]);
  const covered=!focus&&!splitDock&&(designSection!=="chart"||designDesktop!==null||panelOpen);
  const candleInspectionBlocked=designActive&&(covered||analysisFullscreen||assetOpen||quickOpen||moreOpen||toolsExpanded||chartMoreOpen||chartModeOpen||timeframeOpen||lensOpen);
  const liveWorkspaceVisible=!designActive||(professionalDockSpace==="mobile"?designSection==="live":designDesktop==="live");
  const [comparisonDock,setComparisonDock]=useState<HTMLDivElement|null>(null);
  const primaryResearchScope=designActive&&workspace.size>1&&activeWorkspacePane!==0&&!replay&&!focus;
  const primaryScopeNotice=primaryResearchScope?<p className="vcd-primary-scope" role="note">{ru?"Анализ и риск относятся к основному графику: ":"Analysis and risk refer to primary chart: "}{selectedVerifiedMarket?selectedVerifiedMarket.base+"/"+selectedVerifiedMarket.quote:symbol} · {selectedVerifiedMarket?.venue??"—"} · {interval.toUpperCase()}</p>:null;
  const positionPlanner=(<VetoChartPositionPlan key={"plan:" + key + ":" + (suggestedPlan?.key === key ? suggestedPlan.revision : 0)} prices={planPrices} onPrice={setPlanPrice}
                {...(suggestedPlan?.key === key ? { suggestedSide: suggestedPlan.side } : {})}
                ready={planReady} last={result.rows.at(-1)?.close ?? null} ru={ru} market={symbol}
                guardianReview={copilotReview&&!replay&&planReady}
                quote={selectedVerifiedMarket?.quote ?? "USD"} derivative={selectedVerifiedMarket?.kind === "perp"}
                onOpen={open => setPositionPlanKey(open ? key : null)} />);
  const helixJournal=(<details className="veto-chart-studies" onToggle={event => {
                setHelixPanelOpen(event.currentTarget.open);
                if(!event.currentTarget.open) setHelixMarker(null);
              }}>
                <summary>HELIX Paper</summary>
                {helixPanelOpen && (helixChartMarket ? <Suspense fallback={<p role="status">{ru ? "Загрузка…" : "Loading…"}</p>}>
                  <ChartHelixJournal key={symbol} ru={ru} view="intelligence" chartMarket={symbol}
                    onChartMarker={focusHelixMarker} />
                </Suspense> : <p>{ru
                  ? "Записи этого журнала привязаны к Binance USD-M BTC, ETH и SOL. Выберите соответствующий рынок в текущем режиме."
                  : "This journal is bound to Binance USD-M BTC, ETH and SOL. Select the matching market in the current view."}{" "}
                  <a href="/helix-private?view=intelligence">HELIX Intelligence</a></p>)}
                {activeHelixMarker && <div ref={helixDecisionRef} tabIndex={-1} role="status" data-chart-helix-decision>
                  <p><strong>{activeHelixMarker.action}</strong> · {symbol} · {date(activeHelixMarker.time, ru)}</p>
                  {activeHelixMarker.version && <p>{activeHelixMarker.version} · {activeHelixMarker.decision}</p>}
                  {activeHelixMarker.reason && <p>{activeHelixMarker.reason}</p>}
                  {activeHelixMarker.paperNet !== null && <p>Paper net · {fmt(activeHelixMarker.paperNet)} USD</p>}
                  {markedHelixCandle ? <button type="button" onClick={() => setView({
                    viewport: chartObjectFocusViewport(result.rows, view.viewport, [markedHelixCandle.closeTime], false),
                  })}>{ru ? "К свече события" : "Go to event candle"}</button> :
                    <small>{ru ? "Ожидаем закрытую свечу с этой отметкой времени." : "No completed candle at this timestamp in the loaded window."}</small>}
                </div>}
              </details>);
  const designLabel=(name:"intelligence"|"decisions"|"live"|"more")=>({
    intelligence:ru?"Аналитика":"Intelligence",
    decisions:ru?"Решения":"Decisions",
    live:"LIVE",
    more:ru?"Инструменты":"Tools",
  })[name];
  const designNavigate=(name:"chart"|"intelligence"|"decisions"|"live"|"more")=>{
    setAssetOpen(false);setQuickOpen(false);setTimeframeOpen(false);
    setPanelOpen(false);setMoreOpen(false);setAnalysisFullscreen(false);setToolsExpanded(false);
    setLensOpen(false);setLensExpanded(false);setChartMoreOpen(false);setChartModeOpen(false);
    if(name!=="more"){setTimelineOpen(false);setHelixPanelOpen(false);setHelixMarker(null);}
    if(name!=="decisions")setPositionPlanKey(null);
    setInspectorCollapsed(name==="chart");
    setDesignSection(name);
    setDesignDesktop(name==="chart"?null:name);
    if(name!=="chart"){setFocus(false);}
    // Preserve the user-selected sheet height and intelligence chapter across
    // workspace navigation. Explicit contextual actions still select their own tab.
    if(name==="intelligence"){setPanelOpen(true);setInspectorCollapsed(false);}
    // No market, timeframe, view, drawings, selected scenario or replay mutation.
  };
  const designGroupHeader=(name:"intelligence"|"decisions"|"live"|"more")=>designActive&&
    <header className="vcd-group-header">
      <button className="vcd-desktop-toggle" type="button" aria-expanded={designDesktop===name}
        aria-controls={"vcd-body-"+name} onClick={()=>designNavigate(designDesktop===name?"chart":name)}>
        {designLabel(name)} <ChevronDown size={15}/>
      </button>
      <div className="vcd-sheet-heading">
        <strong>{designLabel(name)}</strong>
        <div className="vcd-fold-ratios" role="group" aria-label={ru?"График / панель":"Chart / panel"}>{([50,40,30] as const).map(share=><button key={share} type="button" aria-pressed={foldPanelShare===share} onClick={()=>setFoldPanelShare(share)}>{100-share}/{share}</button>)}</div>
        <div role="group" aria-label={ru?"Высота панели":"Panel height"} onKeyDown={event=>{
          if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
          const sizes=["peek","half","full"] as const;
          const current=sizes.indexOf(designSize);
          const index=event.key==="Home"?0:event.key==="End"?2:Math.max(0,Math.min(2,current+(event.key==="ArrowRight"?1:-1)));
          event.preventDefault();setDesignSize(sizes[index]);
          event.currentTarget.querySelectorAll<HTMLButtonElement>("button")[index]?.focus();
        }}>
          {(["peek","half","full"] as const).map(size=><button type="button" key={size}
            aria-pressed={designSize===size} onClick={()=>setDesignSize(size)}>
            {ru?(size==="peek"?"Кратко":size==="half"?"Половина":"Полностью"):(size==="peek"?"Peek":size==="half"?"Half":"Full")}
          </button>)}
        </div>
        <button type="button" aria-label={ru?"Вернуться к графику":"Return to chart"} onClick={()=>{designNavigate("chart");closePanel()}}><X size={18}/></button>
      </div>
    </header>;
  const [studySession,changeStudy]=useResearchSession();
  const control=useChartControl({
    owner:memberOwnerId,market:selectedVerifiedMarket??null,retrieved:replay?.fetchedAt??current.fetchedAt??0,
    chart:context,source:candleSource,venue:candleVenue,pane:activeWorkspacePane,
    scope:designActive&&!nativePrimaryActive&&rangeScope&&!playing?rangeScope:null,
    studies:view.studies,range:selectedRange,point:activePoint?.closeTime??localPoint,
  },ru,workspaceRef,view,setView,cmd=>{
    if(cmd.kind==="set_timeframe"){
      if(isTerminalTimeframe(cmd.interval))chooseMarket(symbol,cmd.interval);
      else openExtendedResearch(cmd.interval);
      return true;
    }
    if((cmd.kind==="set_chart_layout"||cmd.kind==="set_instrument")&&candleVenue==="hyperliquid"&&
      resolveVerifiedSelectedMarket(cmd.asset,markets,perpOk,spotOk,binanceSpotOk,binanceUsdmOk)){
      if(cmd.kind==="set_instrument"){chooseMarket(cmd.asset);return true;}
      if(symbol!=="BTC"||cmd.asset!=="ETH")return false;
      setWorkspace(old=>({...old,size:2,linked:false,layouts:{...old.layouts,2:[{market:cmd.asset,interval}]}}));
      designNavigate("chart");return true;
    }
    return false;
  });
  // Return only to an explicitly requested frozen prefix. Never mix a new
  // exchange response into an earlier observation or copy its market identity.
  useEffect(()=>{
    const {snapshot:s,resume,owner}=studySession;
    if(!resume||!s||owner!==memberOwnerId||!storageReady||requestedSavedMarket||!selectedIdentityReady||!designActive)return;
    if(s.market.coin!==symbol||s.interval!==interval||s.source!==candleSource||selectedVerifiedMarket?.kind!==s.market.kind||selectedVerifiedMarket?.quote!==s.market.quote||!readStudy(s)){
      changeStudy(old=>({...old,resume:false}));setSavedMarketLinkError(true);return;
    }
    if(!replay){
      const index=s.rows.length-1;
      const check=buildNativeFixedReplayWindow(s.rows,index,s.retrieved,candleVenue,interval);
      if(check.cursor!==index||check.candles.at(-1)?.closeTime!==s.cutoff-1){setSavedMarketLinkError(true);changeStudy(old=>({...old,resume:false}));return;}
      setPlaying(false);setReplay({rows:freezeChartReplayCandles(s.rows),index,fetchedAt:s.retrieved});
      setView({viewport:s.viewport,studies:s.studies,selectedId:null});
      return;
    }
    if(!rangeScope||chartSliceKey(context)!==s.id)return;
    setRangeSelection(s.range?{...s.range,scope:rangeScope}:null);
    control.restore(s.ids);
    changeStudy(old=>({...old,resume:false}));
    openTab("ask");
  },[studySession,memberOwnerId,storageReady,requestedSavedMarket,selectedIdentityReady,designActive,symbol,interval,candleSource,rangeScope,replay]);
  const visible=control.ids.length?[...autoVisible.filter(o=>!control.ids.includes(o.id)),...control.marks]:autoVisible;
  const receipt = control.log.at(-1);
  const drawn = receipt?.status === "applied" && (receipt.expected?.length || receipt.study)
    ? receipt : null;
  const shownReceipt = useRef<typeof drawn>(null);
  useEffect(() => {
    // Reveal the plot once, after the renderer has acknowledged an object.
    // Reopening its evidence or folding the display must not dismiss the panel.
    if (shownReceipt.current === drawn) return;
    shownReceipt.current = drawn;
    if (drawn && panelOpen && tab === "ask" && designActive &&
        window.matchMedia("(max-width:599px)").matches) {
      designNavigate("chart");
    }
  }, [drawn, panelOpen, tab, designActive, designNavigate]);
  const openPreferences = (category:SettingsCategory) => {
    setChartModeOpen(false);
    setChartMoreOpen(false);
    setToolsExpanded(true);
    chooseSettingsCategory(category);
  };
  const dock = focus ? "chart" : panelOpen ? "intelligence" : designDesktop ??
    (professionalDockSpace==="rail" && !inspectorCollapsed ? "intelligence" : "chart");
  const [inspectorLayer,setInspectorLayer]=useState<{close:()=>void}|null>(null);
  useTerminalBack((designActive||designRecovery&&researchActive)&&(!!inspectorLayer||assetOpen||quickOpen||chartModeOpen||chartMoreOpen||timeframeOpen||toolsExpanded||moreOpen||focus||analysisFullscreen||designSection!=="chart"||panelOpen||lensOpen),()=>{
    if(assetOpen)setAssetOpen(false);
    else if(timeframeOpen)setTimeframeOpen(false);
    else if(quickOpen)setQuickOpen(false);
    else if(chartMoreOpen)setChartMoreOpen(false);
    else if(chartModeOpen)setChartModeOpen(false);
    else if(toolsExpanded)setToolsExpanded(false);
    else if(moreOpen)setMoreOpen(false);
    else if(analysisFullscreen)setAnalysisFullscreen(false);
    else if(inspectorLayer)inspectorLayer.close();
    else if(lensOpen)setLensOpen(false);
    else if(focus){setFocus(false);exitOwnedFullscreen();}
    else designNavigate("chart");
  });
  const chartActions=designActive?<div className="vi-chart-actions">
    <label className="vt-style" title={ru?"Тип графика":"Chart type"}>
    {chartStyle==="candles"?<ChartCandlestick size={17}/>:<ChartSpline size={17}/>}
    <select aria-label={ru?"Тип графика":"Chart type"} value={chartStyle} onChange={e=>setChartStyle(e.target.value as typeof chartStyle)}>
      <option value="candles">{ru?"Свечи":"Candles"}</option><option value="line">{ru?"Линия":"Line"}</option>
      <option value="area">{ru?"Область":"Area"}</option><option value="bars">OHLC</option>
    </select></label>
    {rangeScope&&<button type="button" className="vi-range" aria-label={ru?"Выделить диапазон":"Select range"} data-select-range aria-pressed={pickingScope===rangeScope} title={ru?"Отметьте две свечи":"Mark two candles"} onClick={()=>{
      clearRange();selectDrawingTool("cursor");designNavigate("chart");pickRange(pickingScope===rangeScope?null:rangeScope);
    }}><ScanLine size={17}/><span>{pickingScope===rangeScope?(selectedRange?"2 / 2":"1 / 2"):selectedRange?.last?(ru?"Выбран":"Selected"):(ru?"Диапазон":"Range")}</span></button>}
    <button type="button" className="vi-studies" aria-label={settingsNames.indicators[ru?0:1]} title={settingsNames.indicators[ru?0:1]} onClick={()=>openPreferences("indicators")}><ChartNoAxesCombined size={17}/><span>{ru?"Индикаторы":"Indicators"}</span></button>
    <button type="button" className="vt-layers" aria-label={settingsNames.layers[ru?0:1]} title={settingsNames.layers[ru?0:1]} onClick={()=>openPreferences("layers")}><LayerStack size={17}/></button>
    <button type="button" className="vi-ask" data-ask-veto onClick={()=>openTab("ask")} aria-label={ru?"Спросить VETO":"Ask VETO"}><MessageSquare size={15}/><span>{ru?"Спросить VETO":"Ask VETO"}</span></button>
  </div>:null;
  const designActions=(<VetoTerminalChartActions controls={chartActions} compact={designActive} ru={ru} expanded={toolsExpanded} professionalPreview={professionalPreview}
              modeMenuOpen={chartModeOpen}
              onModeMenuOpenChange={open=>{
                setChartModeOpen(open);
                if(open){setChartMoreOpen(false);setLensOpen(false);
                  setLensExpanded(false);setPanelOpen(false);setMoreOpen(false);
                  setTimelineOpen(false);}
              }}
              secondaryOpen={chartMoreOpen}
              onSecondaryOpenChange={open=>{
                setChartMoreOpen(open);
                if(open){setChartModeOpen(false);setLensOpen(false);
                  setLensExpanded(false);setPanelOpen(false);setMoreOpen(false);
                  setTimelineOpen(false);}
              }}
              researchOnly={researchOnlySelected}
              comparisonEnabled={workspace.size > 1}
              workspaceSize={workspace.size} stacked={workspace.stacked===true} onWorkspaceSize={(size,stacked=false)=>setWorkspace(previous=>({...previous,size,stacked}))}
              comparisonAvailable={!replay && !focus}
              onCompareToggle={() => setWorkspace(previous => ({
                ...previous, size: previous.size > 1 ? 1 : 2,
              }))}
              sourceLabel={binanceSelected ? "BINANCE / CLOSED OHLCV" : "HYPERLIQUID / OHLCV"}
              mode={v60VisualMode(view.mode)}
              onMode={selectV60Mode}
              onTools={() => {
                setChartMoreOpen(false);
                setChartModeOpen(false);
                setToolsExpanded(!toolsExpanded);
                if (toolsExpanded&&!designActive) {
                  setHelixPanelOpen(false);
                  setHelixMarker(null);
                  setPositionPlanKey(null);
                }
                if(!toolsExpanded&&designActive){setSettingsCategory("appearance");setSettingsDetail(false);}
                else if(toolsExpanded&&designActive)requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('[data-vcd-market] button[aria-controls="v16-advanced-controls"]')?.focus({preventScroll:true}));
              }}
              onEvidence={() => discoveryObject ? inspect(discoveryObject.id,false,true) : openTab("evidence")}
              onHistory={() => {
                 if(designActive){const alreadyOpen=designSection==="more"&&timelineOpen;designNavigate("more");setTimelineOpen(!alreadyOpen);}
                 else {setTimelineOpen(old=>!old);setPanelOpen(false);}
               }}
              onFocus={() => void toggleFocus()}
            />);
  const designLens=(<div className="v17-lens-overlay" data-veto-lens data-v46-lens-state={lensOpen ? "open" : "closed"}>
                <button type="button" ref={lensTriggerRef} className="v17-lens-trigger"
                  aria-expanded={lensOpen}
                  aria-label={ru ? "Открыть объяснение VETO LENS" : "Open VETO LENS explanation"}
                  onClick={() => {
                    if (lensOpen) {
                      setLensOpen(false);
                    } else {
                      if (!selected && discoveryObject) inspect(discoveryObject.id, false, false);
                      setTimelineOpen(false);
                      setChartMoreOpen(false);
                      setChartModeOpen(false);
                      if(!designActive)setPanelOpen(false);
                      setMoreOpen(false);
                      setLensExpanded(false);
                      setLensOpen(true);
                    }
                  }}
                >
                  <Activity size={15} aria-hidden="true" />
                  <strong>{designActive?(ru?"Объяснение объекта":"Object explanation"):"VETO LENS"}</strong>
                  {!designActive&&<span>{ru ? "Почему?" : "Why?"}</span>}
                  <ChevronDown size={13} aria-hidden="true" />
                </button>
                {lensOpen && (
                  <div className="v17-lens-explanation" role="region"
                    data-v65-lens-expanded={lensExpanded ? "true" : "false"}
                    aria-label={ru ? "Объяснение выбранной структуры" : "Selected structure explanation"}>
                    <div className="v17-lens-explanation-head">
                      <span>{ru ? "ОБЪЯСНЕНИЕ РЫНКА" : "MARKET EXPLANATION"}</span>
                      <button type="button" aria-label={ru ? "Закрыть объяснение" : "Close explanation"}
                        onClick={() => setLensOpen(false)}><X size={15} /></button>
                    </div>
                    {selected && selectedExplanation ? (
                      <>
                        <div className="v17-lens-explanation-title">
                          <strong>{chartObjectLabel(selected, ru)}</strong>
                          <b>{fmt(selected.price)}</b>
                        </div>
                        <div className="v46-lens-summary">
                          <span>{selected.kind === "structure_event"
                            ? (ru ? "ПОЧЕМУ ЭТО СОБЫТИЕ?" : "WHY THIS EVENT?")
                            : (ru ? "ПОЧЕМУ ЭТОТ УРОВЕНЬ" : "WHY THIS LEVEL")}</span>
                          <p>{selectedExplanation.conclusion}</p>
                          {selected.kind === "structure_event" && (
                            <p className="v63-lens-safety" data-v63-structure-explanation>
                              {ru
                                ? "Это наблюдение по закрытым свечам. SHIFT? означает лишь кандидата изменения структуры — не подтверждённый разворот и не сигнал сделки. Проверь время подтверждения и исходные свечи во вкладке «Все доказательства»."
                                : "This is an observed closed-bar event. SHIFT? denotes a candidate change, not a confirmed reversal or trade signal. Inspect confirmation time and original bars under Full evidence."}
                            </p>
                          )}
                        </div>
                        {lensPassport && <div className="v70-proof" data-v70-passport
                          data-v70-proof-state={lensPassport.state}
                          data-v70-proof-replay={lensPassport.replayReconstruction?"true":"false"}>
                          <div className="v70-proof-head">
                            <strong>{ru?"ПАСПОРТ ДОКАЗАТЕЛЬСТВА":"EVIDENCE PASSPORT"}</strong>
                            <span>{lensPassport.state==="CONFIRMED"
                              ? (ru?"ПОДТВЕРЖДЕНО":"VERIFIED")
                              : lensPassport.state==="CANDIDATE"
                              ? (ru?"ТОЛЬКО КАНДИДАТ":"CANDIDATE ONLY")
                              : (ru?"НЕТ ПОДТВЕРЖДЕНИЯ":"WITHHELD")}</span>
                          </div>
                          {lensPassport.state==="WITHHELD" ? <p>
                            {ru?lensPassport.finding.ru:lensPassport.finding.en}
                          </p> : <>
                            <p>{ru?lensPassport.finding.ru:lensPassport.finding.en}</p>
                            <div className="v70-proof-facts">
                              <span>{ru?"Опоры":"Anchors"}: <b>{lensPassport.anchorCount}</b></span>
                              <span>{ru?"Подтверждено":"Confirmed"}: <b>
                                {new Date(lensPassport.confirmedAt!).toISOString().slice(0,16).replace("T"," ")} UTC
                              </b></span>
                              <span>{ru?"Срез":"Snapshot"}: <b>
                                {new Date(lensPassport.latestCloseTime!).toISOString().slice(0,16).replace("T"," ")} UTC
                              </b></span>
                            </div>
                            <small>{lensPassport.source}
                              {" · "}{lensPassport.replayReconstruction
                                ? (ru?"Историческая реконструкция":"Historical reconstruction")
                                : (ru?"Закрытые свечи":"Closed candle snapshot")}
                            </small>
                            <p className="v70-proof-limitation">
                              {ru?lensPassport.limitation.ru:lensPassport.limitation.en}
                            </p>
                          </>}
                        </div>}
                        {professionalPreview&&<VetoChartTechnicalEvidence result={result} context={{symbol,interval,source:candleSource,asOf}} registry={objects} selectedId={selected.id} visibleClose={displayedWindow.rows.at(-1)?.closeTime??null} trusted={selectedIdentityReady&&!liveSourceUntrusted} ru={ru} replaying={!!replay}/>}
                        <small className="v46-lens-invalidation">
                          {ru ? "Условие отмены: " : "Invalidation: "}
                          {selectedExplanation.invalidation}
                        </small>
                        <button type="button" className="v65-lens-expand"
                          data-v65-lens-expand
                          aria-expanded={lensExpanded}
                          onClick={() => setLensExpanded(value => !value)}>
                          {lensExpanded
                            ? (ru ? "Свернуть объяснение" : "Collapse explanation")
                            : (ru ? "Читать полностью" : "Read full explanation")}
                          <ChevronDown size={14} aria-hidden="true"/>
                        </button>
                        <div className="v17-lens-explanation-actions">
                          <span data-v70-evidence-verdict={lensPassport?.state??"WITHHELD"}>
                            <i aria-hidden="true" />{lensPassport?.state==="WITHHELD"
                              ? (ru?"Требуется проверка":"Verification required")
                              : (ru?"Проверяемые свечные данные":"Verifiable candle evidence")}</span>
                          <button type="button" onClick={() => openTab("evidence")}>
                            {ru ? "Все доказательства" : "Full evidence"} <ArrowUpRight size={13} />
                          </button>
                        </div>
                      </>
                    ) : (
                      <p>{ru
                        ? "Нажми на линию, зону или событие структуры. VETO покажет факты, известные на выбранном срезе."
                        : "Tap a line, zone or structure event for evidence available at this observed snapshot."}</p>
                    )}
                  </div>
                )}
              </div>);
  const designHud=((designActive||view.mode!=="clean") && !researchOnlySelected && <VetoChartsV137DecisionHud context={context} ru={ru} embedded={designActive}
                {...(professionalPreview?{riskMarketKind:selectedVerifiedMarket?.assetClass==="crypto"&&["USD","USDC","USDT"].includes(selectedVerifiedMarket.quote)?selectedVerifiedMarket.kind:null}:{})}
                nearest={marketRead.nearest?.scenario ?? null}
                dismissForOtherSurface={decisionHudDismissed}
                onExpandedChange={expanded=>{
                  if(!expanded)return;
                  setLensOpen(false);setLensExpanded(false);setPanelOpen(false);
                  setMoreOpen(false);setChartMoreOpen(false);setChartModeOpen(false);
                }}
                onScenario={showScenarioOnChart} paperEnabled={memberExperienceEnabled}
                {...(professionalPreview?{verifiedPaperContext:marketCapabilities.paperBot&&!liveSourceUntrusted}:{})}
                onReviewPaper={receipt=>{
                  if(!memberExperienceEnabled||(professionalPreview&&(!marketCapabilities.paperBot||liveSourceUntrusted||replay||extendedResearch))||receipt.symbol!==symbol||
                     receipt.chartSliceKey!==activeChartSliceKey)return;
                  setPaperReview(receipt);
                  setFocusedPaperRunId(null);
                  setAutoTradeOpen(true);
                  setMoreOpen(false);
                  setPanelOpen(false);
                  setTimelineOpen(false);
                }}/>);
  const designCatalog=(<details className="vc166-sources" data-v166-sources="true" data-catalog={catalogStatus}>
          <summary>
            <strong>{ru?"Источники рынка":"Market sources"}</strong>
            <small>{ru?"Каталог инструментов":"Instrument catalog"}</small>
            <span>{catalogStatus==="loading"?(ru?"Загрузка":"Loading"):
              catalogStatus==="ready"?(ru?"КАТАЛОГ ПОЛНЫЙ":"CATALOG READY"):
              (ru?"КАТАЛОГ НЕПОЛНЫЙ":"PARTIAL CATALOG")}</span>
          </summary>
          <div className="vc166-sources-grid">
            {([
              {id:"hlPerp",label:"Hyperliquid Perpetual",
                count:markets.filter(m=>m.venue==="Hyperliquid"&&m.kind==="perp"&&!m.dex).length},
              {id:"hlSpot",label:"Hyperliquid Spot",
                count:markets.filter(m=>m.venue==="Hyperliquid"&&m.kind==="spot").length},
              {id:"hip3",label:"HIP-3 Perpetual",
                count:markets.filter(m=>!!m.dex).length},
              {id:"binanceSpot",label:"Binance Spot",
                count:markets.filter(m=>m.venue==="Binance"&&m.kind==="spot").length},
              {id:"binanceUsdm",label:"Binance USD-M",
                count:markets.filter(m=>m.venue==="Binance"&&m.kind==="perp").length},
            ] as const).map(feed=>{
              const status=catalogSources?.[feed.id]??(catalogStatus==="loading"?"loading":"unavailable");
              return <div key={feed.id}
              data-source-state={status==="ready"?"verified":status==="loading"?"loading":"missing"}>
              <strong>{feed.label}</strong>
              <span>{sourceStatusLabel(status,ru)}</span>
              {(status==="ready"||status==="partial")&&
                <span>{feed.count} {ru?"инструментов":"instruments"}</span>}
            </div>})}
          </div>
          <div className="vc166-sources-foot">
            <p>{ru?"Свечи выбранного рынка ":"Selected market candles "}
              <strong>{symbol} · {interval.toUpperCase()} · {replaying?(ru?"История":"Replay"):
                current.failed?(ru?"Ошибка источника":"Source error"):
                current.pending?(ru?"Обновляются":"Updating"):
                result.status==="READY"?(ru?"Закрытия проверены":"Closed bars verified"):
                result.status==="STALE"?(ru?"Устарели":"Stale"):(ru?"Недостаточно данных":"Insufficient")}</strong>
              {!binanceSelected && (ru?". Сделки и стакан проверяются отдельно в «Потоке».":". Trade and book freshness are shown separately in Flow.")}
              {selectedVerifiedMarket?.dex && (ru?" · HIP-3 — контракты, не реальные акции.":" · HIP-3 contracts are not shares.")}</p>
            <button type="button" onClick={()=>setCatalogReload(v=>v+1)}>
              {ru?"Перепроверить источники":"Recheck sources"}
            </button>
          </div>
        </details>);
  // Panning through earlier bars does not change the analysis cutoff. Keep
  // the notice in the existing scale row so that the plot never moves during
  // a drag or acquires a deferred height change on the next focus transition.
  const footerProvenance = designActive && !nativePrimaryActive && (workspace.size === 1 || focus);
  const historyInfoId = useId();
  const historyText = ru
    ? "История · автоматические объекты учитывают текущий срез, включая более поздние свечи. Для анализа на выбранную дату используйте Replay."
    : "History · objects use the current snapshot, including later bars. Use Replay to avoid look-ahead.";
  const latestLabel = ru
    ? "К последней закрытой свече, сохранив масштаб"
    : "Go to last closed candle without changing zoom";
  const historyNotice = !replay && result.status === "READY" && view.viewport.endTime != null &&
    result.lastCloseTime != null && view.viewport.endTime < result.lastCloseTime && (
      <div className={footerProvenance ? "vi-plot-history" : "v10-integrity-banner"}
        role="status" data-viewport-provenance="current-snapshot">
        {footerProvenance ? <>
          <button type="button" className="vi-history-info" popoverTarget={historyInfoId}
            title={historyText} aria-label={historyText}>
            <Clock3 size={15} aria-hidden="true" />
            <span>{ru ? "История" : "History"}</span>
            <span>{ru ? " · Анализ учитывает более поздние свечи" : " · Analysis includes later bars"}</span>
          </button>
          <div popover="auto" className="vi-history-explanation" id={historyInfoId}>{historyText}</div>
        </> : <span>{historyText}</span>}
        <button type="button" className="v10-integrity-return" title={latestLabel} aria-label={latestLabel}
          onClick={() => setView({ viewport: { ...view.viewport, endTime: null } })}>
          <SkipForward size={13} aria-hidden="true" />
          <span>{ru ? "К последней свече" : "Latest closed"}</span>
        </button>
      </div>
    );
  const renderNative=(primary:boolean)=>(<VetoTerminalNativePreview result={result} objects={visible}
                  context={{symbol,interval,source:candleSource,asOf}} sliceKey={activeChartSliceKey}
                  viewport={view.viewport} selectedId={selected?.id??null} studies={view.studies??[]} ru={ru}
                  {...(primary&&rangeScope?{rangeControls:{venue:candleVenue,scope:rangeScope,selection:selectedRange,blocked:candleInspectionBlocked||drawingTool!=="cursor"||(!replay&&(current.pending||current.failed)),span:nativeCandleSpan(candleVenue,interval),request:evidenceNavigation?.scope===rangeScope?evidenceNavigation:null,failed:evidenceNavigationNotice?.scope===rangeScope&&evidenceNavigationNotice.failed===true,onBoundary:selectRangeBoundary,onClear:clearRange,onAsk:askRange,onConsumed:consumeEvidenceNavigation,...(copilotPointAvailable?{onPointAsk:askSelectedCandle}:{})}}:{})}
                  drawings={drawings} selectedDrawingId={selectedDrawingId} registry={objects}
                  scenario={view.mode==="clean"?null:scenario} replaying={!!replay}
                  ema={view.mode!=="clean"&&view.layers.includes("ema")} liveMidPrice={liveMid?.value??null} theme={terminalTheme} openCandle={openCandle}
                  interactive={primary||nativeInteractive} primary={primary} onRendererError={primary?restoreSvg:undefined} canEditDrawings={!replay&&!storageError&&storageReady}
                  onViewport={onViewport} onEvidence={id=>inspect(id,false,false)} onScenarioDismiss={()=>setSelectedScenario(null)}
                  onDrawingMove={updateDrawingAnchor} drawingTool={replay||storageError||!storageReady||!canAddDrawing?"cursor":drawingTool}
                  canAddDrawing={canAddDrawing} magnet={magnet} onDrawingTool={selectDrawingTool} onCreateDrawing={createDrawing}
                  {...(!replay&&workspace.size>1&&workspace.linked?{linkedTimeCursor:workspaceCursorState?.owner==="native"?null:workspaceCursor,onTimeCursor:nativeWorkspaceCursor}:{})}
                  canReplayAt={stamp=>canReplay&&(replay?.rows??closed).findIndex(row=>row.closeTime===stamp)>=replayMin}
                  onReplay={stamp=>startReplay(stamp)}
                  planPrices={planReady&&toolsExpanded&&planEditing?planPrices:null}
                  helixMarker={markedHelixCandle?activeHelixMarker:null} onPlanPrice={setPlanPrice}
                  onHelixMarker={()=>{helixDecisionRef.current?.scrollIntoView({block:"nearest"});helixDecisionRef.current?.focus({preventScroll:true});}}
                  onDrawingSelect={id=>{const d=drawings.find(item=>item.id===id);if(!d||d.hidden)return;setSelectedDrawingId(id);setEditPrices(d.points.map(p=>drawingPriceText(p.price)));setView({selectedId:null});setLensOpen(false);}}/>);
  return (
    <div
      ref={workspaceRef}
      className={`v10-workspace layout-${researchActive||(professionalPreview && layout === "rail" && professionalDockSpace === "stacked") ? "dock" : layout}${focus ? " is-focused" : ""}${inspectorCollapsed ? " inspector-collapsed" : ""}${analysisFullscreen ? " analysis-fullscreen" : ""}`}
      data-professional-preview={professionalPreview ? "true" : undefined}
      data-chart-coin={selectedIdentityReady?symbol:undefined} data-closed-ready={result.status==="READY"&&!liveSourceUntrusted}
      data-professional-product={productionProfessional ? "true" : undefined}
      data-terminal={designActive?dock:designRecovery&&researchActive?"chart":undefined}
      data-terminal-tab={designActive?tab:undefined}
      data-vcd-fold-share={designActive?foldPanelShare:undefined}
      data-terminal-split={designActive?splitDock:undefined}
      data-terminal-history={designActive&&timelineOpen?"open":undefined}
      data-vcd-review={designActive?"true":undefined}
      data-vcd-section={designActive?designSection:undefined}
      data-vcd-size={designActive?designSize:undefined}
      data-vcd-context={designActive&&panelOpen?"open":undefined}
      data-vcd-research-controls={designRecovery&&researchActive?"true":undefined}
      data-vcd-overlay={designRecovery&&researchActive?(assetOpen?"asset":timeframeOpen?"timeframe":toolsExpanded?"settings":"none"):designActive?(assetOpen?"asset":quickOpen?"quick":moreOpen?"more":toolsExpanded?"settings":panelOpen?"inspector":chartMoreOpen?"chart-more":chartModeOpen?"chart-mode":timeframeOpen?"timeframe":"none"):undefined}
      data-vcd-desktop={designActive?designDesktop??"none":undefined}
      data-vcp-primary-renderer={professionalPreview&&!researchActive?(nativePrimaryActive?"canvas":"svg"):undefined}
      data-vcp-active-interval={extendedResearch??interval}
      data-vcp-research-active={researchActive?"true":undefined}
      data-vcp-tools-expanded={professionalPreview ? String(toolsExpanded) : undefined}
      data-vcp-dock-space={professionalPreview ? professionalDockSpace : undefined}
      data-workspace-mode={researchActive?extendedView!.mode:view.mode}
      data-v60-display-mode={v60VisualMode(researchActive?extendedView!.mode:view.mode)}
      data-theme={terminalTheme}
      data-mobile-ux-version="v46"
      data-v92-terminal="visual-refresh" data-v93-ux="quick-focus"
      data-v97-scenario-ux="chart-bridge" data-v98-focus="one-touch-navigation"
    >
      <VetoTerminalHeader actions={<>
        {designActive&&<nav className="vt-destinations" aria-label={ru?"Разделы терминала":"Terminal sections"}>
          {([["intelligence",Activity],["decisions",PanelsTopLeft],["live",Radio],["more",ToolGrid]] as const).map(([name,Icon])=>{
            const label=name==="more"?(ru?"Инструменты":"Tools"):designLabel(name);
            const current=dock===name&&(name!=="intelligence"||tab!=="ask");
            return <button type="button" key={name} data-terminal-open={name} title={label} aria-label={label}
              aria-pressed={current} onClick={()=>current?closePanel():designNavigate(name)}>
              <Icon size={16}/><span>{label}</span>
            </button>
          })}
        </nav>}
        {!researchActive&&<>
        {(currentContinuityAllowed(replay,requestedClose??linkedReplayClose,selectedIdentityReady&&!linkedReplayError&&!savedMarketLinkError)&&["BTC","ETH"].includes(symbol)&&["15m","1h","4h"].includes(interval)) && <SynapseEntry context={synapseContext(ru,symbol,interval)}/>}
        <Link to="/academy" className="v18-academy-entry"
          aria-label={ru ? "Открыть VETO Academy" : "Open VETO Academy"}
          title={labels.academyTitle}>
          <BookOpen size={16}/><span>ACADEMY</span>
        </Link>
        <button type="button" className="v26-quick-trigger"
          aria-label={labels.quickNav}
          aria-keyshortcuts="Control+K Meta+K"
          onClick={() => setQuickOpen(true)}>
          <Search size={15}/><span>{labels.search}</span><kbd>⌘K</kbd>
        </button>
        </>}
        <button type="button" className="v43-theme-toggle" data-v43-theme-toggle={terminalTheme}
          aria-label={terminalTheme === "dark" ? labels.switchLight : labels.switchDark}
          title={terminalTheme === "dark" ? labels.lightTheme : labels.darkTheme}
          onClick={() => chooseTerminalTheme(terminalTheme === "dark" ? "light" : "dark")}>
          <span className="v43-theme-orb" aria-hidden="true">
            <Sun className="v43-theme-sun" size={18}/>
            <Moon className="v43-theme-moon" size={18}/>
          </span>
        </button>
        {!researchActive&&<>
        <details className="v18-research-menu">
          <summary aria-label={labels.researchTools}><BookOpen size={17}/></summary>
          <div>
            {chartsProductSite&&!standaloneReview&&memberOwnerId&&currentContinuityAllowed(replay,requestedClose??linkedReplayClose,selectedIdentityReady&&!linkedReplayError&&!savedMarketLinkError)&&!extendedResearch&&<VetoSaveTodayResume owner={memberOwnerId} symbol={symbol} interval={interval} ru={ru}/>}
            {memberExperienceEnabled && currentContinuityAllowed(replay,requestedClose??linkedReplayClose,selectedIdentityReady&&!linkedReplayError&&!savedMarketLinkError) && <a className="vcom-chart-share-idea"
              href={accountAssetHref(symbol, interval) ?? "/account"}>
              <Globe2 size={15} aria-hidden="true"/>{ru ? "Анализ рынка" : "Asset intelligence"}<ArrowUpRight size={13}/>
            </a>}
            {([
              ["radar", "Market Radar"], ["memory", "Market Memory"],
              ["research", "Research Lab"],
            ] as [ChartSpace, string][]).map(([name,label]) => (
              <button type="button" key={name} onClick={(event) => {
                chooseSpace(name);
                event.currentTarget.closest("details")?.removeAttribute("open");
              }}>{label}<ArrowUpRight size={13}/></button>
            ))}
          </div>
        </details>
        <button ref={inspectorToggleRef} type="button" className="v11-inspector-toggle"
          aria-label={labels.inspector}
          aria-expanded={designActive?dock!=="chart":!inspectorCollapsed && !focus}
          aria-controls="v11-intelligence-inspector"
          onClick={() => {
            if (designActive) {
              if (dock!=="chart") closePanel(); else openTab(tab);
              return;
            }
            setInspectorCollapsed(!inspectorCollapsed && !focus);
            setPanelOpen(inspectorCollapsed || focus);
            setFocus(false);
          }}>
          {inspectorCollapsed || focus ? <PanelRightOpen size={17}/> : <PanelRightClose size={17}/>}
        </button>
        </>}
        <div className="v18-locale"><VetoLanguageSwitcher mode="compact" /></div>
        {copyMessage && <span className="v10-copy-state" role="status">{copyMessage}</span>}
        {memberExperienceEnabled ? <Link className="v18-signin vc86-terminal-signup"
          to={memberSignedIn?"/account":existingUserOnly?"/login":"/register"} data-v73-account-link
          aria-label={memberSignedIn ? labels.myAccount : labels.accessAccount}>
          <UserRound size={16}/>
          <span className="vc86-signup-desktop">{memberSignedIn ? labels.myAccount : existingUserOnly ? labels.signIn : labels.signUp}</span>
          <span className="vc86-signup-mobile">{memberSignedIn ? translate("chartNavAccount") : labels.signIn}</span>
        </Link> : <a className="v18-signin" href="/auth?next=%2Fveto-charts">
          {labels.signIn}<ArrowUpRight size={13}/>
        </a>}
      </>}/>
      {control.navigation}
      {researchActive?researchContent:<>
      <main className="v10-main">
        <VetoTerminalMarket
          professionalPreview={professionalPreview} compact={designActive} chartActions={designActive?designActions:undefined} {...(designActive?{assetOpen,onAssetOpenChange:setAssetOpen,timeframeOpen,onTimeframeOpenChange:(open:boolean)=>{setTimeframeOpen(open);if(open){setLensOpen(false);setLensExpanded(false);setAnalysisFullscreen(false);}}}:{})} ru={ru} symbol={symbol} interval={interval} result={result}
          liveMid={liveMid}
          replaying={!!replay} loading={current.pending} failed={current.failed}
          fetchedAt={replay?.fetchedAt ?? current.fetchedAt} now={clock}
          condition={view.mode!=="clean" && v104PlotVisibility!=="HISTORICAL" &&
            marketRead.state==="LIVE" ? marketRead.nearest : null}
          onMarket={chooseMarket} markets={markets}
          {...(professionalPreview&&selectedVerifiedMarket&&!replay?{onResearchTimeframe:openExtendedResearch}:{})}
          catalogStatus={catalogStatus} perpOk={perpOk} spotOk={spotOk}
          binanceSpotOk={binanceSpotOk} binanceUsdmOk={binanceUsdmOk}
          {...(catalogSources === undefined ? {} : {catalogSources})}
          onRetryCatalog={() => setCatalogReload(value => value + 1)}
          onRefresh={() => setReload((n) => n + 1)}
          onFocus={() => void toggleFocus()} focus={focus}
        />
        {activeKeyLevels&&<div className="v74-market-link-note" data-veto-key-levels-active role="status"><span>{ru?"VETO · Сильные уровни":"VETO · Key levels"} · {activeKeyLevels.ids.length} · {ru?"Временный слой":"Temporary layer"}</span><button type="button" className="vcd-section-action" onClick={()=>setKeyLevelsPlan(null)}>{ru?"Скрыть уровни VETO":"Clear VETO levels"}</button></div>}
        {storageReady&&requestedSavedMarket&&<div className="v74-market-link-note" role="status">
          {labels.linkedMarket} · {requestedSavedMarket}
          {requestedSavedInterval&&" · "+requestedSavedInterval.toUpperCase()}
        </div>}
        {savedMarketLinkError && <div className="v74-market-link-note" role="status">
          <span>{labels.linkedMarketFailed}</span>
          <button type="button" aria-label={labels.dismiss}
            onClick={()=>setSavedMarketLinkError(false)}><X size={15}/></button>
        </div>}
        {linkedReplayError && <div className="v74-market-link-note" role="status">
          <span>{ru ? "Нет подтверждённой истории для свечи по ссылке." : "Verified history for the linked candle is unavailable."}</span>
          <button type="button" aria-label={ru ? "Закрыть сообщение" : "Dismiss message"}
            onClick={() => setLinkedReplayError(false)}><X size={15}/></button>
        </div>}
        {replay && <div className="vc-chart-replay-banner" role="status">
          <span><Clock3 size={15} aria-hidden="true"/><strong>{labels.historicalReplay}</strong> · {date(result.lastCloseTime, ru)}</span>
          {designActive&&<div className="vt-transport">
            <button type="button" aria-label={playing?(ru?"Пауза":"Pause replay"):(ru?"Воспроизвести":"Play replay")} disabled={replay.index>=replay.rows.length-1} onClick={()=>setPlaying(!playing)}>{playing?<Pause size={15}/>:<Play size={15}/>}</button>
            <button type="button" aria-label={ru?"На свечу вперёд":"Next close"} disabled={replay.index>=replay.rows.length-1} onClick={()=>{setPlaying(false);setReplay(old=>old?{...old,index:Math.min(old.rows.length-1,old.index+1)}:null)}}><SkipForward size={15}/></button>
            <button type="button" aria-label={ru?"Скорость":"Playback speed"} onClick={()=>setReplaySpeed(s=>s===1?2:s===2?4:1)}>{replaySpeed}×</button>
          </div>}
          <button type="button" onClick={returnToCurrent} aria-label={labels.backToLive} title={labels.backToLive}>
            <span>{labels.backToLive}</span><span className="vi-replay-exit" aria-hidden="true">{ru?"Выйти":"Exit"}</span>
          </button>
        </div>}
        <div className="vcd-legacy-tabs"><VetoTerminalTabs ru={ru} researchOnly={researchOnlySelected}
          active={timelineOpen ? "history" :
            panelOpen && tab === "scenarios" && space === "charts" ? "scenarios" :
            panelOpen && space === "charts" ? "analysis" : "chart"}
          onChange={(target) => {
            if (target === "chart") {
              setTimelineOpen(false); setPanelOpen(false);
              setMoreOpen(false);
            } else if (target === "analysis") {
              setTimelineOpen(false); openTab("overview");
            } else if (target === "scenarios") {
              setTimelineOpen(false); openTab("scenarios");
            } else {
              setTimelineOpen((old) => !old);
              setPanelOpen(false); setMoreOpen(false);
            }
          }}
        /></div>
        <section className="v10-work-area" ref={professionalWorkAreaRef}
          style={professionalPreview ? {"--vcp-dock-width": Math.min(professionalDockWidth, professionalDockMaxWidth) + "px"} as CSSProperties : undefined}
          data-vcp-docked={professionalPreview && professionalDockSpace === "rail" && layout === "rail" && !inspectorCollapsed && !focus && !analysisFullscreen && !researchOnlySelected ? "true" : undefined}>
          <div className="v10-chart-column">
            {!designActive&&designActions}
            <div id="v16-advanced-controls" className={"v16-advanced-controls" + (toolsExpanded ? " is-expanded" : "")} data-vcd-tools={designActive?"true":undefined} data-vcd-settings-category={designActive?settingsCategory:undefined} data-vcd-settings-detail={designActive?settingsDetail:undefined}>
            {designActive&&toolsExpanded&&<header className="vcd-tools-heading">{settingsDetail&&<button className="vcd-settings-back" type="button" aria-label={ru?"Назад к категориям":"Back to categories"} onClick={returnToSettingsCategories}><ChevronLeft size={18}/></button>}<strong><span className="vcd-settings-title">{ru?"Настройки графика":"Chart settings"}</span><span className="vcd-settings-detail-title">{settingsNames[settingsCategory][ru?0:1]}</span></strong><button type="button" aria-label={ru?"Закрыть настройки":"Close settings"} onClick={()=>{setToolsExpanded(false);requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('[data-vcd-market] button[aria-controls="v16-advanced-controls"]')?.focus({preventScroll:true}));}}><X size={18}/></button></header>}
            {designActive&&toolsExpanded&&<nav className="vcd-settings-tabs" role="group" aria-label={ru?"Категории настроек":"Settings categories"}>{settingsCategories.map(category=><button key={category} type="button" data-vcd-settings-tab={category} aria-pressed={settingsCategory===category} onClick={()=>chooseSettingsCategory(category)}><span>{settingsNames[category][ru?0:1]}</span><ChevronRight size={14}/></button>)}</nav>}
            {designActive&&toolsExpanded&&<div className="vcd-settings-page" data-vcd-settings-page="appearance">
              <strong>{ru?"Тип графика":"Chart type"}</strong><div role="group" aria-label={ru?"Тип графика":"Chart type"}>{(["candles","line","area","bars"] as const).map((style,i)=><button type="button" key={style} aria-pressed={style===chartStyle} onClick={()=>setChartStyle(style)}>{(ru?["Свечи","Линия","Область","OHLC"]:["Candles","Line","Area","OHLC"])[i]}</button>)}</div>
              <strong>{ru?"Тема":"Theme"}</strong><div role="group" aria-label={ru?"Тема":"Theme"}>{(["dark","light"] as const).map(theme=><button key={theme} type="button" aria-pressed={terminalTheme===theme} onClick={()=>chooseTerminalTheme(theme)}>{theme==="dark"?(ru?"Тёмная":"Dark"):(ru?"Светлая":"Light")}</button>)}<button type="button" onClick={()=>setVetoAppearancePreference("system")}>{ru?"Как в системе":"System"}</button></div>
              <strong>{ru?"Режим отображения графика":"Chart display mode"}</strong><div role="group" aria-label={ru?"Режим отображения графика":"Chart display mode"}>{(["clean","smart","pro"] as const).map(mode=><button key={mode} type="button" aria-pressed={v60VisualMode(view.mode)===mode} onClick={()=>selectV60Mode(mode)}>{mode==="clean"?"Clean":mode==="smart"?"Smart":"Pro"}</button>)}</div>
              <VetoSmartHighlightSettings ru={ru}/>
            </div>}
            {designActive&&toolsExpanded&&<div className="vcd-settings-page" data-vcd-settings-page="scales">
              <label><input type="checkbox" checked={showPriceGrid} disabled={nativePrimaryActive} onChange={e=>setShowPriceGrid(e.currentTarget.checked)}/>{ru?"Горизонтальная сетка цен":"Horizontal price grid"}</label>
              <label><input type="checkbox" checked={showTimeGrid} disabled={nativePrimaryActive} onChange={e=>setShowTimeGrid(e.currentTarget.checked)}/>{ru?"Вертикальная сетка времени":"Vertical time grid"}</label>
              <small>{ru?"Шкалы цен и времени остаются видимыми. Настройки относятся к текущему сеансу SVG.":"Price and time labels remain visible. These preferences apply to the current SVG session."}</small>
              {nativePrimaryActive&&<button type="button" onClick={()=>setNativePrimaryRequested(false)}>{ru?"Переключить на SVG для настройки сетки":"Switch to SVG to configure grid"}</button>}
            </div>}
            {designActive&&toolsExpanded&&<div className="vcd-settings-page" data-vcd-settings-page="navigation">
              <button type="button" onClick={()=>{setToolsExpanded(false);void toggleFocus();}}>{ru?"Фокус на графике":"Chart focus"}</button>
              <button type="button" onClick={()=>{setToolsExpanded(false);designNavigate("more");setTimelineOpen(true);}}>{ru?"Машина времени":"Time Machine"}</button>
              <button type="button" onClick={()=>{setToolsExpanded(false);setReload(n=>n+1);}}>{ru?"Обновить источник":"Refresh source"}</button>
            </div>}
            <div className="v10-chart-toolbar" data-v15-chart-controls>
              <span className="vc92-terminal-release" aria-label="VETO Charts research terminal">VETO CHARTS · RESEARCH</span>
              <button type="button" className="vc93-mobile-focus"
                onClick={() => void toggleFocus()} aria-pressed={focus}
                title={focus?(ru?"Закрыть режим фокуса":"Exit focus mode")
                  :(ru?"Увеличить область графика":"Expand chart area")}>
                {focus?<Minimize2 size={17}/>:<Maximize2 size={17}/>}
                <span>{focus?(ru?"Обычный вид":"Exit focus"):(ru?"Фокус на графике":"Chart focus")}</span>
              </button>
              <h1>
                {markets.find(m => m.coin === symbol)?.base ?? symbol}
                <span> / {markets.find(m => m.coin === symbol)?.quote ?? "USD"} · {interval.toUpperCase()}</span>
              </h1>
              {!professionalPreview && <div
                className="v10-modes"
                role="group"
                aria-label={ru ? "Режим графика" : "Chart mode"}
              >
                {(["clean", "smart", "pro"] as V60VisualMode[]).map((mode) => (
                  <button
                    type="button"
                    key={mode}
                    data-v60-advanced-mode={mode}
                    aria-pressed={view.mode!=="scenarios"&&v60VisualMode(view.mode)===mode}
                    onClick={() => selectV60Mode(mode)}
                  >
                    {mode === "clean" ? (ru ? "Чистый" : "Clean") :
                      mode === "smart" ? "Smart" : (ru ? "Расширенный" : "Advanced")}
                  </button>
                ))}
              </div>}
              <button
                type="button"
                className="v10-ask-shortcut"
                disabled={researchOnlySelected && !marketCapabilities.conditionalScenarios}
                aria-label="Ask VETO"
                onClick={() => openTab("ask")}
              >
                <MessageSquare size={14} />
                <span>Ask VETO</span>
              </button>
            </div>
            {designActive&&toolsExpanded&&replay&&<div className="vcd-settings-page" data-vcd-settings-page="layout"><p role="status">{ru?"В историческом режиме доступен один график. Вернитесь к текущему рынку, чтобы изменить сетку графиков.":"Replay uses a single historical chart. Exit Replay to change the chart grid."}</p><button type="button" onClick={()=>{setToolsExpanded(false);returnToCurrent();}}>{ru?"Выйти из Replay":"Exit Replay"}</button></div>}
            {toolsExpanded && !replay && <div className="vc-chart-workspace-options" data-vcd-setting-group={designActive?"workspace":undefined} data-vcd-settings-page={designActive?"layout":undefined}>
              <label>{ru ? "Графики" : "Charts"} <select data-chart-workspace-layout
                value={workspace.size===2&&workspace.stacked?"stack":workspace.size} onChange={e => {
                  const value=e.currentTarget.value;
                  const size=value==="stack"?2:Number(value) as WorkspaceSize;
                  setWorkspace(previous => ({ ...previous,size,stacked:value==="stack" }));
                }}>
                <option value="1">{ru?"Один":"Single"}</option>
                <option value="2">{ru?"Два рядом":"Side by side"}</option>
                {designActive&&<option value="stack">{ru?"Два по вертикали":"Stacked"}</option>}
                <option value="4">{ru?"Сетка 2 × 2":"Quad"}</option>
              </select></label>
              {!designActive&&workspace.size > 1 && <label>
                <input type="checkbox" checked={workspace.linked}
                  onChange={e => {const linked=e.currentTarget.checked;setWorkspace(previous => ({ ...previous, linked }));}} />
                {ru ? "Связать курсор и время" : "Link cursor and time"}
              </label>}
            </div>}
            {designActive&&toolsExpanded&&<div className="vcd-settings-page" data-vcd-settings-page="workspace">
              <p className="vcd-workspace-save" role="status" data-vcd-workspace-save={workspaceSaveStatus}>{workspaceSaveStatus==="saved"?(ru?"Компоновка и настройки дополнительных графиков сохранены в этом браузере.":"Layout and secondary chart settings saved in this browser."):workspaceSaveStatus==="unavailable"?(ru?"Сохранение недоступно. Настройки действуют до закрытия страницы.":"Saving unavailable. Settings apply until this page is closed."):(ru?"Сохранение компоновки…":"Saving layout…")}</p>
              <label><input type="checkbox" checked={workspace.linked} disabled={workspace.size===1||!!replay} onChange={e=>{const linked=e.currentTarget.checked;setWorkspace(previous=>({...previous,linked}));}}/>{ru?"Связать время и курсор":"Link time and cursor"}</label>
              <button type="button" onClick={()=>{setToolsExpanded(false);setWorkspaceCursorState(null);setView({viewport:{...view.viewport,endTime:null}});}}>{ru?"К последним свечам основного графика":"Primary chart to latest"}</button>
            </div>}
            {designActive&&toolsExpanded&&nativePrimaryActive&&<div className="vcd-settings-page" data-vcd-settings-page="export"><p role="status">{ru?"Экспорт доступен для SVG-графика.":"Export is available for the SVG chart."}</p><button type="button" onClick={()=>{setNativePrimaryRequested(false);}}>{ru?"Переключить на SVG":"Switch to SVG"}</button></div>}
            {toolsExpanded && !nativePrimaryActive && <div className="vc-chart-workspace-options" data-chart-export data-vcd-setting-group={designActive?"export":undefined} data-vcd-settings-page={designActive?"export":undefined}>
              <button type="button" disabled={!displayedWindow.rows.length} onClick={() => void exportPlot("png")}>
                <Download size={14} aria-hidden="true" /> PNG
              </button>
              <button type="button" disabled={!displayedWindow.rows.length} onClick={() => void exportPlot("svg")}>
                <Download size={14} aria-hidden="true" /> SVG
              </button>
              {plotExportError && <span role="status">{ru ? "График не удалось экспортировать." : "Chart export failed."}</span>}
            </div>}
            {toolsExpanded && <>
              <div className="vcd-settings-wrap" data-vcd-settings-page={designActive?"indicators":undefined}><VetoChartStudies owner={memberOwnerId} key={key} studies={view.studies} ru={ru}
                onChange={studies => setView({ studies })} /></div>
              <div className="vcd-settings-wrap" data-vcd-settings-page={designActive?"navigation":undefined}>{!replay && chartsWorkstationCloudReady && <VetoChartPriceAlerts key={key + ":" + memberOwnerId} ru={ru} symbol={symbol} interval={interval}
                verified={selectedIdentityReady} signedIn={memberSignedIn} />}</div>
              {!designActive&&positionPlanner}
              {!designActive&&helixJournal}
            </>}
            <div className={"v10-drawing-toolbar" + (toolsExpanded ? " v15-tools-open" : "")}>
              <button type="button" className="v15-tools-toggle" aria-expanded={toolsExpanded}
                aria-label={ru ? "Показать инструменты графика" : "Show chart tools"}
                onClick={() => setToolsExpanded((previous) => !previous)}>
                <Layers3 size={16} />
                <span>{ru ? "Инструменты" : "Tools"}</span>
                <ChevronDown size={13} />
              </button>
              <div role="group" data-vcd-settings-page={designActive?"drawings":undefined} aria-label={ru ? "Ручные инструменты" : "Manual tools"}>
                {(
                  [
                    ["cursor", MousePointer2, drawingsText.selectPan],
                    ["horizontal", Crosshair, drawingsText.manualLevel],
                    ["trendline", TrendingUp, drawingsText.manualTrend],
                  ] as const
                ).filter(()=>!designActive).map(([tool, Icon, label]) => (
                  <button
                    type="button"
                    key={tool}
                    aria-label={label}
                    title={label}
                    aria-pressed={drawingTool === tool && !replay && !storageError && storageReady}
                    disabled={(!!replay || storageError || !storageReady || !canAddDrawing) && tool !== "cursor"}
                    onClick={() => selectDrawingTool(tool)}
                  >
                    <Icon size={16} />
                  </button>
                ))}
                <select className="veto-chart-drawing-kind" value={drawingTool === "cursor" || drawingTool === "horizontal" || drawingTool === "trendline" ? "" : drawingTool}
                  aria-label={drawingsText.moreTools}
                  disabled={!!replay || storageError || !storageReady || !canAddDrawing} onChange={event => {
                    const { value } = event.target;
                    selectDrawingTool(isDrawingKind(value) ? value : "cursor");
                  }}>
                  <option value="">{drawingsText.moreDrawings}</option>
                  {Object.entries(DRAWING_TOOLS).filter(([kind]) => kind !== "horizontal" && kind !== "trendline")
                    .map(([kind]) => <option key={kind} value={kind}>{kindLabels[kind as DrawingKind]}</option>)}
                </select>
                <button type="button" aria-pressed={magnet} onClick={() => setMagnet(value => !value)}
                  title={drawingsText.snapOhlc}
                  aria-label={drawingsText.snapOhlc}>{drawingsText.snap}</button>
                {!designActive&&<>
                <span className="v10-divider" />
                <button
                  type="button"
                  aria-label={drawingsText.undo}
                  disabled={!!replay || storageError || !storageReady || !history.past.length}
                  onClick={() => changeDrawingHistory(undoDrawingHistory)}
                >
                  <Undo2 size={15} />
                </button>
                <button
                  type="button"
                  aria-label={drawingsText.redo}
                  disabled={!!replay || storageError || !storageReady || !history.future.length}
                  onClick={() => changeDrawingHistory(redoDrawingHistory)}
                >
                  <Redo2 size={15} />
                </button>
                </>}
              </div>
              <details className="v10-user-drawings-menu" data-vcd-settings-page={designActive?"drawings":undefined} ref={drawingsMenuRef}>
                <summary
                  aria-label={`${drawingsText.myDrawings}: ${drawings.length}`}
                >
                  <TrendingUp size={13} />
                  <span>{drawingsText.myDrawings}</span>
                  <strong>{drawings.length}</strong>
                  <ChevronDown size={12} />
                </summary>
                <div className="v10-user-drawings-list">
                  {designActive&&<p className="vcd-drawing-storage" role="status" data-vcd-drawing-storage={storageError?"unavailable":storageReady?"local":"loading"}>{storageError?(ru?"Сохранение недоступно. Изменения заблокированы.":"Storage unavailable. Edits disabled."):storageReady?(ru?"Хранятся в этом браузере · актив и таймфрейм":"Stored in this browser · asset and timeframe"):(ru?"Загрузка рисунков…":"Loading drawings…")}</p>}
                  {drawings.length === 0 ? (
                    <p>{drawingsText.empty}</p>
                  ) : (
                    drawings.map((drawing) => {
                      const available = displayableDrawingIds.has(drawing.id);
                      return (
                        <div
                          key={drawing.id}
                          data-drawing-row={drawing.id}
                          data-missing-anchor={!available&&!drawing.hidden ? "true" : "false"}
                          data-vcd-drawing-hidden={drawing.hidden?"true":"false"}
                          data-vcd-drawing-locked={drawing.locked?"true":"false"}
                        >
                          <button
                            type="button"
                            aria-label={drawingsText.edit + " " + drawing.id}
                            disabled={!!replay || storageError || !storageReady || !!drawing.hidden}
                            onClick={() => {
                              setSelectedDrawingId(drawing.id);
                              setEditPrices(drawing.points.map((point) => drawingPriceText(point.price)));
                              setDrawingTool("cursor");
                              if (drawingsMenuRef.current) drawingsMenuRef.current.open = false;
                              if(designActive)setToolsExpanded(false);
                            }}
                          >
                            <span>
                              {kindLabels[drawing.kind]}
                            </span>
                            <strong>{fmt(drawing.points[0]?.price)}</strong>
                            {!available && !drawing.hidden && (
                              <small>{drawingsText.anchors}</small>
                            )}
                          </button>
                          <button type="button" disabled={!!replay || storageError || !storageReady || !canAddDrawing}
                            onClick={() => {
                              const copy = { ...drawing, id: crypto.randomUUID(), locked: false, hidden: false };
                              changeDrawingHistory(old => commitDrawingHistory(old, [...old.present, copy]));
                              setSelectedDrawingId(copy.id);
                              setEditPrices(copy.points.map(point => drawingPriceText(point.price)));
                              if(designActive){if(drawingsMenuRef.current)drawingsMenuRef.current.open=false;setToolsExpanded(false);}
                            }}>{drawingsText.duplicate}</button>
                          <button type="button" disabled={!!replay || storageError || !storageReady}
                            aria-pressed={!!drawing.hidden} aria-label={(drawing.hidden?drawingsText.show:drawingsText.hide) + " " + drawing.id}
                            onClick={()=>toggleDrawingFlag(drawing.id,"hidden")}>
                            {drawing.hidden ? drawingsText.show : drawingsText.hide}
                          </button>
                          <button type="button" disabled={!!replay || storageError || !storageReady}
                            aria-pressed={!!drawing.locked} aria-label={(drawing.locked?drawingsText.unlock:drawingsText.lock) + " " + drawing.id}
                            onClick={()=>toggleDrawingFlag(drawing.id,"locked")}>
                            {drawing.locked ? drawingsText.unlock : drawingsText.lock}
                          </button>
                          <button
                            type="button"
                            className="v10-user-drawings-delete"
                            aria-label={drawingsText.delete + " " + drawing.id}
                            disabled={!!replay || storageError || !storageReady}
                            onClick={() => {
                              changeDrawingHistory((old) =>
                                commitDrawingHistory(
                                  old,
                                  old.present.filter((d) => d.id !== drawing.id),
                                ),
                              );
                              if (selectedDrawingId === drawing.id) setSelectedDrawingId(null);
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </details>
              <details className="v10-layer-menu" data-vcd-settings-page={designActive?"layers":undefined}>
                <summary>
                  <Layers3 size={14} />
                  {drawingsText.layers}
                  <ChevronDown size={12} />
                </summary>
                <div>
                  <label>
                    <input
                      type="checkbox"
                      checked={view.mode === "forensic"}
                      onChange={() =>
                        setView({ mode: view.mode === "forensic" ? "intelligence" : "forensic" })
                      }
                    />
                    {drawingsText.forensic}
                  </label>
                  {V60_LAYER_OPTIONS.map(({id:l,ru:labelRu,en:labelEn})=>(
                    <label key={l}>
                      <input type="checkbox" checked={view.layers.includes(l)}
                        data-vcp-layer={l}
                        onChange={()=>setView(toggleV60Layer(view,l,selected?chartObjectLayer(selected):null,objects.find(o=>o.kind==="fibonacci")?.id??null))}/>
                      {ru?labelRu:labelEn}
                    </label>
                  ))}                </div>
              </details>
              <span className="v10-layer-summary" data-vcd-settings-page={designActive?"layers":undefined}>
                {view.mode === "clean"
                  ? ru
                    ? "Свечи и ваши рисунки"
                    : "Candles & user drawings"
                  : `${visible.length} ${ru ? "объекта" : "objects"}`}
              </span>
            </div>
            </div>
            {selectedDrawing && !selectedDrawing.hidden && !replay && (
              <form
                className="v10-drawing-editor"
                data-vcd-drawing-editor={designActive?(drawingEditorExpanded?"expanded":"compact"):undefined}
                key={selectedDrawing.id}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (storageError || !storageReady || selectedDrawing.locked || selectedDrawing.hidden) return;
                  const prices = selectedDrawing.points.map((point,i)=>resolveDrawingEditorPrice(editPrices[i],point.price,selectedVerifiedMarket));
                  if (
                    prices.length !== selectedDrawing.points.length ||
                    prices.some((p) => !Number.isFinite(p) || p <= 0)
                  )
                    return;
                  changeDrawingHistory((old) =>
                    commitDrawingHistory(
                      old,
                      old.present.map((d) =>
                        d.id === selectedDrawing.id && !d.locked && !d.hidden
                          ? { ...d, points: d.points.map((p, i) => ({ ...p, price: prices[i]! })) }
                          : d,
                      ),
                    ),
                  );
                }}
              >
                <div className="v84-drawing-cycle" role="group"
                  aria-label={ru?"Переключение ручных линий":"Cycle saved drawings"}>
                  <span>{designActive?DRAWING_TOOLS[selectedDrawing.kind][ru?"ru":"en"]:(ru?"Ручной рисунок":"User drawing")}</span>
                  <button type="button" data-v84-drawing-prev="true"
                    title={ru?"Предыдущая видимая линия":"Previous visible drawing"}
                    aria-label={ru?"Предыдущая видимая линия":"Previous visible drawing"}
                    disabled={displayableDrawingIds.size<2}
                    onClick={()=>{
                      const id=v84NextVisibleDrawingId(drawings.map(d=>d.id),
                        displayableDrawingIds,selectedDrawing.id,-1);
                      const next=drawings.find(d=>d.id===id);
                      if(next){
                        setSelectedDrawingId(next.id);
                        setEditPrices(next.points.map(p=>drawingPriceText(p.price)));
                        setDrawingTool("cursor");
                      }
                    }}><ChevronLeft size={15}/></button>
                  <small aria-live="polite" data-v84-drawing-position="true">{
                    Array.from(displayableDrawingIds).indexOf(selectedDrawing.id)+1
                  } / {displayableDrawingIds.size}</small>
                  <button type="button" data-v84-drawing-next="true"
                    title={ru?"Следующая видимая линия":"Next visible drawing"}
                    aria-label={ru?"Следующая видимая линия":"Next visible drawing"}
                    disabled={displayableDrawingIds.size<2}
                    onClick={()=>{
                      const id=v84NextVisibleDrawingId(drawings.map(d=>d.id),
                        displayableDrawingIds,selectedDrawing.id,1);
                      const next=drawings.find(d=>d.id===id);
                      if(next){
                        setSelectedDrawingId(next.id);
                        setEditPrices(next.points.map(p=>drawingPriceText(p.price)));
                        setDrawingTool("cursor");
                      }
                    }}><ChevronRight size={15}/></button>
                </div>
                {designActive&&<button type="button" data-vcd-drawing-details aria-expanded={drawingEditorExpanded} onClick={()=>setDrawingEditorExpanded(v=>!v)}>{ru?"Координаты":"Coordinates"} <ChevronDown size={13}/></button>}
                {designActive&&<button type="button" data-vcd-drawing-lock aria-pressed={!!selectedDrawing.locked} disabled={storageError||!storageReady} onClick={()=>toggleDrawingFlag(selectedDrawing.id,"locked")}>{selectedDrawing.locked?drawingsText.unlock:drawingsText.lock}</button>}
                {designActive&&<button type="button" data-vcd-drawing-hide disabled={storageError||!storageReady} onClick={()=>toggleDrawingFlag(selectedDrawing.id,"hidden")}>{drawingsText.hide}</button>}
                <div className="vcd-drawing-fields" hidden={designActive&&!drawingEditorExpanded}>
                <small className="v10-manual-edit-hint">
                  {selectedDrawing.points.length===2
                    ? ru
                      ? "Опоры A/B: тяните на графике или используйте стрелки. Ctrl+Z — отмена."
                      : "Drag A/B on the chart or use arrow keys. Ctrl+Z to undo."
                    : ru
                      ? "Перетащите опору A для изменения уровня."
                      : "Drag anchor A to move the level."}
                </small>
                {selectedDrawing.points.map((p, i) => (
                  <label className="v10-manual-edit-field" key={i}>
                    <span>
                      {String.fromCharCode(65 + i)} · {date(p.time, ru)}
                    </span>
                    <input
                      aria-label={(ru ? "Цена опоры " : "Anchor price ") + (i + 1)}
                      type="number"
                      step="any"
                      min="0"
                      disabled={selectedDrawing.locked}
                      value={editPrices[i] ?? drawingPriceText(p.price)}
                      onChange={(e) =>
                        setEditPrices((old) =>
                          selectedDrawing.points.map((point, j) =>
                            j === i ? e.target.value : (old[j] ?? drawingPriceText(point.price)),
                          ),
                        )
                      }
                    />
                  </label>
                ))}
                <button type="submit" disabled={storageError || !storageReady || selectedDrawing.locked}>
                  {ru ? "Сохранить" : "Save"}
                </button>
                </div>
                <button
                  type="button"
                  aria-label={ru ? "Удалить рисунок" : "Delete drawing"}
                  disabled={storageError || !storageReady}
                  onClick={() => {
                    changeDrawingHistory((old) =>
                      commitDrawingHistory(
                        old,
                        old.present.filter((d) => d.id !== selectedDrawing.id),
                      ),
                    );
                    setSelectedDrawingId(null);
                  }}
                >
                  <Trash2 size={14} />
                </button>
                <button
                  type="button"
                  aria-label={ru ? "Закрыть редактор" : "Close editor"}
                  onClick={() => setSelectedDrawingId(null)}
                >
                  <X size={14} />
                </button>
              </form>
            )}
            {designActive && drawn && !panelOpen && !focus && designSection === "chart" && (
              <button type="button" className="vi-plot-receipt" data-plot-receipt
                onClick={() => openTab("ask")}>
                <strong>{ru ? "Нанесено" : "Applied"}</strong>
                <span>{drawn.detail}</span>
                <MessageSquare size={15} aria-hidden="true" />
              </button>
            )}
            {(result.status !== "READY" || replay) && (
              <div
                className={"v10-integrity-banner " + (replay ? "historical" : "")}
                role="status"
                data-replay-integrity={replay ? result.status : undefined}
                data-source-state={
                  !replay
                    ? current.failed
                      ? "error"
                      : current.pending
                        ? "loading"
                        : result.status.toLowerCase()
                    : undefined
                }
              >
                {replay
                  ? result.status !== "READY"
                    ? ru
                      ? "Исторические данные неполные или недостоверные · расчёт заблокирован. Проверьте свечи и контрольную точку."
                      : "Historical candles are incomplete or unverified · analysis withheld. Check source bars and cursor."
                    : ru
                      ? "Историческая реконструкция · будущие свечи и ручные рисунки скрыты"
                      : "Historical reconstruction · future bars and user drawings excluded"
                  : current.failed
                    ? ru
                      ? "Ошибка источника. Аналитические действия отключены."
                      : "Source error. Analytical actions disabled."
                    : current.pending
                      ? ru
                        ? "Подключаем источник OHLCV…"
                        : "Connecting OHLCV source…"
                      : result.status === "STALE"
                        ? ru
                          ? "STALE · свечи устарели. Это не текущая котировка."
                          : "STALE · candles are stale. This is not a live quote."
                        : ru
                          ? "INSUFFICIENT · требуется 60 непрерывных закрытых свечей."
                          : "INSUFFICIENT · 60 contiguous closed candles required."}
                {!replay && current.failed && (
                  <button
                    type="button"
                    className="v13-source-retry"
                    data-source-retry="true"
                    onClick={() => setReload((attempt) => attempt + 1)}
                  >
                    {ru ? "Повторить загрузку" : "Retry market data"}
                  </button>
                )}
              </div>
            )}
            {!replay && candleStreamPhase === "reconnecting" && (
              <p className="v10-integrity-banner" role="status">
                {ru
                  ? "Восстанавливаем поток свечей · закрытия сверяются по REST"
                  : "Reconnecting candle stream · checking closed bars via REST"}
              </p>
            )}
            {!footerProvenance && historyNotice}
            <div className="v17-lens-stage" data-veto-lens-stage
              data-veto-decision-layout={!designActive&&decisionBeside&&!focus&&!researchOnlySelected?"beside":"below"}>
              <div className="vcd-workspace-layout" data-terminal-stack={workspace.size===2&&workspace.stacked||undefined} data-vcd-workspace-grid={designActive&&!replay&&!focus&&workspace.size>1?workspace.size:undefined} data-vcd-expanded-pane={expandedWorkspacePane??undefined}>
              <div className="vcd-workspace-primary" data-vcd-pane-index="0" data-vcd-pane-active={activeWorkspacePane===0} data-vcd-pane-expanded={expandedWorkspacePane===0} data-vcd-pane-inactive={activeWorkspacePane!==0} data-vcd-pane-excluded={expandedWorkspacePane!==null&&expandedWorkspacePane!==0}
                onPointerDown={()=>{if(workspace.size>1)selectWorkspacePane(0);}}>
                {designActive&&!replay&&!focus&&workspace.size>1&&<div className="vcd-workspace-pane-head"><strong>{selectedVerifiedMarket?selectedVerifiedMarket.base+"/"+selectedVerifiedMarket.quote:symbol} · {selectedVerifiedMarket?.venue??"—"} · {interval.toUpperCase()}</strong><button type="button" aria-label={expandedWorkspacePane===0?(ru?"Вернуть сетку":"Restore chart grid"):(ru?"Развернуть основной график":"Expand primary chart")} onClick={()=>expandWorkspacePane(0)}>{expandedWorkspacePane===0?<Minimize2 size={15}/>:<Maximize2 size={15}/>}</button></div>}
              <div className="v17-price-canvas" data-vcd-rail-expanded={designActive&&!railHidden?railExpanded:designActive?false:undefined} data-vcd-rail-pinned={designActive?railPinned:undefined} data-vcd-rail-mode={designActive?(railHidden?"hidden":railExpanded?"expanded":"compact"):undefined}>
              {designActive&&railHidden&&<button type="button" className="vcd-rail-reopen" aria-label={ru?"Показать инструменты рисования":"Show drawing tools"} title={ru?"Показать инструменты рисования":"Show drawing tools"} onClick={()=>{setRailHidden(false);setRailExpanded(true);requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>(".vcd-rail-toggle")?.focus({preventScroll:true}));}}><TrendingUp size={18}/></button>}
              {designActive&&<div className="vcd-drawing-rail" data-vcd-primary-drawing="true" hidden={railHidden} role="group" aria-label={ru?"Рисование":"Drawing tools"}>
              <button type="button" className="vcd-rail-toggle" aria-label={railExpanded?(ru?"Свернуть инструменты рисования":"Collapse drawing tools"):(ru?"Развернуть инструменты рисования":"Expand drawing tools")} aria-controls="vcd-drawing-rail-tools" aria-expanded={railExpanded} onClick={()=>setRailExpanded(v=>!v)}>{railExpanded?<ChevronLeft size={18}/>:<TrendingUp size={17}/>}</button>
              <button type="button" className="vcd-rail-hide" hidden={!railExpanded} aria-label={ru?"Скрыть инструменты рисования":"Hide drawing tools"} title={ru?"Скрыть инструменты рисования":"Hide drawing tools"} onClick={()=>{selectDrawingTool("cursor");setRailHidden(true);setRailExpanded(false);requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>(".vcd-rail-reopen")?.focus({preventScroll:true}));}}><X size={16}/></button>
              <div id="vcd-drawing-rail-tools" className="vcd-rail-tools" hidden={!railExpanded}>
              <button type="button" className="vcd-rail-pin" aria-pressed={railPinned} aria-label={railPinned?(ru?"Открепить панель рисования":"Unpin drawing toolbar"):(ru?"Закрепить панель рисования":"Pin drawing toolbar")} title={railPinned?(ru?"Панель занимает отдельную колонку. Открепить для наложения на график.":"Toolbar reserves a column. Unpin to overlay the chart."):(ru?"Закрепить панель в отдельной колонке":"Pin toolbar in a separate column")} onClick={()=>setRailPinned(v=>!v)}>{railPinned?<PinOff size={17}/>:<Pin size={17}/>}</button>
              {([["cursor",MousePointer2,drawingsText.selectPan],["horizontal",Minus,drawingsText.manualLevel],["trendline",TrendingUp,drawingsText.manualTrend]] as const).map(([tool,Icon,label])=>
                <button key={tool} type="button" aria-label={label} title={label} aria-pressed={drawingTool===tool}
                  disabled={tool!=="cursor"&&(!!replay||storageError||!storageReady||!canAddDrawing)}
                  onClick={()=>{selectDrawingTool(tool);if(window.matchMedia("(max-width:599px)").matches)setRailExpanded(false);}}><Icon size={17}/></button>)}
              <label className="vt-drawing-menu" title={drawingsText.moreTools}><PanelsTopLeft size={17}/><select className="vcd-rail-kind" title={drawingsText.moreTools} aria-label={drawingsText.moreTools} value={drawingTool==="cursor"||drawingTool==="horizontal"||drawingTool==="trendline"?"":drawingTool} disabled={!!replay||storageError||!storageReady||!canAddDrawing} onChange={e=>{const value=e.currentTarget.value;if(isDrawingKind(value)){selectDrawingTool(value);if(window.matchMedia("(max-width:599px)").matches)setRailExpanded(false);}}}>
                <option value="">{ru?"Линии / фигуры":"Lines / shapes"}</option>
                {Object.entries(DRAWING_TOOLS).filter(([kind])=>kind!=="horizontal"&&kind!=="trendline").map(([kind])=><option key={kind} value={kind}>{kindLabels[kind as DrawingKind]}</option>)}
              </select></label>
              <button type="button" aria-label={drawingsText.snapOhlc} title={drawingsText.snapOhlc} aria-pressed={magnet} onClick={()=>setMagnet(v=>!v)}><Magnet size={17}/></button>
              <button type="button" title={drawingsText.undo} aria-label={drawingsText.undo} disabled={!!replay||storageError||!storageReady||!history.past.length}
                onClick={()=>changeDrawingHistory(undoDrawingHistory)}><Undo2 size={16}/></button>
              <button type="button" title={drawingsText.redo} aria-label={drawingsText.redo} disabled={!!replay||storageError||!storageReady||!history.future.length}
                onClick={()=>changeDrawingHistory(redoDrawingHistory)}><Redo2 size={16}/></button>
              <button type="button" aria-label={drawingsText.myDrawings} title={drawingsText.myDrawings} onClick={openMobileDrawingList}><List size={17}/></button>
            </div></div>}
            <div className="v17-chart-command-row" data-veto-chart-command-row>
              {!designActive&&designLens}
              {!designActive&&designHud}
              {!focus&&!researchOnlySelected&&<button type="button" className="v17-decision-layout"
                aria-pressed={decisionBeside}
                aria-label={ru?"Решение рядом с графиком":"Decision beside chart"}
                title={ru?"Решение рядом с графиком":"Decision beside chart"}
                onClick={()=>setDecisionBeside(beside=>!beside)}>
                {decisionBeside?<PanelRightClose size={16}/>:<PanelRightOpen size={16}/>}
              </button>}
              <button type="button" className="v17-chart-focus" aria-pressed={focus}
                aria-label={focus?(ru?"Выйти из полноэкранного режима":"Exit chart focus"):(ru?"График на весь экран":"Chart fullscreen")}
                onClick={()=>void toggleFocus()}>
                {focus?<Minimize2 size={16}/>:<Maximize2 size={16}/>}
              </button>
              </div>
            {nativePreview&&!focus&&!perfProbe&&<div className="vcp-extended-controls" data-vcp-primary-controls role="group" aria-label={ru?"Основной движок":"Primary renderer"}>
              <button type="button" data-vcp-primary-choice="svg" aria-pressed={!nativePrimaryRequested} onClick={()=>{setNativePrimaryRequested(false);setNativePrimaryError(false);}}>SVG</button>
              <button type="button" data-vcp-primary-choice="canvas" aria-pressed={nativePrimaryRequested} disabled={result.status!=="READY"||!selectedIdentityReady||liveSourceUntrusted||!displayedWindow.rows.length} onClick={()=>{setNativePrimaryRequested(true);setNativePrimaryError(false);setNativeComparisonOpen(false);}}>Canvas · Preview</button>
              {nativePrimaryError&&<small role="status">{ru?"Canvas недоступен. Восстановлен SVG.":"Canvas unavailable. SVG restored."}</small>}
              {nativePrimaryRequested&&!nativePrimaryActive&&<small role="status">{ru?"Используется резервный SVG.":"Using SVG fallback."}</small>}
            </div>}
            {nativePrimaryActive?<VetoChartsErrorBoundary key={key+":primary-native"} ru={ru} onRendererError={restoreSvg}>
              <Suspense fallback={<p role="status">{ru?"Загрузка Canvas…":"Loading Canvas…"}</p>}>{renderNative(true)}</Suspense>
            </VetoChartsErrorBoundary>:<VetoChartsErrorBoundary key={key} ru={ru}>
              <VetoChartsCanvas
                  historyNotice={footerProvenance ? historyNotice : null}
                  recoveryLayout={designActive} localPan={designActive&&workspace.size===1&&!playing} onInspectorChange={designActive?setInspectorLayer:undefined} onPinnedBar={reportPinnedBar} chartStyle={chartStyle} aiIds={control.ids}
                  inspectionBlocked={candleInspectionBlocked||(designActive&&!replay&&!focus&&workspace.size>1&&activeWorkspacePane!==0)}
                  exactEvidenceScope={selectedIdentityReady&&!liveSourceUntrusted?{source:candleSource,cutoff:asOf,span:nativeCandleSpan(candleVenue,interval),venue:candleVenue}:undefined}
                  evidenceNavigationScope={rangeScope}
                  evidenceNavigationRequest={evidenceNavigation?.scope===rangeScope?evidenceNavigation:null}
                  onEvidenceNavigationConsumed={consumeEvidenceNavigation}
                  evidenceNavigationFailed={evidenceNavigationNotice?.scope===rangeScope&&evidenceNavigationNotice.failed===true}
                  showPriceGrid={showPriceGrid} showTimeGrid={showTimeGrid}
                  workspacePane={designActive&&!replay&&!focus&&workspace.size>1}
                  workspaceExpanded={designActive&&!replay&&!focus&&workspace.size>1&&expandedWorkspacePane===0}
                  workspaceCompact={designActive&&!replay&&!focus&&workspace.size===4&&expandedWorkspacePane===null}
                  rendererMode={perfProbe?rendererMode:"batch"}
                  performanceScope={perfProbe&&selectedIdentityReady&&!liveSourceUntrusted&&!replay?JSON.stringify([symbol,interval,candleSource,workspace.size,!!focus,expandedWorkspacePane,view.mode,view.layers,view.studies,magnet]):undefined}
                key={key}
                {...(!replay && workspace.size > 1 && workspace.linked
                  ? { onTimeCursor: svgWorkspaceCursor, linkedTimeCursor: workspaceCursorState?.owner==="svg"?null:workspaceCursor } : {})}
                result={result}
                openCandle={openCandle}
                liveMidPrice={liveMid?.value ?? null}
                interval={interval}
                objects={visible}
                selectedId={selected?.id ?? null}
                onSelect={(id) => (id ? inspect(id, false, false) : (setView({ selectedId: null }), setLensOpen(false)))}
                viewport={view.viewport}
                onViewport={onViewport}
                studies={view.studies}
                ema={view.mode !== "clean" && view.layers.includes("ema")}
                drawings={drawings}
                drawingTool={replay || storageError || !storageReady || !canAddDrawing ? "cursor" : drawingTool}
                magnet={magnet}
                helixMarker={markedHelixCandle && activeHelixMarker ? { time: markedHelixCandle.closeTime, action: activeHelixMarker.action } : null}
                onHelixMarker={() => {
                  helixDecisionRef.current?.scrollIntoView({ block: "nearest" });
                  helixDecisionRef.current?.focus({ preventScroll: true });
                }}
                planPrices={planReady && (toolsExpanded||designActive) && planEditing ? planPrices : null}
                onPlanPrice={setPlanPrice}
                canAddDrawing={canAddDrawing}
                onDrawingTool={selectDrawingTool}
                onUndoDrawing={()=>{if(!replay&&!storageError&&storageReady)
                  changeDrawingHistory(undoDrawingHistory);}}
                canUndoDrawing={!replay&&!storageError&&storageReady&&history.past.length>0}
                onShowDrawings={openMobileDrawingList}
                onCreateDrawing={createDrawing}
                onMoveDrawingAnchor={updateDrawingAnchor}
                onTranslateDrawing={translateDrawing}
                canEditDrawings={!replay && !storageError && storageReady}
                selectedDrawingId={selectedDrawingId}
                onClearDrawing={()=>setSelectedDrawingId(null)}
                onSelectDrawing={(id) => {
                  const d = drawings.find((item) => item.id === id);
                  setSelectedDrawingId(id);
                  setEditPrices(d?.points.map((p) => drawingPriceText(p.price)) ?? []);
                  setView({ selectedId: null });
                }}
                ru={ru}
                // A frozen historical chart must not inherit the live
                // transport's pending/error overlay during background polling.
                waiting={!replay && current.pending}
                sourceFailed={!replay && current.failed}
                replaying={!!replay}
                scenario={!marketCapabilities.conditionalScenarios || view.mode === "clean" ? null : scenario}
                scenarios={!marketCapabilities.conditionalScenarios || view.mode === "clean" ? [] : quickScenarios}
                scenarioEvidenceObject={scenario?.evidenceObjectId
                  ? objects.find((item) => item.id === scenario.evidenceObjectId) ?? null
                  : null}
                focused={focus}
                theme={terminalTheme}
                replayAvailable={canReplay}
                onCandleReplay={(closeTime) => startReplay(closeTime)}
                {...(copilotPointAvailable?{onCandleAsk:askSelectedCandle}:designActive&&!copilotReview&&!!rangeScope&&localPoint!==null&&!playing?{onCandleAsk:askLocalCandle}:{})}
                {...(rangeScope?{pickingRange:pickingScope===rangeScope,rangeSelection:selectedRange,onRangeBoundary:selectRangeBoundary,onRangeClear:clearRange,onRangeAsk:askRange}:{})}
                onScenarioSelect={(id) => {
                  const candidate = quickScenarios.find((item) => item.id === id);
                  if (candidate) showScenarioOnChart(candidate);
                }}
                onScenarioDismiss={() => setSelectedScenario(null)}
                onScenarioEvidence={(id) => inspect(id, false, false)}
              />
            </VetoChartsErrorBoundary>}
              </div></div>
            <ComparisonDock.Provider value={{target:comparisonDock,owner:memberOwnerId??"guest",ask:tab==="ask"}}>
            {!replay && (!focus||designActive) && workspace.size > 1 && <ChartWorkspaceComparison workspace={workspace} hidden={focus}
              {...(designActive?{reviewLayout:true,activePane:activeWorkspacePane,expandedPane:expandedWorkspacePane,onActivate:selectWorkspacePane,onExpand:expandWorkspacePane,theme:terminalTheme,showPriceGrid,showTimeGrid,inspectionBlocked:candleInspectionBlocked}:{})}
              drawingAccess={{histories,setHistories,ready:storageReady&&!storageError&&!replay,magnet}}
              onChange={setWorkspace} primary={selectedVerifiedMarket} markets={workspaceMarkets}
              interval={interval} rows={closed} ready={!liveSourceUntrusted} primaryFetchedAt={current.fetchedAt}
              cursor={workspaceCursor} cursorOwner={workspaceCursorState?.owner??null} onCursor={comparisonWorkspaceCursor} endTime={view.viewport.endTime ?? null}
              primaryBars={displayedWindow.rows.length} onLatest={()=>{setWorkspaceCursorState(null);setView({viewport:{...view.viewport,endTime:null}});}}
              onJump={time => {
                const bar = result.rows[workspaceClosedAtOrBefore(result.rows, time)];
                if (bar) setView({ viewport: { ...view.viewport, endTime: bar.closeTime } });
              }} ru={ru} />}
            </ComparisonDock.Provider>

              </div>
            {nativePreview && !nativePrimaryActive && !nativePrimaryRequested && !focus && <section className="vcp-engine-comparison" data-vcp-engine-comparison={nativeComparisonOpen?"open":"closed"}>
              <button type="button" className="vcp-engine-comparison-toggle" aria-expanded={nativeComparisonOpen}
                aria-controls="vcp-engine-comparison-body" onClick={()=>setNativeComparisonOpen(open=>!open)}>
                <span>{ru?"Сравнение движков":"Renderer comparison"}</span>
                <span>{nativeComparisonOpen?(ru?"Свернуть":"Collapse"):(ru?"Открыть":"Open")}</span>
              </button>
              <div id="vcp-engine-comparison-body" hidden={!nativeComparisonOpen}>
              {nativeComparisonOpen && result.status === "READY" && displayedWindow.rows.length>0 && <VetoChartsErrorBoundary key={key+":native"} ru={ru}>
              <Suspense fallback={<p role="status">{ru?"Загрузка Canvas…":"Loading Canvas…"}</p>}>
                {renderNative(false)}
              </Suspense>
            </VetoChartsErrorBoundary>}
              {nativeComparisonOpen&&(result.status!=="READY"||!displayedWindow.rows.length)&&<p role="status">{ru?"Сравнение доступно после получения подтверждённых свечей.":"Comparison becomes available when confirmed candles arrive."}</p>}
              </div>
            </section>}
            <section className="vcd-group" data-vcd-group="decisions">
              {designGroupHeader("decisions")}
              <div className="vcd-group-body" id="vcd-body-decisions" data-vcd-decision-chapter={designActive?decisionChapter:undefined}>
              {primaryScopeNotice}
              {designActive&&<nav className="vcd-decision-chapters" role="group" aria-label={ru?"Разделы решений":"Decision chapters"}>{(["scenarios","challenge","risk","watch","evidence"] as const).map(chapter=><button key={chapter} type="button" aria-pressed={decisionChapter===chapter} onClick={()=>setDecisionChapter(chapter)}>{({scenarios:ru?"Сценарии":"Scenarios",challenge:ru?"Проверка":"Challenge",risk:ru?"Риск":"Risk",watch:ru?"Наблюдение":"Watch",evidence:ru?"Основания":"Evidence"})[chapter]}</button>)}</nav>}

            {!focus && (designActive||view.mode !== "clean") && <VetoDecisionCockpit key={key + ":" + (memberOwnerId ?? "guest")}
              recoveryLayout={designActive} mtfTarget={designActive?designMtfTarget:null}
              onInterval={tf=>{if(!replay&&tf!==interval)chooseMarket(symbol,tf)}}
              historyOwner={chartsWorkstationCloudReady ? memberOwnerId : null}
              context={context} candidates={quickScenarios} marketReady={marketCapabilities.conditionalScenarios&&!liveSourceUntrusted}
              sliceKey={activeChartSliceKey} spot={selectedVerifiedMarket?.kind === "spot"} now={clock} ru={ru}
              onScenario={showScenarioOnChart} onEvidence={id => inspect(id, false, true)}
              {...(designActive&&ready&&!replaying?{onWatch:followDecisionScenario,onTrackOpened:()=>setDecisionChapter("watch")}:{})}
              {...(memberExperienceEnabled && marketCapabilities.paperBot ? { onPaper: (candidate: ChartScenario) => {
                const receipt = professionalPreview?buildProfessionalChartPaperReviewReceipt(context,candidate,marketCapabilities.paperBot&&!liveSourceUntrusted):buildChartPaperReviewReceipt(context, candidate);
                if (!receipt) return;
                setPaperReview(receipt);
                setFocusedPaperRunId(null);
                setAutoTradeOpen(true);
              }} : {})}
              onPlan={(entry, stop, target, side) => {
                if (!planReady) return;
                setPositionPlan({ key, prices: { entry: String(entry), stop: String(stop), target: String(target) } });
                setSuggestedPlan(previous => ({ key, side, revision: (previous?.revision ?? 0) + 1 }));
                if(designActive){setDecisionChapter("risk");setDesignSection("decisions");setDesignDesktop("decisions");setDesignSize("full");setToolsExpanded(false);}
                else setToolsExpanded(true);
                setPositionPlanKey(key);
                requestAnimationFrame(() => document.querySelector(".veto-chart-position-plan")?.scrollIntoView({ block: "nearest" }));
              }} />}
              {designActive&&<div className="vcd-decision-detail">{designHud}</div>}
              {designActive&&<section className="vcd-position-risk" aria-label={ru?"План позиции и риск":"Position plan and risk"}>{positionPlanner}</section>}
              {designActive&&<div className="vcd-decision-watch" ref={setDesignDecisionTarget}/> }
              {designActive&&<section className="vcd-decision-evidence" hidden={decisionChapter!=="evidence"}><strong>{ru?"Доказательства текущего среза":"Evidence for this market slice"}</strong><p>{ru?"Проверьте исходные свечи, основания и ограничения в едином инспекторе.":"Review source candles, supporting evidence and limitations in the shared inspector."}</p><button type="button" className="vcd-section-action" onClick={()=>openTab("evidence")}>{ru?"Открыть доказательства":"Open Evidence"}</button></section>}
              </div></section>
            {scenario && (
              <VetoChartsV97ScenarioFocus
                professionalPreview={professionalPreview}
                scenario={scenario}
                context={context}
                ru={ru}
                onDismiss={()=>setSelectedScenario(null)}
                onOpenScenarios={()=>openTab("scenarios")}
                onOpenEvidence={(id)=>inspect(id,false,true)}
                onFocusEvidence={focusScenarioLevel}
                onSelectScenario={showScenarioOnChart}
                selectedEvidenceId={selected?.id ?? null}
                chartShowingHistorical={v104PlotVisibility === "HISTORICAL"}
                onReturnToLatest={() => setView({
                  viewport: v104ReturnToLatestViewport(view.viewport),
                })}
              />
            )}
            <section className="vcd-group" data-vcd-group="intelligence">
              {designGroupHeader("intelligence")}
              <div className="vcd-group-body" id="vcd-body-intelligence">
              {primaryScopeNotice}
              {(()=>{const content=<>{designActive&&<div className="vcd-lens-in-panel">{designLens}</div>}
            {!focus && !researchOnlySelected && <VetoTerminalIntelligence embedded={designActive}
              ru={ru} result={result} replaying={replaying} sliceKey={activeChartSliceKey}
              venue={selectedVerifiedMarket?.venue ?? null} interval={interval}
              historicalViewport={v104PlotVisibility==="HISTORICAL"}
              observedBars={result.rows.length}
              evidenceCount={visible.length} scenarios={quickScenarios}
              selectedScenarioId={scenario?.id ?? null}
              selectedObjectLabel={selected ? chartObjectLabel(selected,ru) : null}
              onEvidence={() => selected ? inspect(selected.id,false,true) : discoveryObject ? inspect(discoveryObject.id,false,true) : openTab("evidence")}
              onAnalyze={() => openTab("overview")}
              onAsk={() => openTab("ask")}
              onScenarios={() => openTab("scenarios")}
              onWatch={() => { openTab("scenarios"); if(designActive)setDecisionChapter("watch"); setWatchFocusNonce(n => n + 1); }}
              onFollowScenario={followDecisionScenario}
              onScenario={showScenarioOnChart}
            />}
            {/* V190: keep strategies adjacent to the chart decision and Paper dock,
                with detailed tools grouped in secondary research. */}
            {view.mode!=="clean" && !researchOnlySelected && !replaying &&
              <Suspense fallback={null}>
                <VetoV169ResearchDesk key={symbol} symbol={symbol}
                  market={selectedVerifiedMarket??null} ru={ru} replaying={replaying}
                  historicalViewport={context.visibleWindow?.lastCloseTime!=null &&
                    result.lastCloseTime!=null &&
                    context.visibleWindow.lastCloseTime<result.lastCloseTime}/>
              </Suspense>}

            {!researchOnlySelected && <details className="v137-secondary-research" data-v137-secondary-research>
              <summary><span>{ru?"Дополнительный анализ рынка":"Additional market research"}</span>
                <small>{ru?"Условия · режим · риск · доказательства":"Conditions · regime · risk · evidence"}</small>
                <ChevronDown size={14}/></summary>
            <section className="v52-market-read" data-v52-market-read
              data-market-state={marketRead.state}
              aria-label={ru ? "Что происходит на рынке" : "What's happening in the market"}>
              <div className="v52-market-read-lead">
                <span className="v52-market-read-kicker">VETO / {ru ? "СЕЙЧАС" : "NOW"}</span>
                <strong>{marketRead.state === "WITHHELD"
                  ? (ru ? "Данные не подтверждены" : "Source unverified")
                  : marketRead.direction === "UP"
                    ? (ru ? "Структура: рост" : "Structure: rising")
                    : marketRead.direction === "DOWN"
                      ? (ru ? "Структура: снижение" : "Structure: falling")
                      : (ru ? "Структура: диапазон" : "Structure: range")}</strong>
                <small title={marketRead.lastCloseTime != null
                  ? date(marketRead.lastCloseTime, ru) : undefined}>
                  {marketRead.state === "WITHHELD"
                    ? (ru ? "Не использовать как текущую котировку" : "Not a current price")
                    : marketRead.latestClose != null
                      ? (ru ? "Закр. " : "Close ") + fmt(marketRead.latestClose) +
                        (marketRead.changePct != null
                          ? (ru ? " · свеча " : " · bar ") + (marketRead.changePct > 0 ? "+" : "") +
                              marketRead.changePct.toFixed(2) + "%" : "")
                      : (ru ? "Нет закрытой свечи" : "No closed candle")}
                </small>
              </div>
              <div className="v52-market-read-condition">
                <span>{ru ? "БЛИЖАЙШАЯ ГРАНИЦА" : "NEAREST BOUNDARY"}</span>
                <strong>{marketRead.nearest
                  ? (marketRead.nearest.direction === "ABOVE"
                      ? (ru ? "Выше " : "Above ") : (ru ? "Ниже " : "Below ")) +
                    fmt(marketRead.nearest.trigger)
                  : (ru ? "Нет подтверждённого уровня" : "No verified level")}</strong>
                <small>{marketRead.nearest
                  ? marketRead.nearest.phase === "BEYOND_BOUNDARY_UNCONFIRMED"
                    ? (ru ? "Пробой не подтверждён" : "Break not yet confirmed")
                    : (ru ? "От закрытия " : "From close ") +
                      marketRead.nearest.distancePct.toFixed(2) + "%"
                  : (ru ? "Не строим прогноз без данных" : "No forecast without evidence")}</small>
              </div>
              <button type="button" className="v52-market-read-action"
                onClick={() => openTab("overview")}>
                {ru ? "Объяснить" : "Explain"} <ArrowUpRight size={14} aria-hidden="true"/>
              </button>
            </section>
            {view.mode!=="clean" && !researchOnlySelected && <VetoChartsV125DecisionSurface context={context} ru={ru}
              onScenario={showScenarioOnChart}
              onWatch={followDecisionScenario}/>} 

            <VetoChartsV58Clarity clarity={marketClarity} marketMap={marketMap} ru={ru}
              onExplainLevel={(id)=>inspect(id,false,false)}
              onCondition={(id)=>{
                const candidate=quickScenarios.find(item=>item.id===id);
                if(candidate)showScenarioOnChart(candidate);
              }}/>
            {memberExperienceEnabled&&memberSignedIn&&!replaying&&!researchOnlySelected&&
              (view.viewport.endTime===null||result.lastCloseTime===null||
                view.viewport.endTime>=result.lastCloseTime)&&
              <VetoChartsV129PaperDock symbol={symbol} ru={ru}
                onOpenPaper={runId=>{
                  setPaperReview(null);
                  setFocusedPaperRunId(runId);
                  setAutoTradeOpen(true);
                }}/>}

            </details>}
</>;return designActive?(designContextTarget?createPortal(content,designContextTarget):null):content;})()}
              </div></section>
            <section className="vcd-group" data-vcd-group="live">
              {designGroupHeader("live")}
              <div className="vcd-group-body" id="vcd-body-live">
              {liveWorkspaceVisible&&primaryScopeNotice}
              {liveWorkspaceVisible&&<div className="vt-market-identity"><strong>{selectedVerifiedMarket?.base??symbol} · {interval.toUpperCase()}</strong><span>{selectedVerifiedMarket?.venue} · {selectedVerifiedMarket?.kind}</span></div>}
            {liveWorkspaceVisible&& !focus && !binanceSelected && <VetoLiveMarketStrip key={symbol} symbol={symbol}
              quote={markets.find(m => m.coin === symbol)?.quote ?? "UNKNOWN"}
              market={resolveVerifiedSelectedMarket(symbol, markets, perpOk, spotOk)}
              chart={marketRead} candles={result.rows} interval={interval}
              enabled={!replay && !!resolveVerifiedSelectedMarket(symbol, markets, perpOk, spotOk)}
              ru={ru} onAsk={() => openTab("ask")}/>}
            {liveWorkspaceVisible&& !focus && !replay && binanceSelected && selectedVerifiedMarket &&
              (["BTC","ETH","SOL"].includes(selectedVerifiedMarket.base)?
              <VetoChartsCexFlow key={"cex-flow:" + symbol} market={selectedVerifiedMarket} ru={ru}/>:designActive?<p role="status" data-cex-flow-unavailable>{ru?"Поток сделок и стакан для этого инструмента пока недоступны.":"Live trades and depth are not yet available for this instrument."}</p>:null)}
            {designActive&&binanceSelected&&(replay||!selectedVerifiedMarket)&&<p role="status" data-cex-flow-unavailable>{ru?"LIVE отключён: исторический режим или неподтверждённый рынок.":"LIVE disabled: Replay or unverified market."}</p>}
            {liveWorkspaceVisible&& !focus && binanceSelected && selectedVerifiedMarket?.binanceMarket === "usdm" &&
              <VetoBinanceFuturesContext key={"binance-futures-context:" + symbol} symbol={symbol}
                quote={selectedVerifiedMarket.quote} ru={ru}
                enabled={!replay && !!selectedVerifiedMarket}/>}
              {designActive&&liveWorkspaceVisible&&!liveSourceUntrusted&&selectedIdentityReady&&<MarketTape source={candleSource} context={context} ru={ru} onSelect={inspect}/>}
              </div></section>
            <section className="vcd-group" data-vcd-group="more">
              {designGroupHeader("more")}
              <div className="vcd-group-body" id="vcd-body-more">
                {designActive&&!timelineOpen&&<nav className="vt-toolbox" aria-label={ru?"Работа с графиком":"Chart tools"}>
                  <h3>{ru?"График":"Chart"}</h3>
                  <button type="button" onClick={()=>openPreferences("layout")}><LayoutDashboard size={19}/>{ru?"Пространства графиков":"Chart spaces"}<small>{replay?1:workspace.size}</small></button>
                  <button type="button" onClick={()=>openPreferences("appearance")}><ChartCandlestick size={19}/>{ru?"Тип и профиль":"Type and profile"}<ChevronRight size={16}/></button>
                  <button type="button" onClick={()=>openPreferences("indicators")}><ChartNoAxesCombined size={19}/>{settingsNames.indicators[ru?0:1]}<small>{view.studies.length}</small></button>
                  <button type="button" onClick={()=>openPreferences("layers")}><LayerStack size={19}/>{settingsNames.layers[ru?0:1]}<ChevronRight size={16}/></button>
                  {rangeScope&&<button type="button" onClick={()=>{designNavigate("chart");clearRange();selectDrawingTool("cursor");pickRange(rangeScope)}}><ScanLine size={19}/>{ru?"Выделить диапазон":"Select range"}<ChevronRight size={16}/></button>}
                  <button type="button" onClick={()=>setTimelineOpen(true)}><TimeHistory size={19}/>{ru?"Машина времени":"Time Machine"}<ChevronRight size={16}/></button>
                  <h3>{ru?"Инструменты и вид":"Drawing and display"}</h3>
                  <button type="button" onClick={()=>openPreferences("drawings")}><Pencil size={19}/>{settingsNames.drawings[ru?0:1]}<ChevronRight size={16}/></button>
                  <button type="button" onClick={()=>{designNavigate("chart");openMobileDrawingList()}}><List size={19}/>{drawingsText.myDrawings}<small>{drawings.length}</small></button>
                  <button type="button" onClick={()=>openPreferences("scales")}><Ruler size={19}/>{settingsNames.scales[ru?0:1]}<ChevronRight size={16}/></button>
                  <button type="button" onClick={()=>openPreferences("appearance")}><Palette size={19}/>{settingsNames.appearance[ru?0:1]}<ChevronRight size={16}/></button>
                  <button type="button" onClick={()=>openPreferences("export")}><SaveImage size={19}/>{settingsNames.export[ru?0:1]}<ChevronRight size={16}/></button>
                  <button type="button" onClick={()=>{designNavigate("chart");void toggleFocus()}}><Maximize2 size={19}/>{ru?"На весь экран":"Focus chart"}<ChevronRight size={16}/></button>
                  <button type="button" onClick={()=>{designNavigate("chart");requestAnimationFrame(()=>workspaceRef.current?.querySelector<HTMLButtonElement>(".vcd-workspace-primary [data-v85-zoom-controls] button:last-child")?.click())}}><Restore size={19}/>{ru?"Сбросить масштаб":"Reset viewport"}</button>
                </nav>}
                {designActive&&<div className="vcd-more-directory">
                  <section aria-labelledby="vcd-more-research-title"><h3 id="vcd-more-research-title">{ru?"Исследования и история":"Research & history"}</h3><div className="vcd-section-actions">
                  <button type="button" className="vcd-section-action" onClick={()=>chooseSpace("memory")}>{ru?"Память":"Memory"} <ArrowUpRight size={15}/></button>
                  <button type="button" className="vcd-section-action" onClick={()=>chooseSpace("radar")}>{ru?"Радар":"Radar"} <ArrowUpRight size={15}/></button>
                  <button type="button" className="vcd-section-action" onClick={()=>chooseSpace("research")}>{ru?"Исследовательская лаборатория":"Research Lab"} <ArrowUpRight size={15}/></button>
                  </div></section>
                  <section aria-labelledby="vcd-more-workspace-title"><h3 id="vcd-more-workspace-title">{ru?"Рабочая область":"Workspace"}</h3><div className="vcd-section-actions">
                  <button type="button" className="vcd-section-action" data-vcd-workspace-shortcut onClick={()=>{designNavigate("chart");chooseSettingsCategory("workspace");setToolsExpanded(true);}}>{ru?"Настройки рабочей области":"Workspace settings"} <ChevronRight size={15}/></button>
                  <button type="button" className="vcd-section-action" onClick={()=>setReload(n=>n+1)}>{ru?"Обновить источник":"Refresh source"}</button>
                  <button type="button" className="vcd-section-action" onClick={()=>{designNavigate("chart");void toggleFocus();}}>{ru?"Фокус графика":"Chart focus"} <Maximize2 size={15}/></button>
                  <button type="button" className="vcd-section-action" data-vcd-more-directory aria-expanded={moreOpen} aria-controls={moreOpen?"v64-mobile-more":undefined} onClick={()=>{setMoreOpen(true);setPanelOpen(false);}}>{ru?"Дополнительные действия":"More actions"} <MoreHorizontal size={15}/></button>
                  </div></section>
                  <section aria-labelledby="vcd-more-products-title"><h3 id="vcd-more-products-title">{ru?"Экосистема VETO":"VETO ecosystem"}</h3><div className="vcd-section-actions">
                    {currentContinuityAllowed(replay,requestedClose??linkedReplayClose,selectedIdentityReady&&!linkedReplayError&&!savedMarketLinkError)&&["BTC","ETH","SOL"].includes(symbol)&&decisionAiNavigationAvailable(chartsProductSite,import.meta.env["VITE_CHARTS_REVIEW"])&&<a className="vcd-section-action" href={chartAiAssetHref(symbol,ru?"ru":"en")??undefined} referrerPolicy="no-referrer" data-veto-chart-ai-handoff>{ru?"VETO AI · Только актив":"VETO AI · Asset only"} <ArrowUpRight size={15}/></a>}
                    {currentContinuityAllowed(replay,requestedClose??linkedReplayClose,selectedIdentityReady&&!linkedReplayError&&!savedMarketLinkError)?<a className="vcd-section-action" href={continuityHref("atlas",symbol,ru)??"/eye-lite"} referrerPolicy="no-referrer">VETO ATLAS · {continuityHref("atlas",symbol,ru)?symbol:(ru?"Общий обзор · без актива":"General overview · no asset")} <ArrowUpRight size={15}/></a>:<p role="status">{ru?"Переход к текущему AI/ATLAS недоступен до выхода из Replay или подтверждения рынка.":"Current AI/ATLAS handoff unavailable until Replay ends or market identity is confirmed."}</p>}
                    <Link className="vcd-section-action" to="/markets">{ru?"Рынки":"Markets"} <ArrowUpRight size={15}/></Link>
                  </div></section>
                  <section aria-labelledby="vcd-more-account-title"><h3 id="vcd-more-account-title">{ru?"Аккаунт и поддержка":"Account & support"}</h3><div className="vcd-section-actions">
                    {memberExperienceEnabled?<Link className="vcd-section-action" to={memberSignedIn?"/account":existingUserOnly?"/login":"/register"} data-vcd-account-route><UserRound size={15}/>{memberSignedIn?labels.myAccount:existingUserOnly?labels.signIn:labels.signUp}<ArrowUpRight size={15}/></Link>:<a className="vcd-section-action" href="/auth?next=%2Fveto-charts" data-vcd-account-route>{labels.signIn}<ArrowUpRight size={15}/></a>}
                    <Link className="vcd-section-action" to="/support">{ru?"Помощь и поддержка":"Help & support"} <ArrowUpRight size={15}/></Link>
                  </div></section>
                </div>}
            {designActive&&<details className="vcd-paper-workspace" onToggle={event=>{if(!event.currentTarget.open){setHelixPanelOpen(false);setHelixMarker(null);}}}><summary>{labels.paperWorkspace}</summary>{memberExperienceEnabled&&<button type="button" className="vcd-section-action" onClick={()=>{setPaperReview(null);setFocusedPaperRunId(null);setAutoTradeOpen(true);}}>Paper Bot <ArrowUpRight size={15}/></button>}{helixJournal}</details>}
            {designActive&&designCatalog}
            <section className={"v10-timeline " + (timelineOpen ? "expanded" : "")} data-v16-history>
              <header>
                <button
                  type="button"
                  onClick={() => setTimelineOpen(!timelineOpen)}
                  aria-expanded={timelineOpen}
                >
                  <Clock3 size={15} /> {ru?"Машина времени":"Time Machine"} <ChevronDown size={12} />
                </button>
                <span>
                  {replay
                    ? date(result.lastCloseTime, ru)
                    : ru
                      ? "История по закрытым свечам"
                      : "Closed-candle history"}
                </span>
                <button
                  type="button"
                  className="v10-replay-toggle"
                  disabled={!canReplay}
                  onClick={() => replay ? returnToCurrent() : startReplay()}
                >
                  {replay ? (ru ? "К текущему срезу" : "Return to current") : (ru?"Повтор рынка":"Replay")}
                </button>
              </header>
              {timelineOpen&&canReplay&&<label className="vi-replay-date">{ru?"Закрытие свечи · UTC":"Candle close · UTC"}
               <select data-replay-date value={replay?.rows[replay.index]?.closeTime??""} onChange={e=>{if(e.target.value)startReplay(Number(e.target.value))}}>
                <option disabled value="">{ru?"Выберите дату":"Select date"}</option>
                {(replay?.rows??closed).slice(replayMin).map(b=><option key={b.closeTime} value={b.closeTime}>{new Date(b.closeTime).toISOString().slice(0,19).replace("T"," ")}</option>)}
               </select></label>}
              {replay && <VetoChartReplayPosition key={key} rows={result.rows} interval={interval} ru={ru} />}
              {timelineOpen && replay && (
                <section className="v23-time-capsule" data-v23-time-capsule
                  data-cursor-time={result.lastCloseTime ?? ""}
                  data-cursor-bars={result.rows.length}
                  data-cursor-status={result.status}
                  aria-label={ru ? "Капсула исторического среза" : "Historical time capsule"}>
                  <div className="v23-capsule-heading">
                    <span><Clock3 size={15} aria-hidden="true"/> VETO / TIME CAPSULE</span>
                    <strong>{result.lastCloseTime != null ? date(result.lastCloseTime, ru) : "—"}</strong>
                  </div>
                  <div className="v23-capsule-data">
                    <div><small>{ru ? "ДОСТУПНЫЕ ЗАКРЫТЫЕ СВЕЧИ" : "CLOSED BARS AVAILABLE"}</small>
                      <strong>{result.rows.length}</strong></div>
                    <div><small>{ru ? "СТРУКТУРА НА СРЕЗЕ" : "STRUCTURE AT CURSOR"}</small>
                      <strong>{ready ? result.direction : "—"}</strong></div>
                    <div><small>RSI · 14</small>
                      <strong>{ready ? fmt(result.rsi14) : "—"}</strong></div>
                    <div><small>{ru ? "ПОСЛЕДНЕЕ ПОДТВЕРЖДЕНИЕ" : "LATEST KNOWN STRUCTURE"}</small>
                      <strong data-v23-last-event-time={lastKnownStructure?.confirmedAt ?? ""}>
                        {lastKnownStructure ? chartObjectLabel(lastKnownStructure,ru) : "—"}
                      </strong></div>
                  </div>
                  <div className="v23-capsule-actions">
                    <button type="button" disabled={!ready || !lastKnownStructure}
                      data-v23-explain-cursor onClick={explainReplayStructure}>
                      <Crosshair size={14} aria-hidden="true"/>
                      {ru ? "Почему эта структура?" : "Explain known structure"}
                    </button>
                    <button type="button" className="v23-capsule-ask"
                      disabled={!ready || result.lastCloseTime == null}
                      data-v23-ask-cursor onClick={askAboutReplay}>
                      <MessageSquare size={14} aria-hidden="true"/>
                      {ru ? "Спросить о моменте" : "Ask about this moment"}
                      <ArrowUpRight size={13} aria-hidden="true"/>
                    </button>
                  </div>
                  <p>{ru
                    ? "Только сведения до курсора. Реконструкция по свечам — не запись ранее выданного прогноза."
                    : "Only data available by this cursor. Candle reconstruction is not a record of a past-issued forecast."}</p>
                </section>
              )}
              {eventStudy && replay && (
                <div
                  className="v10-event-study"
                  data-event-study={eventStudy.kind}
                  data-event-study-phase={eventStudyPhase(eventStudy, result.lastCloseTime)}
                >
                  <div className="v10-event-study-heading">
                    <strong>
                      {eventStudy.kind === "BOS" ? "BOS" : "SHIFT?"}
                      {" · "}
                      {eventStudy.direction === "UP" ? "↑" : "↓"}
                      {" · "}
                      {ru ? "Историческое исследование" : "Historical event study"}
                    </strong>
                    <span>
                      {ru
                        ? "Событие выбрано задним числом. Это реконструкция, не сохранённый прогноз."
                        : "Event selected after the fact. Reconstruction, not a stored forecast."}
                    </span>
                  </div>
                  <div
                    className="v10-event-study-steps"
                    role="group"
                    aria-label={ru ? "Исторические контрольные точки" : "Historical checkpoints"}
                  >
                    <button
                      type="button"
                      aria-pressed={eventStudyPhase(eventStudy, result.lastCloseTime) === "BEFORE"}
                      onClick={() => startReplay(eventStudy.beforeCloseTime, true)}
                    >
                      <SkipBack size={14} />
                      {ru ? "До события" : "Before event"}
                    </button>
                    <button
                      type="button"
                      aria-pressed={eventStudyPhase(eventStudy, result.lastCloseTime) === "AT"}
                      onClick={() => startReplay(eventStudy.eventCloseTime, true)}
                    >
                      <SkipForward size={14} />
                      {ru ? "На подтверждении" : "At confirmation"}
                    </button>
                  </div>
                  <div
                    className="v10-event-study-metrics"
                    aria-label={ru ? "Метрики исторического среза" : "Historical-slice metrics"}
                  >
                    <div>
                      <span>{ru ? "Закрытие" : "Last close"}</span>
                      <strong>{ready ? fmt(result.latestPrice) : "—"}</strong>
                    </div>
                    <div>
                      <span>RSI 14</span>
                      <strong>{ready ? fmt(result.rsi14) : "—"}</strong>
                    </div>
                    <div>
                      <span>{ru ? "Уклон" : "Bias"}</span>
                      <strong>{ready ? result.direction : "—"}</strong>
                    </div>
                    <div>
                      <span>{ru ? "Выбранное событие" : "Selected event"}</span>
                      <strong>
                        {objects.some((o) => o.id === eventStudy.objectId)
                          ? ru
                            ? "Наблюдалось"
                            : "Observed"
                          : ru
                            ? "Ещё не наблюдалось"
                            : "Not yet observed"}
                      </strong>
                    </div>
                  </div>
                  {comparison ? (
                    <details
                      className="v10-event-comparison"
                      data-comparison="READY"
                      aria-label={
                        ru
                          ? "Сравнение двух исторических срезов"
                          : "Two historical snapshots comparison"
                      }
                    >
                      <summary className="v10-event-comparison-heading">
                        <strong>
                          {ru ? "Сравнить до / после" : "Compare before / after"}
                          <span
                            className="v10-event-comparison-status"
                            aria-label={
                              ru ? "Изменение цены закрытия" : "Observed closing price change"
                            }
                          >
                            Δ close {comparison.closeChangePct >= 0 ? "+" : ""}
                            {comparison.closeChangePct.toFixed(2)}%
                          </span>
                        </strong>
                        <span>
                          {ru
                            ? "11 показателей · включая объём и RVOL20 · открыть"
                            : "11 measures · including volume and RVOL20 · expand"}
                        </span>
                      </summary>
                      <p className="v10-event-comparison-provenance">
                        {ru
                          ? "Правая колонка стала известна позже. Условия гипотез пересозданы задним числом — не записанные тогда прогнозы."
                          : "The right column became known later. Hypotheses are reconstructed in hindsight, not archived forecasts."}
                      </p>
                      <table>
                        <thead>
                          <tr>
                            <th scope="col">{ru ? "Показатель" : "Measure"}</th>
                            <th scope="col">{ru ? "До события" : "Before"}</th>
                            <th scope="col">{ru ? "Подтверждение" : "Confirmation"}</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <th scope="row">{ru ? "Свеча UTC" : "Candle UTC"}</th>
                            <td>{date(comparison.before.closeTime, ru)}</td>
                            <td>{date(comparison.at.closeTime, ru)}</td>
                          </tr>
                          <tr>
                            <th scope="row">{ru ? "Закрытие" : "Close"}</th>
                            <td>{fmt(comparison.before.lastClose)}</td>
                            <td>{fmt(comparison.at.lastClose)}</td>
                          </tr>
                          <tr>
                            <th scope="row">RSI 14</th>
                            <td>{fmt(comparison.before.rsi14)}</td>
                            <td>{fmt(comparison.at.rsi14)}</td>
                          </tr>
                          <tr>
                            <th scope="row">ATR 14</th>
                            <td>{fmt(comparison.before.atr14)}</td>
                            <td>{fmt(comparison.at.atr14)}</td>
                          </tr>
                          <tr>
                            <th scope="row">
                              {ru ? "Объём (базовый актив)" : "Volume (base asset)"}
                            </th>
                            <td>{fmt(comparison.before.volume)}</td>
                            <td>{fmt(comparison.at.volume)}</td>
                          </tr>
                          <tr>
                            <th scope="row">RVOL 20</th>
                            <td>
                              {comparison.before.relativeVolume20 == null
                                ? "—"
                                : comparison.before.relativeVolume20.toFixed(2) + "×"}
                            </td>
                            <td>
                              {comparison.at.relativeVolume20 == null
                                ? "—"
                                : comparison.at.relativeVolume20.toFixed(2) + "×"}
                            </td>
                          </tr>
                          <tr>
                            <th scope="row">{ru ? "Уклон" : "Bias"}</th>
                            <td>{comparison.before.direction ?? "—"}</td>
                            <td>{comparison.at.direction ?? "—"}</td>
                          </tr>
                          <tr>
                            <th scope="row">{ru ? "Объектов BOS/SHIFT" : "BOS/SHIFT objects"}</th>
                            <td>{comparison.before.structureEventCount}</td>
                            <td>{comparison.at.structureEventCount}</td>
                          </tr>
                          <tr>
                            <th scope="row">
                              {ru ? "Гипотеза ↑ (условие)" : "Hypothesis ↑ (trigger)"}
                            </th>
                            <td>{fmt(comparison.before.conditionalUpTrigger)}</td>
                            <td>{fmt(comparison.at.conditionalUpTrigger)}</td>
                          </tr>
                          <tr>
                            <th scope="row">
                              {ru ? "Гипотеза ↓ (условие)" : "Hypothesis ↓ (trigger)"}
                            </th>
                            <td>{fmt(comparison.before.conditionalDownTrigger)}</td>
                            <td>{fmt(comparison.at.conditionalDownTrigger)}</td>
                          </tr>
                          <tr>
                            <th scope="row">{ru ? "Выбранное событие" : "Selected event"}</th>
                            <td>{ru ? "Не наблюдалось" : "Not observed"}</td>
                            <td>{ru ? "Наблюдалось" : "Observed"}</td>
                          </tr>
                        </tbody>
                      </table>
                      <p>
                        {ru
                          ? "Изменение закрытия в свече события: "
                          : "Observed event-candle close change: "}
                        <strong>
                          {comparison.closeChange >= 0 ? "+" : ""}
                          {fmt(comparison.closeChange)}
                          {" · "}
                          {comparison.closeChangePct >= 0 ? "+" : ""}
                          {comparison.closeChangePct.toFixed(2)}%
                        </strong>
                        {" · "}
                        {ru ? "не прогноз доходности" : "not a performance forecast"}
                        {comparison.eventImpulsePreAtr != null && (
                          <span>
                            {" · "}
                            {ru ? "Импульс / ATR до события: " : "Impulse / pre-event ATR: "}
                            <strong>{comparison.eventImpulsePreAtr.toFixed(2)}×</strong>
                          </span>
                        )}
                      </p>
                      <button
                        type="button"
                        className="v10-event-comparison-export"
                        onClick={exportEventComparison}
                      >
                        <Download size={13} />
                        {ru
                          ? "Экспорт ретроспективного сравнения · JSON"
                          : "Export retrospective comparison · JSON"}
                      </button>
                    </details>
                  ) : (
                    <p className="v10-event-comparison-unavailable" data-comparison="UNAVAILABLE">
                      {ru
                        ? "Исторические срезы не удалось достоверно сопоставить. Сравнение скрыто, пока данные не будут проверены."
                        : "The historical snapshots could not be matched reliably. Comparison is withheld until evidence agrees."}
                    </p>
                  )}
                  <small>
                    {ru ? "Курсор: " : "Cursor: "}
                    {date(result.lastCloseTime, ru)}
                    {" · "}
                    {ru
                      ? "Метрики графика — только до курсора; таблица — ретроспектива"
                      : "Chart metrics use only the cursor prefix; table is retrospective"}
                  </small>
                </div>
              )}
              {timelineOpen && (
                <div className="v10-replay-controls">
                  <button
                    type="button"
                    aria-label={ru ? "Шаг назад" : "Step back"}
                    disabled={!replay || replay.index <= replayMin}
                    onClick={() =>
                      setReplay((old) =>
                        old ? { ...old, index: Math.max(replayMin, old.index - 1) } : null,
                      )
                    }
                  >
                    <SkipBack size={15} />
                  </button>
                  <button
                    type="button"
                    aria-label={playing ? "Pause replay" : "Play replay"}
                    disabled={!replay}
                    onClick={() => setPlaying(!playing)}
                  >
                    {playing ? <Pause size={15} /> : <Play size={15} />}
                  </button>
                  <button
                    type="button"
                    className="v10-replay-speed"
                    aria-label={ru ? "Скорость воспроизведения" : "Playback speed"}
                    title={
                      ru ? "Переключить скорость Time Machine" : "Cycle Time Machine playback speed"
                    }
                    disabled={!replay}
                    onClick={() =>
                      setReplaySpeed((speed) => (speed === 1 ? 2 : speed === 2 ? 4 : 1))
                    }
                  >
                    {replaySpeed}×
                  </button>
                  <input
                    type="range"
                    aria-label={ru ? "Исторический курсор" : "Historical cursor"}
                    min={replayMin}
                    max={Math.max(replayMin, replayMax)}
                    disabled={!replay}
                    value={replay?.index ?? Math.max(replayMin, replayMax)}
                    onChange={(e) => {
                      setPlaying(false);
                      const index = Number(e.target.value);
                      if (!Number.isSafeInteger(index)) return;
                      setReplay((old) => (old ? {
                        ...old, index: Math.max(replayMin, Math.min(old.rows.length - 1, index)),
                      } : null));
                    }}
                  />
                  <button
                    type="button"
                    aria-label={ru ? "Шаг вперёд" : "Step forward"}
                    disabled={!replay || replay.index >= replayMax}
                    onClick={() =>
                      setReplay((old) =>
                        old
                          ? { ...old, index: Math.min(old.rows.length - 1, old.index + 1) }
                          : null,
                      )
                    }
                  >
                    <SkipForward size={15} />
                  </button>
                  <span>{replay ? `${replay.index + 1} / ${replay.rows.length}` : "—"}</span>
                </div>
              )}
              {timelineOpen && canReplay && temporalMarkers.length > 0 && (
                <div className="v12-timeline-events" data-timeline-markers>
                  <div className="v12-timeline-events-title">
                    <strong>
                      {ru ? "Подтверждения структуры" : "Structure event confirmations"}
                    </strong>
                    <small>
                      {ru
                        ? "Только события, известные к курсору · историческая реконструкция"
                        : "Only events known at this cursor · historical reconstruction"}
                    </small>
                  </div>
                  <div
                    className="v12-timeline-events-track"
                    role="group"
                    aria-label={
                      ru ? "Переход к подтверждениям событий" : "Jump to event confirmations"
                    }
                  >
                    <span className="v12-timeline-events-line" aria-hidden="true" />
                    {temporalMarkers.map((marker) => (
                      <button
                        type="button"
                        key={marker.id}
                        className="v12-timeline-event-marker"
                        data-confirmation-time={marker.closeTime}
                        data-event-state={marker.state}
                        style={{ left: marker.percent + "%" }}
                        onClick={() => startReplay(marker.closeTime)}
                        title={
                          (marker.state === "CANDIDATE" ? "SHIFT? " : "BOS ") +
                          date(marker.closeTime, ru)
                        }
                        aria-label={
                          (ru ? "К подтверждению " : "Replay confirmation ") +
                          (marker.state === "CANDIDATE" ? "SHIFT? " : "BOS ") +
                          date(marker.closeTime, ru)
                        }
                      >
                        <span aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {timelineOpen && (
                <div className="v10-event-strip">
                  {objects
                    .filter((o) => o.kind === "structure_event")
                    .sort((a, b) => b.confirmedAt - a.confirmedAt || a.id.localeCompare(b.id))
                    .slice(0, 5)
                    .map((o) => (
                      <button type="button" key={o.id} onClick={() => inspect(o.id)}>
                        {chartObjectLabel(o, ru)} · {date(o.confirmedAt, ru)}
                      </button>
                    ))}
                  {!objects.some((o) => o.kind === "structure_event") && (
                    <small>
                      {ru ? "Событий в текущем срезе нет." : "No events in this slice."}
                    </small>
                  )}
                </div>
              )}
            </section>
              </div></section>
            </div>
          </div>
          {professionalPreview && professionalDockSpace === "rail" && layout === "rail" && (!inspectorCollapsed || designActive&&dock!=="chart") && !focus && !analysisFullscreen && !researchOnlySelected && <div
            className="vcp-dock-divider" role="separator" tabIndex={0} aria-orientation="vertical"
            aria-label={ru ? "Ширина панели анализа" : "Analysis panel width"}
            aria-controls="v11-intelligence-inspector" aria-valuemin={professionalDockMin} aria-valuemax={professionalDockMaxWidth}
            aria-valuenow={Math.min(professionalDockWidth, professionalDockMaxWidth)}
            onPointerDown={event => {
              if (!event.isPrimary || event.button !== 0) return;
              event.preventDefault();
              professionalDrag.current = {id:event.pointerId,initial:professionalDockWidth};
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={event => {
              const area = professionalWorkAreaRef.current;
              if (!area || professionalDrag.current?.id !== event.pointerId) return;
              const bounds = area.getBoundingClientRect();
              setProfessionalDockWidth(clampProfessionalDockWidth(bounds.right - event.clientX, area.clientWidth));
            }}
            onPointerUp={event => {
              if (professionalDrag.current?.id !== event.pointerId) return;
              professionalDrag.current = null;
              if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
            }}
            onPointerCancel={() => {
              if (professionalDrag.current) setProfessionalDockWidth(professionalDrag.current.initial);
              professionalDrag.current = null;
            }}
            onLostPointerCapture={() => {professionalDrag.current = null;}}
            onKeyDown={event => {
              const area = professionalWorkAreaRef.current;
              if (!area || !["ArrowLeft","ArrowRight","Home","End","Escape"].includes(event.key)) return;
              if (event.key === "Escape") {
                if (!professionalDrag.current) return;
                setProfessionalDockWidth(professionalDrag.current.initial); professionalDrag.current = null;
              } else {
                const current = clampProfessionalDockWidth(professionalDockWidth,area.clientWidth);
                const requested = event.key === "Home" ? professionalDockMin : event.key === "End" ? professionalDockMaxWidth : current + (event.key === "ArrowLeft" ? 20 : -20);
                setProfessionalDockWidth(clampProfessionalDockWidth(requested,area.clientWidth));
              }
              event.preventDefault();event.stopPropagation();
            }}
          />}
          {panelOpen && !researchOnlySelected && !designActive && (
            <button
              type="button"
              className="v10-panel-mask"
              aria-label={ru ? "Вернуться к графику" : "Return to chart"}
              onClick={() => setPanelOpen(false)}
            />
          )}
          {primaryResearchScope&&<aside className="v10-panel vt-secondary" data-v46-tab={tab}>
            <header className="v10-panel-header"><span className="vcd-inspector-heading">{tab==="ask"?"VETO CoPilot":designLabel("intelligence")} <small>{ru?"График":"Chart"} {activeWorkspacePane+1}</small></span>
              <button type="button" aria-label={ru?"Закрыть":"Close"} onClick={closePanel}><X size={18}/></button>
            </header>
            <div className="v10-panel-scroll" ref={setComparisonDock}/>
          </aside>}
          {!researchOnlySelected && <VetoChartsContextPanel
            control={designActive?control:undefined}
            copilotStrategyReview={copilotReview}
            sentinelMode={v60VisualMode(view.mode)==="clean"?"Clean":v60VisualMode(view.mode)==="smart"?"Smart":"Pro"}
            copilotOwnerKey={memberOwnerId??"guest"}
            context={context}
            keyLevelsScope={keyLevelsScope} keyLevelsSource={candleSource} onApplyKeyLevels={applyKeyLevels}
            rangeRequested={rangeAsk!==null&&rangeAsk===selectedRange} rangeReport={rangeReport} rangeSource={candleSource} onClearRange={clearRange} onNavigateRangeEvidence={navigateRangeEvidence}
            {...(copilotReview && panelOpen && space === "charts" && tab === "ask" ? {copilotProjection:pointAsk&&!activePoint?{status:"INVALID_SELECTION" as const}:projectCopilotContext(context,selectedVerifiedMarket ?? null,candleSource,activePoint?{kind:"CANDLE",closeTime:activePoint.closeTime}:selected?{kind:"OBJECT",id:selected.id}:null,activePoint?activeChartSliceKey+":point:"+activePoint.closeTime+":"+activePoint.nonce:chartContextKey(context)),copilotPointNonce:pointAsk?.nonce??0} : {})}
            tradeNow={marketRead}
            historicalAskSeed={historicalAskSeed}
            tab={tab}
            space={space}
            setTab={next=>designActive&&(next==="scenarios"||next==="ask")?openTab(next):setTab(next)}
            recoveryLayout={designActive}
            decisionTarget={designActive?designDecisionTarget:null}
            decisionVisible={designActive&&decisionChapter==="watch"&&!panelOpen&&(professionalDockSpace==="mobile"?designSection==="decisions":designDesktop==="decisions")}
            {...(designActive?{onContextTarget:setDesignContextTarget,onMtfTarget:setDesignMtfTarget}:{})}
            ru={ru}
            open={designActive?dock==="intelligence"&&!primaryResearchScope:panelOpen}
            onClose={closePanel}
            onSpace={setSpace}
            onSelect={inspect}
            onAction={runAction}
            {...(copilotReview&&!nativePrimaryActive?{onCopilotDrawing:acceptCopilotDrawing}:{})}
            onNavigateSymbol={(s) => {
              chooseMarket(s);
              setSpace("charts");
              setPanelOpen(false);
            }}
            onSelectLevel={(level) => {
              if (!level) return;
              const object = objects.find((o) => o.legacyRef === legacyLevelRef(level));
              if (object) inspect(object.id);
            }}
            onAskObject={() => openTab("ask")}
            onScenario={showScenarioOnChart}
            onWatchEvents={receiveWatchEvents}
            watchFocusNonce={watchFocusNonce}
            watchFollowRequest={watchFollowRequest}
            onFullscreen={() => setAnalysisFullscreen((value) => !value)}
            fullscreen={analysisFullscreen}
            onCopyEvidence={copyEvidence}
            onExportEvidence={exportEvidence}
          />}
          {!replay && !extendedResearch && !researchOnlySelected && watchNotice.length > 0 && (
            <aside className="v29-watch-notice" data-v29-watch-notice role="status" aria-live="polite">
              <div className="v29-watch-notice-head">
                <strong><BellRing size={16} aria-hidden="true"/> VETO WATCH</strong>
                <button type="button" onClick={() => setWatchNotice(previous => previous.slice(1))}
                  aria-label={ru ? "Закрыть уведомление" : "Dismiss watch notice"}>
                  <X size={16}/>
                </button>
              </div>
              <p>{ru ? "Условие по закрытым свечам подтверждено" :
                "Closed-candle condition confirmed"}</p>
              <strong className="v29-watch-notice-result">
                {watchNotice[0]!.symbol} · {watchNotice[0]!.interval.toUpperCase()} ·
                {" "}{watchNotice[0]!.levelKind === "resistance" ? (ru ? "выше" : "above") :
                  (ru ? "ниже" : "below")} {fmt(watchNotice[0]!.threshold)}
              </strong>
              {watchNotice[0]!.confirmedAt !== null && <small>
                {ru ? "Закрытие подтверждения: " : "Confirmation close: "}
                <time dateTime={new Date(watchNotice[0]!.confirmedAt!).toISOString()}>{new Date(watchNotice[0]!.confirmedAt!).toISOString().slice(0,16).replace("T"," ")} UTC</time>
                {" · "}{ru ? "Локальное наблюдение, не торговый сигнал" : "Local observation, not a trade signal"}
              </small>}
              {watchNotice.length > 1 && (
                <small>{ru ? "Ещё подтверждений: " : "More confirmations: "}
                  {watchNotice.length - 1}</small>
              )}
              <button className="v29-watch-notice-action" type="button" onClick={() => {
                const active = watchNotice[0]!;
                chooseMarket(active.symbol, active.interval);
                openTab("scenarios");
                setWatchNotice(previous => previous.slice(1));
              }}>{ru ? "Открыть наблюдение" : "Open watch"} <ArrowUpRight size={14}/></button>
              <small>{ru ? "Локальное уведомление только при открытой странице. Не торговый сигнал." :
                "In-page notice only; no background delivery. Not a trade signal."}</small>
            </aside>
          )}
        </section>
        {!focus && researchOnlySelected && <VetoChartsVenueOverview
          context={context} capabilities={marketCapabilities} ru={ru}
          onOpen={(name)=>{
            setResearchDock(name);setPanelOpen(false);setMoreOpen(false);setTimelineOpen(false);
            scrollToVenueResearch();
          }}
          onTop={()=>{
            document.querySelector(".v10-chart-column")?.scrollIntoView({
              behavior:"smooth",block:"start",
            });
          }}
          onInspect={(id)=>{
            const object=objects.find(o=>o.id===id &&
              o.symbol===symbol&&o.interval===interval&&
              o.source===marketCapabilities.candleSource&&
              result.lastCloseTime!==null&&o.confirmedAt<=result.lastCloseTime);
            if(!object||!marketCapabilities.technical)return;
            inspect(id,true,false);
            window.requestAnimationFrame(()=>document.querySelector(".v10-chart-column")
              ?.scrollIntoView({behavior:"smooth",block:"start"}));
          }}/>}
        {!focus && researchOnlySelected && !replaying &&
          selectedVerifiedMarket?.venue==="Binance" &&
          (selectedVerifiedMarket.base==="BTC"||selectedVerifiedMarket.base==="ETH") &&
          <Suspense fallback={null}>
            <VetoV169ResearchDesk key={symbol} symbol={symbol}
              market={selectedVerifiedMarket} ru={ru} replaying={replaying}
              historicalViewport={context.visibleWindow?.lastCloseTime!=null &&
                result.lastCloseTime!=null &&
                context.visibleWindow.lastCloseTime<result.lastCloseTime}/>
          </Suspense>}
        {!designActive&&designCatalog}
        {researchOnlySelected && researchDock &&
          <VetoChartsVenueResearch context={context} capabilities={marketCapabilities}
            tab={researchDock} ru={ru} onClose={()=>setResearchDock(null)}
            onInspect={id=>{
              const object=objects.find(item=>item.id===id &&
                item.source===marketCapabilities.candleSource &&
                item.symbol===symbol && item.interval===interval &&
                item.confirmedAt<=asOf);
              if(!object || !marketCapabilities.technical)return;
              setView({
                mode:"forensic",
                layers:[...new Set([...view.layers,chartObjectLayer(object)])],
                selectedId:object.id,
                viewport:chartObjectFocusViewport(
                  result.rows,view.viewport,object.anchors.map(a=>a.time),false),
              });
              setResearchDock(null);
              window.requestAnimationFrame(()=>document.querySelector(".v10-chart-column")
                ?.scrollIntoView({behavior:"smooth",block:"start"}));
            }}
            onTimeMachine={()=>{
              setResearchDock(null);setTimelineOpen(true);setMoreOpen(false);
              window.requestAnimationFrame(()=>document.querySelector(".v10-timeline")
                ?.scrollIntoView({behavior:"smooth",block:"start"}));
            }}/>}
        {perfProbe&&<VetoChartsV79PerfHud key={key} ru={ru} mode={rendererMode}
          onModeChange={changeDiagnosticRenderer}/>}
        <footer className="v10-statusbar">
          <span>
            <Activity size={12} />
            {ru
              ? "Наблюдение OHLCV · Без торговых операций"
              : "OHLCV observation · No trade execution"}
          </span>
          <VetoLegalLinks ru={ru} compact />
          <span>
            {storageError
              ? ru
                ? "Локальное сохранение недоступно"
                : "Local persistence unavailable"
              : "VETO CHARTS / HYBRID INTELLIGENCE"}
          </span>
        </footer>
      </main>
      {moreOpen && (
        <button type="button" className="v64-more-backdrop" data-v64-more-backdrop
          aria-label={ru ? "Закрыть меню «Ещё»" : "Close More menu"}
          onClick={() => {
            setMoreOpen(false);
            const trigger=document.querySelector<HTMLButtonElement>("[data-vcd-more-directory]");
            if(trigger?.getClientRects().length)trigger.focus({preventScroll:true});else moreTriggerRef.current?.focus({ preventScroll: true });
          }}/>
      )}
      {moreOpen && (
        <div id="v64-mobile-more" className="v10-more-menu" ref={morePanelRef}
          role="group" aria-label={ru ? "Дополнительные разделы VETO" : "More VETO sections"}>
          <strong className="v64-more-heading">{ru ? "ДОПОЛНИТЕЛЬНО" : "MORE TOOLS"}</strong>
          {!designActive&&<button type="button" data-vcd-mobile-theme={terminalTheme}
            aria-label={terminalTheme==="dark"?labels.switchLight:labels.switchDark}
            onClick={()=>{chooseTerminalTheme(terminalTheme==="dark"?"light":"dark");setMoreOpen(false);requestAnimationFrame(()=>moreTriggerRef.current?.focus({preventScroll:true}));}}>
            {terminalTheme==="dark"?<Sun size={17}/>:<Moon size={17}/>}
            {terminalTheme==="dark"?labels.switchLight:labels.switchDark}
          </button>}
          {designActive&&<button type="button" onClick={()=>setAssetOpen(true)}>
            <Search size={17}/>{ru?"Поиск инструментов":"Asset search"}
          </button>}
          <button type="button" onClick={() => {
            if(designActive)designNavigate("more");
            setMoreOpen(false);
            setPanelOpen(false);
            setPlaying(false);
            setTimelineOpen(true);
          }}>
            <Clock3 size={17}/>{ru ? "Машина времени" : "Time Machine"}
          </button>
          <button type="button" onClick={() => openTab("overview")}>
            <Activity size={17} />{ru ? "Анализ рынка" : "Market analysis"}
          </button>
          <button type="button" onClick={() => openTab("structure")}>
            <TrendingUp size={17} />
            {ru ? "Структура" : "Structure"}
          </button>
          <button type="button" onClick={() => openTab("evidence")}>
            <Crosshair size={17} />
            {ru ? "Доказательства" : "Evidence"}
          </button>
          {!designActive&&<button type="button" onClick={() => chooseSpace("radar")}>
            <Radar size={17} />
            {ru ? "Радар рынка" : "Market Radar"}
          </button>}
          {!designActive&&<button type="button" onClick={() => chooseSpace("research")}>
            <BookOpen size={17} />
            {ru ? "Исследовательская лаборатория" : "Research Lab"}
          </button>}
          {memberExperienceEnabled && selectedIdentityReady && !replay && <a className="v45-more-legal"
            href={accountAssetHref(symbol, interval) ?? "/account"}>
            <Globe2 size={17} aria-hidden="true"/>{ru ? "Анализ рынка в кабинете" : "Asset intelligence"}
          </a>}
          {!designActive&&memberExperienceEnabled && <Link className="v45-more-legal" to={memberSignedIn?"/account":existingUserOnly?"/login":"/register"}>
            <UserRound size={17}/>{memberSignedIn?labels.myAccount:existingUserOnly?labels.signIn:labels.signUp}
          </Link>}
          {!designActive&&<Link className="v45-more-legal" to="/support">
            <BookOpen size={17}/>{ru ? "VETO Assist и поддержка" : "VETO Assist & support"}
          </Link>}
          <button type="button" onClick={() => {setMoreOpen(false);setQuickOpen(true);}}
            data-v26-mobile-quick>
            <Search size={17}/>
            {ru ? "Быстрый переход" : "Quick navigation"}
          </button>
        </div>
      )}
      <VetoChartsCommandPalette open={quickOpen} ru={ru}
        actions={paletteActions} onClose={() => setQuickOpen(false)}/>
      {designActive&&<nav className="vcd-mobile-dock" aria-label={ru?"Разделы терминала":"Terminal sections"}>
        {([["chart",ChartCandlestick,ru?"График":"Chart"],["intelligence",Activity,ru?"Анализ":"Intel"],["decisions",TrendingUp,ru?"Решения":"Decisions"],["live",Radar,"LIVE"],["more",ToolGrid,ru?"Инструменты":"Tools"]] as const).map(([name,Icon,label])=>
          <button key={name} type="button" data-vcd-section={name} ref={name==="more"?moreTriggerRef:undefined}
            aria-current={designSection===name?"page":undefined}
            aria-expanded={name==="chart"?undefined:designSection===name}
            aria-controls={name==="chart"?undefined:panelOpen&&designSection===name?"v11-intelligence-inspector":"vcd-body-"+name}
            onClick={()=>designNavigate(name)}><Icon size={19}/><span>{label}</span></button>)}
      </nav>}
      {!designActive&&<nav
        className="v10-mobile-dock"
        data-v64-active-route={mobileDockActive ?? "context"}
        aria-label={ru ? "Навигация VETO Charts" : "VETO Charts navigation"}
      >
        {(
          [
            ["chart", ChartCandlestick, ru ? "График" : "Charts"],
            ["ask", MessageSquare, "Ask VETO"],
            ["scenarios", TrendingUp, ru ? "Сценарии" : "Scenarios"],
            ["memory", Clock3, ru ? "Память" : "Memory"],
            ["more", MoreHorizontal, ru ? "Ещё" : "More"],
          ] as const
        ).map(([name, Icon, label]) => (
          <button
            type="button"
            key={name}
            ref={name === "more" ? moreTriggerRef : undefined}
            aria-current={mobileDockActive === name ? "page" : undefined}
             aria-disabled={false}
            aria-expanded={name === "more" ? moreOpen : undefined}
            aria-controls={name === "more" && moreOpen ? "v64-mobile-more" : undefined}
            onPointerDown={(event) => {
              dockTouch.current = null;
              dockGesture.current =
                event.pointerType === "touch" ? { name, x: event.clientX, y: event.clientY } : null;
            }}
            onPointerUp={(event) => {
              const touch = dockGesture.current;
              dockGesture.current = null;
              if (
                event.pointerType === "touch" &&
                touch?.name === name &&
                Math.hypot(event.clientX - touch.x, event.clientY - touch.y) < 8
              ) {
                // A native browser can suppress the compatibility click after pinch/pan.
                dockTouch.current = name;
                navigateDock(name);
              }
            }}
            onPointerCancel={() => {
              dockGesture.current = null;
            }}
            onClick={(event) => {
              if (dockTouch.current === name && event.detail > 0) {
                dockTouch.current = null;
                return;
              }
              dockTouch.current = null;
              navigateDock(name);
            }}
          >
            <Icon size={19} />
            <span>{label}</span>
          </button>
        ))}
      </nav>}
      {mobileQaPreview && <VetoChartsV102MobileQa ru={ru} viewport={view.viewport}
        sliceKey={activeChartSliceKey} ready={ready}/>}
      {memberExperienceEnabled && autoTradeOpen && !researchOnlySelected && <div id="v74-auto-trade-native" data-v74-native-host>
        <Suspense fallback={<div role="status" className="v74-at-loading">{ru ? "Загрузка Paper Bot…" : "Loading Paper Bot…"}</div>}>
          <VetoPrivateAutoTrade ru={ru} initialSymbol={symbol}
             initialRunId={focusedPaperRunId} chartReview={paperReview} chartReviewContext={paperReviewContext}
             onClose={() => {setAutoTradeOpen(false);setPaperReview(null);}}/>
        </Suspense>
      </div>}
      </>}
    </div>
  );
}
