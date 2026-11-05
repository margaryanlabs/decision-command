import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  ChartCandlestick,
  ChevronDown,
  Clock3,
  Crosshair,
  Copy,
  Download,
  Layers3,
  Maximize2,
  MessageSquare,
  MoreHorizontal,
  MousePointer2,
  Pause,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Radar,
  Redo2,
  RefreshCw,
  SkipBack,
  SkipForward,
  Trash2,
  TrendingUp,
  Undo2,
  X,
} from "lucide-react";
import { fetchCandles, type Candle } from "@/data/market/market-intelligence";
import {
  analyzeAutoChart,
  closedAutoChartCandles,
  type AutoChartInterval,
  type AutoChartResult,
} from "@/domain/auto-chart-analysis";
import { buildChartReplayWindow } from "@/domain/auto-chart-replay";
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
  flattenDrawingHistories,
  isSupportedManualDrawingStore,
  restoreDrawingHistories,
  renderableManualDrawings,
  moveManualDrawingAnchor,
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
  type ChartViewport,
} from "@/domain/chart-viewport";
import { describeChartObject } from "@/domain/chart-analyst-tools";
import {
  buildChartScenarios,
  resolveChartScenarioSelection,
  type ChartScenario,
  type SelectedChartScenario,
} from "@/domain/chart-scenarios";
import { useI18n } from "@/lib/i18n";
import { VetoChartsCanvas } from "./veto-charts-canvas";
import { VetoChartsErrorBoundary } from "./veto-charts-error-boundary";
import {
  VetoChartsContextPanel,
  type ChartSpace,
  type ContextTab,
} from "./veto-charts-context-panel";
import "./veto-charts-v10.css";
import "./veto-charts-v11.css";
import "./veto-charts-visual-reset.css";
import "./veto-charts-obsidian.css";
import "./veto-mobile-cockpit.css";
import "./veto-lens.css";

const SYMBOLS = ["BTC", "ETH", "SOL"] as const;
type SymbolName = (typeof SYMBOLS)[number];
const INTERVALS: AutoChartInterval[] = ["5m", "15m", "1h", "4h", "1d"];
type Snapshot = {
  key: string;
  rows: Candle[];
  fetchedAt: number;
  pending: boolean;
  failed: boolean;
};
const EMPTY: Snapshot = { key: "", rows: [], fetchedAt: 0, pending: true, failed: false };
type View = {
  viewport: ChartViewport;
  layers: ChartLayer[];
  mode: ChartMode;
  selectedId: string | null;
};
const initialView = (count = 84): View => ({
  viewport: { count, endTime: null, futureBars: Math.round(count * 0.22) },
  layers: ["levels", "structure"],
  mode: "intelligence",
  selectedId: null,
});
const fmt = (n: number | null | undefined) =>
  n == null || !Number.isFinite(n)
    ? "—"
    : new Intl.NumberFormat("en-US", { maximumFractionDigits: n < 10 ? 4 : 2 }).format(n);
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
const DRAWING_KEY = "veto-charts-user-drawings-v10",
  WORKSPACE_KEY = "veto-charts-workspace-v10";
function readyScenarioCandidates(context: ChartContext): ChartScenario[] {
  if (context.replaying || context.result.status !== "READY") return [];
  return buildChartScenarios(context).filter(
    (item) => item.state === "CONDITIONAL" && item.trigger != null,
  );
}

export function VetoChartsExperience() {
  const { locale, setLocale } = useI18n();
  const ru = locale === "ru";
  const standaloneReview = import.meta.env.VITE_CHARTS_REVIEW === "true";
  const [symbol, setSymbol] = useState<SymbolName>("BTC");
  const [interval, setIntervalValue] = useState<AutoChartInterval>("4h");
  const [views, setViews] = useState<Record<string, View>>({});
  const [defaultCount, setDefaultCount] = useState(84);
  const [source, setSource] = useState<Snapshot>(EMPTY);
  const [reload, setReload] = useState(0),
    [clock, setClock] = useState(0);
  const [replay, setReplay] = useState<{ rows: Candle[]; fetchedAt: number; index: number } | null>(
    null,
  );
  const [eventStudy, setEventStudy] = useState<ChartEventStudy | null>(null);
  const [playing, setPlaying] = useState(false),
    [replaySpeed, setReplaySpeed] = useState<1 | 2 | 4>(1),
    [timelineOpen, setTimelineOpen] = useState(false);
  const [tab, setTab] = useState<ContextTab>("overview"),
    [space, setSpace] = useState<ChartSpace>("charts");
  const [panelOpen, setPanelOpen] = useState(false),
    [moreOpen, setMoreOpen] = useState(false),
    [focus, setFocus] = useState(false);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [analysisFullscreen, setAnalysisFullscreen] = useState(false);
  const [toolsExpanded, setToolsExpanded] = useState(false);
  const [lensOpen, setLensOpen] = useState(false);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const inspectorToggleRef = useRef<HTMLButtonElement>(null);
  const closePanel = useCallback(() => {
    setAnalysisFullscreen(false);
    setPanelOpen(false);
    setInspectorCollapsed(true);
    if (window.matchMedia("(min-width:901px)").matches) inspectorToggleRef.current?.focus();
  }, []);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setAnalysisFullscreen(false);
      setFocus(false);
      setMoreOpen(false);
    };
    const fullscreen = () => setFocus(document.fullscreenElement === workspaceRef.current);
    document.addEventListener("keydown", escape);
    document.addEventListener("fullscreenchange", fullscreen);
    return () => {
      document.removeEventListener("keydown", escape);
      document.removeEventListener("fullscreenchange", fullscreen);
    };
  }, []);
  const toggleFocus = async () => {
    if (focus) {
      setFocus(false);
      if (document.fullscreenElement === workspaceRef.current) await document.exitFullscreen();
    } else {
      setFocus(true);
      setPanelOpen(false);
      setAnalysisFullscreen(false);
      // iOS/WebView may not expose the API. In-app Focus remains usable.
      try {
        await workspaceRef.current?.requestFullscreen?.();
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
  const [drawingTool, setDrawingTool] = useState<"cursor" | "horizontal" | "trendline">("cursor");
  const [histories, setHistories] = useState<DrawingHistories>({});
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null),
    [editPrices, setEditPrices] = useState<string[]>([]);
  const [storageReady, setStorageReady] = useState(false),
    [storageError, setStorageError] = useState(false);
  const key = symbol + ":" + interval,
    view = views[key] ?? initialView(defaultCount),
    history = histories[key] ?? emptyDrawingHistory();
  const changeDrawingHistory = useCallback(
    (update: (current: DrawingHistory) => DrawingHistory) =>
      setHistories((current) => updateMarketDrawingHistory(current, key, update)),
    [key],
  );
  const setView = useCallback(
    (patch: Partial<View>) =>
      setViews((old) => ({
        ...old,
        [key]: { ...(old[key] ?? initialView(defaultCount)), ...patch },
      })),
    [key, defaultCount],
  );
  const onViewport = useCallback((viewport: ChartViewport) => setView({ viewport }), [setView]);

  useEffect(() => {
    setDefaultCount(window.matchMedia("(max-width:700px)").matches ? 40 : 120);
    try {
      if (!localStorage.getItem("veto-locale")) setLocale("ru");
      const stored: unknown = JSON.parse(localStorage.getItem(DRAWING_KEY) ?? "[]");
      // Unknown/legacy entries must remain recoverable in localStorage. An
      // automatic filter + write would silently delete them on first mount.
      if (!isSupportedManualDrawingStore(stored)) throw new Error("UNSUPPORTED_DRAWING_STORE");
      setHistories(restoreDrawingHistories(stored));
      const saved: unknown = JSON.parse(localStorage.getItem(WORKSPACE_KEY) ?? "null");
      if (saved && typeof saved === "object") {
        const item = saved as { symbol?: unknown; interval?: unknown; views?: unknown };
        if (SYMBOLS.includes(item.symbol as SymbolName)) setSymbol(item.symbol as SymbolName);
        if (INTERVALS.includes(item.interval as AutoChartInterval))
          setIntervalValue(item.interval as AutoChartInterval);
        if (item.views && typeof item.views === "object") {
          const validated: Record<string, View> = {};
          for (const [name, value] of Object.entries(item.views)) {
            if (
              !/^(BTC|ETH|SOL):(5m|15m|1h|4h|1d)$/.test(name) ||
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
              selectedId: typeof v.selectedId === "string" ? v.selectedId : null,
              viewport: {
                count: Math.max(20, Math.min(240, v.viewport.count)),
                endTime: Number.isFinite(v.viewport.endTime) ? v.viewport.endTime : null,
                futureBars: Number.isFinite(v.viewport.futureBars)
                  ? Math.max(0, Math.min(48, Math.round(v.viewport.futureBars!)))
                  : Math.round(Math.max(20, Math.min(240, v.viewport.count)) * 0.22),
              },
            };
          }
          setViews(validated);
        }
      } else if (window.matchMedia("(max-width: 700px)").matches)
        setViews({ "BTC:4h": { ...initialView(40) } });
    } catch {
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
    // A failed hydration is NOT permission to overwrite the user's saved data
    // with the empty React default. Preserve the raw bytes for recovery.
    if (!storageReady || storageError) return;
    try {
      localStorage.setItem(DRAWING_KEY, JSON.stringify(flattenDrawingHistories(histories)));
      localStorage.setItem(WORKSPACE_KEY, JSON.stringify({ symbol, interval, views }));
    } catch {
      setStorageError(true);
    }
  }, [storageReady, storageError, histories, symbol, interval, views]);
  useEffect(() => {
    let cancelled = false,
      busy = false;
    let controller: AbortController | null = null;
    const run = async () => {
      if (busy) return;
      busy = true;
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller?.abort(), 15_000);
      try {
        const rows = await fetchCandles(symbol, interval, 240, controller.signal);
        if (!cancelled) {
          const now = Date.now();
          setSource({ key, rows, fetchedAt: now, pending: false, failed: false });
          setClock(now);
        }
      } catch {
        if (!cancelled)
          setSource((old) => ({
            key,
            rows: old.key === key ? old.rows : [],
            fetchedAt: old.key === key ? old.fetchedAt : 0,
            pending: false,
            failed: true,
          }));
      } finally {
        window.clearTimeout(timeout);
        busy = false;
      }
    };
    setSource((old) => (old.key === key ? old : { ...EMPTY, key }));
    void run();
    const timer = window.setInterval(() => void run(), 60_000);
    return () => {
      cancelled = true;
      controller?.abort();
      window.clearInterval(timer);
    };
  }, [key, symbol, interval, reload]);
  const current = source.key === key ? source : EMPTY;
  const closed = useMemo(
    () => closedAutoChartCandles(current.rows, interval, current.fetchedAt),
    [current.rows, current.fetchedAt, interval],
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
    () =>
      buildChartReplayWindow(
        frozenRows ?? liveRows ?? [],
        frozenIndex,
        frozenFetchedAt ?? (liveClock || liveFetchedAt || 0),
      ),
    [frozenRows, frozenIndex, frozenFetchedAt, liveRows, liveClock, liveFetchedAt],
  );
  const liveSourceFailed = replay ? false : current.failed;
  const result: AutoChartResult = useMemo(() => {
    const analysis = analyzeAutoChart(historical.candles, interval, historical.asOf);
    return liveSourceFailed
      ? { ...analysis, status: analysis.rows.length ? "STALE" : "INSUFFICIENT" }
      : analysis;
  }, [historical, interval, liveSourceFailed]);
  const structure = useMemo(() => analyzeChartStructure(result), [result]);
  const asOf = result.lastCloseTime == null ? historical.asOf : result.lastCloseTime + 1;
  const objects = useMemo(
    () => buildChartIntelligence(result, structure, symbol, interval, asOf),
    [result, structure, symbol, interval, asOf],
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
  const selected = objects.find((o) => o.id === view.selectedId) ?? null;
  const selectedExplanation = selected ? describeChartObject(selected, ru) : null;
  const displayedWindow = chartWindow(result.rows, view.viewport);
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
  const visible = visibleChartObjects(objects, view.mode, view.layers, selected?.id ?? null);
  // A discovery shortcut resolves the existing registry ID; it creates neither
  // an object nor a forecast, and never overrides an explicit user selection.
  const discoveryObject = visible.find(
    (object) =>
      object.state !== "CANDIDATE" && object.state !== "BROKEN" && object.kind !== "swing",
  );
  const scenario = resolveChartScenarioSelection(context, selectedScenario);
  context.activeScenarioId = scenario?.id ?? null;
  const quickScenarios = readyScenarioCandidates(context);
  const drawings = history.present,
    selectedDrawing = drawings.find((d) => d.id === selectedDrawingId);
  // Undo/Redo and canvas drag can replace a selected drawing's canonical
  // anchors while its numeric form is still mounted. Synchronize only when
  // saved points actually change, never on each keystroke of an unsaved edit.
  useLayoutEffect(() => {
    setEditPrices(selectedDrawing?.points.map((point) => String(point.price)) ?? []);
  }, [selectedDrawing?.id, selectedDrawing?.points]);
  const loadedDrawingCloseTimes = new Set(result.rows.map((row) => row.closeTime));
  const displayableDrawingIds = new Set(
    renderableManualDrawings(drawings, false, loadedDrawingCloseTimes).map((drawing) => drawing.id),
  );
  const ready = result.status === "READY",
    replayMax = (replay?.rows ?? closed).length - 1,
    canReplay = replayMax >= 64;
  const replaying = !!replay;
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
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [changeDrawingHistory, replaying, storageError, storageReady]);
  const openTab = (next: ContextTab) => {
    if (next === "scenarios") setView({ mode: "scenarios" });
    setSpace("charts");
    setTab(next);
    setPanelOpen(true);
    setInspectorCollapsed(false);
    setFocus(false);
    setMoreOpen(false);
  };
  const chooseMarket = (s: SymbolName, tf: AutoChartInterval = interval) => {
    if (s === symbol && tf === interval) return;
    setSymbol(s);
    setIntervalValue(tf);
    setReplay(null);
    setEventStudy(null);
    setPlaying(false);
    setReplaySpeed(1);
    setSelectedScenario(null);
    setSelectedDrawingId(null);
    setLensOpen(false);
    setEditPrices([]);
    setDrawingTool("cursor");
    if (drawingsMenuRef.current) drawingsMenuRef.current.open = false;
  };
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
    if (!openEvidence) setLensOpen(true);
    if (openEvidence || window.matchMedia("(min-width:901px)").matches) openTab("evidence");
  }
  function startReplay(time?: number, keepStudy = false) {
    if (!canReplay) return;
    const rows = replay?.rows ?? closed;
    const index =
      time == null ? Math.max(59, rows.length - 49) : rows.findIndex((c) => c.closeTime === time);
    if (index < 0) return;
    if (!keepStudy) setEventStudy(null);
    // Freeze the original candle series only ONCE. Switching event study
    // checkpoints must reuse that frozen array: it must not recompute both
    // retrospective snapshots or accidentally incorporate a later poll.
    setReplay((old) => ({
      rows: old?.rows ?? [...rows],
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
      source: "Hyperliquid/candleSnapshot",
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
    if (!ready) return;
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
    if (!ready) return;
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
  function exportEventComparison() {
    if (!comparison || !eventStudy || !replay) return;
    // Separate, explicit retrospective export. The ordinary cursor-evidence
    // export stays strictly point-in-time and excludes these future columns.
    const payload = {
      schema: "veto-charts/event-study-comparison/1",
      symbol,
      interval,
      source: "Hyperliquid/candleSnapshot",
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
  function createDrawing(kind: "horizontal" | "trendline", points: DrawingPoint[]) {
    if (replay || storageError || !storageReady) return; // A drawing created now must never be attributed to a historical slice.
    const drawing = {
      id: crypto.randomUUID(),
      origin: "USER" as const,
      symbol,
      interval,
      kind,
      points,
    };
    changeDrawingHistory((old) => commitDrawingHistory(old, [...old.present, drawing].slice(-100)));
    setDrawingTool("cursor");
    setSelectedDrawingId(drawing.id);
    setEditPrices(points.map((p) => String(p.price)));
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
    if (selectedDrawingId === drawingId) setEditPrices(proposed.points.map((p) => String(p.price)));
  }
  const showScenarioOnChart = (candidate: ChartScenario) => {
    setSelectedScenario((previous) =>
      previous?.id === candidate.id && previous.contextKey === candidate.contextKey
        ? null
        : { id: candidate.id, contextKey: candidate.contextKey },
    );
    setView({
      mode: view.mode === "scenarios" ? "scenarios" : "intelligence",
      // A current-slice hypothesis belongs at the latest observed candle.
      viewport: {
        ...view.viewport,
        endTime: null,
        futureBars: view.viewport.futureBars ?? Math.round(view.viewport.count * 0.22),
      },
    });
    setPanelOpen(false);
  };
  const chooseSpace = (next: ChartSpace) => {
    setSpace(next);
    setPanelOpen(true);
    setInspectorCollapsed(false);
    setFocus(false);
    setMoreOpen(false);
  };
  const navigateDock = (name: "chart" | "overview" | "scenarios" | "ask" | "memory" | "more") => {
    if (name === "chart") {
      setPanelOpen(false);
      setMoreOpen(false);
    } else if (name === "memory") chooseSpace("memory");
    else if (name === "more") setMoreOpen((old) => !old);
    else openTab(name);
  };
  const switchMode = (mode: ChartMode) => {
    setView({ mode });
    setAnalysisFullscreen(false);
    setSpace("charts");
    if (mode === "scenarios") openTab("scenarios");
    else {
      setPanelOpen(false);
      setInspectorCollapsed(mode === "clean");
    }
  };
  return (
    <div
      ref={workspaceRef}
      className={`v10-workspace layout-${layout}${focus ? " is-focused" : ""}${inspectorCollapsed ? " inspector-collapsed" : ""}${analysisFullscreen ? " analysis-fullscreen" : ""}`}
      data-workspace-mode={view.mode}
    >
      <header className="v10-command-bar">
        <a href="/veto-charts" className="v10-brand" aria-label="VETO Charts">
          <img src="/veto-mark.svg" width="29" height="29" alt="" />
          <strong>
            VETO<span>INTELLIGENCE</span>
          </strong>
          <small>OBSIDIAN / RESEARCH</small>
        </a>
        <nav
          className="v10-spaces"
          aria-label={ru ? "Режимы рабочего пространства" : "Workspace modes"}
        >
          {(
            [
              ["clean", ru ? "График" : "Chart"],
              ["intelligence", ru ? "Аналитика" : "Intelligence"],
              ["scenarios", "Scenario Lab"],
            ] as [ChartMode, string][]
          ).map(([name, title]) => (
            <button
              type="button"
              key={name}
              aria-current={
                space === "charts" &&
                (view.mode === name || (name === "intelligence" && view.mode === "forensic"))
                  ? "page"
                  : undefined
              }
              onClick={() => switchMode(name)}
            >
              {title}
            </button>
          ))}
        </nav>
        <div className="v10-command-actions">
          <details className="v11-research-menu">
            <summary aria-label={ru ? "Исследовательские инструменты" : "Research tools"}>
              <BookOpen size={16} />
            </summary>
            <div>
              {(
                [
                  ["radar", "Market Radar"],
                  ["memory", "Market Memory"],
                  ["research", "Research Lab"],
                ] as [ChartSpace, string][]
              ).map(([name, label]) => (
                <button
                  type="button"
                  key={name}
                  onClick={(event) => {
                    chooseSpace(name);
                    event.currentTarget.closest("details")?.removeAttribute("open");
                  }}
                >
                  {label}
                  <ArrowUpRight size={12} />
                </button>
              ))}
            </div>
          </details>
          {copyMessage && (
            <span className="v10-copy-state" role="status">
              {copyMessage}
            </span>
          )}
          <button
            ref={inspectorToggleRef}
            type="button"
            className="v11-inspector-toggle"
            aria-label={ru ? "Inspector анализа" : "Intelligence Inspector"}
            aria-expanded={!inspectorCollapsed && !focus}
            aria-controls="v11-intelligence-inspector"
            onClick={() => {
              setInspectorCollapsed(!inspectorCollapsed && !focus);
              setPanelOpen(inspectorCollapsed || focus);
              setFocus(false);
            }}
          >
            {inspectorCollapsed || focus ? (
              <PanelRightOpen size={16} />
            ) : (
              <PanelRightClose size={16} />
            )}
          </button>
          <button
            type="button"
            onClick={() => setLocale(ru ? "en" : "ru")}
            aria-label={ru ? "Switch to English" : "Переключить на русский"}
          >
            {ru ? "RU" : "EN"}
          </button>
          <button
            type="button"
            onClick={() => void copyEvidence()}
            disabled={!ready}
            aria-label={ru ? "Копировать доказательства" : "Copy evidence"}
          >
            <Copy size={15} />
          </button>
          <button
            type="button"
            onClick={exportEvidence}
            disabled={!ready}
            aria-label={ru ? "Экспорт доказательств" : "Export evidence"}
          >
            <Download size={16} />
          </button>
          {standaloneReview ? (
            <span
              className="v10-review-status"
              title={
                ru
                  ? "Публичное превью без авторизации и торговых операций. Рисунки и наблюдения локальны для браузера."
                  : "Public review without authentication or order execution. Drawings and watches remain browser-local."
              }
            >
              {ru ? "ПРЕВЬЮ · БЕЗ ТОРГОВЛИ" : "REVIEW · NO TRADING"}
            </span>
          ) : (
            <a href="/auth?next=%2Fveto-charts">
              {ru ? "Войти" : "Sign in"}
              <ArrowUpRight size={12} />
            </a>
          )}
        </div>
      </header>
      <main className="v10-main">
        <div className="v10-market-bar" data-v15-market-strip>
          <div className="v10-market">
            <div role="group" aria-label={ru ? "Актив" : "Asset"}>
              {SYMBOLS.map((s) => (
                <button
                  type="button"
                  key={s}
                  aria-pressed={s === symbol}
                  onClick={() => chooseMarket(s)}
                >
                  {s}
                </button>
              ))}
            </div>
            <span className="v10-venue">
              USD <small>HYPERLIQUID PERP</small>
            </span>
          </div>
          <div className="v10-last-price">
            <strong>{fmt(result.latestPrice)}</strong>
            {result.lastChangePct != null && (
              <small
                className="v11-price-change"
                data-direction={result.lastChangePct >= 0 ? "up" : "down"}
              >
                {result.lastChangePct >= 0 ? "+" : ""}
                {result.lastChangePct.toFixed(2)}%<span> · {ru ? "за свечу" : "last bar"}</span>
              </small>
            )}
            <span>
              {replay
                ? ru
                  ? "ИСТОРИЧЕСКИЙ CLOSE"
                  : "HISTORICAL CLOSE"
                : ru
                  ? "ЗАКРЫТАЯ СВЕЧА"
                  : "CLOSED CANDLE"}
            </span>
          </div>
          <div className="v10-timeframes" role="group" aria-label={ru ? "Таймфрейм" : "Timeframe"}>
            {INTERVALS.map((tf) => (
              <button
                type="button"
                key={tf}
                aria-pressed={interval === tf}
                onClick={() => chooseMarket(symbol, tf)}
              >
                {tf.toUpperCase()}
              </button>
            ))}
          </div>
          <div
            className="v11-market-context"
            aria-label={ru ? "Контекст закрытых свечей" : "Closed-candle context"}
          >
            <span>
              {ready
                ? result.direction === "UP"
                  ? ru
                    ? "Уклон вверх"
                    : "Upward bias"
                  : result.direction === "DOWN"
                    ? ru
                      ? "Уклон вниз"
                      : "Downward bias"
                    : ru
                      ? "Диапазон"
                      : "Range"
                : ru
                  ? "Контекст недоступен"
                  : "Context unavailable"}
            </span>
            <small>
              EMA20/50 · {objects.length} {ru ? "объектов" : "objects"}
            </small>
          </div>
          <div className="v10-feed-status">
            <i className={ready ? "ready" : ""} />
            <span>
              {replay
                ? ru
                  ? "ИСТОРИЯ"
                  : "REPLAY"
                : current.pending
                  ? ru
                    ? "ЗАГРУЗКА"
                    : "LOADING"
                  : current.failed
                    ? ru
                      ? "ОШИБКА ИСТОЧНИКА"
                      : "SOURCE ERROR"
                    : !ru
                      ? result.status
                      : result.status === "READY"
                        ? "ДАННЫЕ ГОТОВЫ"
                        : result.status === "INSUFFICIENT"
                          ? "МАЛО ДАННЫХ"
                          : result.status === "STALE"
                            ? "УСТАРЕВШИЕ ДАННЫЕ"
                            : "ИСТОЧНИК НЕДОСТУПЕН"}
              <small>{date(result.lastCloseTime, ru)}</small>
            </span>
          </div>
          <div className="v10-market-actions">
            <button
              type="button"
              aria-label={ru ? "Обновить источник" : "Refresh source"}
              onClick={() => setReload((n) => n + 1)}
            >
              <RefreshCw size={16} />
            </button>
            <button
              type="button"
              aria-label={ru ? "Развернуть график" : "Focus chart"}
              aria-pressed={focus}
              onClick={() => void toggleFocus()}
            >
              {focus ? <X size={16} /> : <Maximize2 size={16} />}
            </button>
          </div>
        </div>
        <section className="v10-work-area">
          <div className="v10-chart-column">
            {/* Dedicated mobile command surface: not a compact desktop toolbar. */}
            <div className="v16-mobile-cockpit" data-v16-mobile-cockpit>
              <div className="v16-cockpit-status">
                <span className="v16-cockpit-kicker">VETO <span>/</span> MARKET INTELLIGENCE</span>
                <span className="v16-cockpit-state" data-ready={ready ? "true" : "false"}>
                  <i aria-hidden="true" />
                  {replay ? (ru ? "ИСТОРИЯ" : "REPLAY") : ready ? (ru ? "СВЕЧИ ЗАКРЫТЫ" : "CLOSED BARS") : (ru ? "ДАННЫЕ НЕ ГОТОВЫ" : "DATA NOT READY")}
                </span>
              </div>
              <div className="v16-cockpit-actions" role="group" aria-label={ru ? "Инструменты рабочего пространства" : "Workspace tools"}>
                <button
                  type="button"
                  className="v16-context-mode"
                  aria-pressed={view.mode !== "clean"}
                  onClick={() => switchMode(view.mode === "clean" ? "intelligence" : "clean")}
                >
                  <Activity size={15} aria-hidden="true" />
                  {view.mode === "clean" ? (ru ? "Интеллект" : "Intelligence") : (ru ? "Чистый график" : "Clean chart")}
                </button>
                <button
                  type="button"
                  aria-expanded={toolsExpanded}
                  aria-controls="v16-advanced-controls"
                  onClick={() => setToolsExpanded((value) => !value)}
                >
                  <Layers3 size={15} aria-hidden="true" />
                  {ru ? "Слои / линии" : "Layers / tools"}
                </button>
                <button
                  type="button"
                  className="v16-history-button"
                  aria-label={ru ? "Открыть Time Machine" : "Open Time Machine"}
                  aria-expanded={timelineOpen}
                  onClick={() => {
                    setTimelineOpen((value) => !value);
                  }}
                >
                  <Clock3 size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div id="v16-advanced-controls" className={"v16-advanced-controls" + (toolsExpanded ? " is-expanded" : "")}>
            <div className="v10-chart-toolbar" data-v15-chart-controls>
              <h1>
                {symbol}
                <span> / USD · {interval.toUpperCase()}</span>
              </h1>
              <div
                className="v10-modes"
                role="group"
                aria-label={ru ? "Режим графика" : "Chart mode"}
              >
                {(["clean", "intelligence", "scenarios"] as ChartMode[]).map((mode) => (
                  <button
                    type="button"
                    key={mode}
                    aria-pressed={
                      view.mode === mode || (mode === "intelligence" && view.mode === "forensic")
                    }
                    onClick={() => switchMode(mode)}
                  >
                    {mode === "clean"
                      ? ru
                        ? "Чистый"
                        : "Clean"
                      : mode === "intelligence"
                        ? ru
                          ? "Аналитика"
                          : "Intelligence"
                        : ru
                          ? "Сценарии"
                          : "Scenario Lab"}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="v10-ask-shortcut"
                aria-label="Ask VETO"
                onClick={() => openTab("ask")}
              >
                <MessageSquare size={14} />
                <span>Ask VETO</span>
              </button>
            </div>
            <div className={"v10-drawing-toolbar" + (toolsExpanded ? " v15-tools-open" : "")}>
              <button type="button" className="v15-tools-toggle" aria-expanded={toolsExpanded}
                aria-label={ru ? "Показать инструменты графика" : "Show chart tools"}
                onClick={() => setToolsExpanded((previous) => !previous)}>
                <Layers3 size={16} />
                <span>{ru ? "Инструменты" : "Tools"}</span>
                <ChevronDown size={13} />
              </button>
              <div role="group" aria-label={ru ? "Ручные инструменты" : "Manual tools"}>
                {(
                  [
                    ["cursor", MousePointer2, ru ? "Выбор / сдвиг" : "Select / pan"],
                    ["horizontal", Crosshair, ru ? "Ручной уровень" : "Manual level"],
                    ["trendline", TrendingUp, ru ? "Ручная трендовая" : "Manual trendline"],
                  ] as const
                ).map(([tool, Icon, label]) => (
                  <button
                    type="button"
                    key={tool}
                    aria-label={label}
                    title={label}
                    aria-pressed={drawingTool === tool && !replay && !storageError && storageReady}
                    disabled={(!!replay || storageError || !storageReady) && tool !== "cursor"}
                    onClick={() => setDrawingTool(tool)}
                  >
                    <Icon size={16} />
                  </button>
                ))}
                <span className="v10-divider" />
                <button
                  type="button"
                  aria-label="Undo"
                  disabled={!!replay || storageError || !storageReady || !history.past.length}
                  onClick={() => changeDrawingHistory(undoDrawingHistory)}
                >
                  <Undo2 size={15} />
                </button>
                <button
                  type="button"
                  aria-label="Redo"
                  disabled={!!replay || storageError || !storageReady || !history.future.length}
                  onClick={() => changeDrawingHistory(redoDrawingHistory)}
                >
                  <Redo2 size={15} />
                </button>
              </div>
              <details className="v10-user-drawings-menu" ref={drawingsMenuRef}>
                <summary
                  aria-label={
                    ru ? `Мои линии: ${drawings.length}` : `My drawings: ${drawings.length}`
                  }
                >
                  <TrendingUp size={13} />
                  <span>{ru ? "Мои линии" : "My drawings"}</span>
                  <strong>{drawings.length}</strong>
                  <ChevronDown size={12} />
                </summary>
                <div className="v10-user-drawings-list">
                  {drawings.length === 0 ? (
                    <p>{ru ? "Для этого рынка рисунков нет" : "No drawings for this market"}</p>
                  ) : (
                    drawings.map((drawing) => {
                      const available = displayableDrawingIds.has(drawing.id);
                      return (
                        <div
                          key={drawing.id}
                          data-drawing-row={drawing.id}
                          data-missing-anchor={!available ? "true" : "false"}
                        >
                          <button
                            type="button"
                            aria-label={(ru ? "Редактировать " : "Edit ") + drawing.id}
                            disabled={!!replay || storageError || !storageReady}
                            onClick={() => {
                              setSelectedDrawingId(drawing.id);
                              setEditPrices(drawing.points.map((point) => String(point.price)));
                              setDrawingTool("cursor");
                              if (drawingsMenuRef.current) drawingsMenuRef.current.open = false;
                            }}
                          >
                            <span>
                              {drawing.kind === "horizontal"
                                ? ru
                                  ? "Уровень"
                                  : "Level"
                                : ru
                                  ? "Трендовая"
                                  : "Trendline"}
                            </span>
                            <strong>{fmt(drawing.points[0]?.price)}</strong>
                            {!available && (
                              <small>{ru ? "Опоры вне истории" : "Anchors unavailable"}</small>
                            )}
                          </button>
                          <button
                            type="button"
                            className="v10-user-drawings-delete"
                            aria-label={(ru ? "Удалить " : "Delete ") + drawing.id}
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
              <details className="v10-layer-menu">
                <summary>
                  <Layers3 size={14} />
                  {ru ? "Слои" : "Layers"}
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
                    {ru ? "Все доказательства · Forensic" : "All evidence · Forensic"}
                  </label>
                  {(
                    [
                      "levels",
                      "trendlines",
                      "structure",
                      "fibonacci",
                      "ema",
                      "pivots",
                    ] as ChartLayer[]
                  ).map((l) => (
                    <label key={l}>
                      <input
                        type="checkbox"
                        checked={view.layers.includes(l)}
                        onChange={() =>
                          setView({
                            selectedId:
                              !view.layers.includes(l) && l === "fibonacci"
                                ? (objects.find((o) => o.kind === "fibonacci")?.id ?? null)
                                : selected && chartObjectLayer(selected) === l
                                  ? null
                                  : view.selectedId,
                            layers: view.layers.includes(l)
                              ? view.layers.filter((item) => item !== l)
                              : [...view.layers, l],
                          })
                        }
                      />
                      {l === "levels"
                        ? ru
                          ? "Зоны S/R"
                          : "S/R zones"
                        : l === "trendlines"
                          ? ru
                            ? "Трендовые"
                            : "Trendlines"
                          : l === "structure"
                            ? "BOS / Shift?"
                            : l === "pivots"
                              ? "HH/HL/LH/LL"
                              : l === "ema"
                                ? "EMA 20 / 50"
                                : "Fibonacci"}
                    </label>
                  ))}
                </div>
              </details>
              <span className="v10-layer-summary">
                {view.mode === "clean"
                  ? ru
                    ? "Свечи и ваши рисунки"
                    : "Candles & user drawings"
                  : `${visible.length} ${ru ? "объекта" : "objects"}`}
              </span>
            </div>
            </div>
            {selectedDrawing && !replay && (
              <form
                className="v10-drawing-editor"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (storageError || !storageReady) return;
                  const prices = editPrices.map(Number);
                  if (
                    prices.length !== selectedDrawing.points.length ||
                    prices.some((p) => !Number.isFinite(p) || p <= 0)
                  )
                    return;
                  changeDrawingHistory((old) =>
                    commitDrawingHistory(
                      old,
                      old.present.map((d) =>
                        d.id === selectedDrawing.id
                          ? { ...d, points: d.points.map((p, i) => ({ ...p, price: prices[i]! })) }
                          : d,
                      ),
                    ),
                  );
                }}
              >
                <span>{ru ? "Ручной рисунок" : "User drawing"}</span>
                <small className="v10-manual-edit-hint">
                  {selectedDrawing.kind === "trendline"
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
                      min="0.000001"
                      value={editPrices[i] ?? String(p.price)}
                      onChange={(e) =>
                        setEditPrices((old) =>
                          selectedDrawing.points.map((point, j) =>
                            j === i ? e.target.value : (old[j] ?? String(point.price)),
                          ),
                        )
                      }
                    />
                  </label>
                ))}
                <button type="submit" disabled={storageError || !storageReady}>
                  {ru ? "Сохранить" : "Save"}
                </button>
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
            {!replay &&
              result.status === "READY" &&
              view.viewport.endTime != null &&
              result.lastCloseTime != null &&
              view.viewport.endTime < result.lastCloseTime && (
                <div
                  className="v10-integrity-banner"
                  role="status"
                  data-viewport-provenance="current-snapshot"
                >
                  <span>
                    {ru
                      ? "Прокрутка истории · автоматические объекты рассчитаны по текущему полному срезу. Для анализа без будущих данных включите Time Machine."
                      : "Historical pan · automatic objects use the current full snapshot. Use Time Machine for point-in-time analysis."}
                  </span>
                  <button
                    type="button"
                    className="v10-integrity-return"
                    onClick={() =>
                      setView({
                        viewport: { ...view.viewport, endTime: null },
                      })
                    }
                    aria-label={
                      ru
                        ? "К последней закрытой свече, сохранив масштаб"
                        : "Go to last closed candle without changing zoom"
                    }
                  >
                    <SkipForward size={13} />
                    {ru ? "К последней свече" : "Latest closed"}
                  </button>
                </div>
              )}
            <div className="v17-lens-stage" data-veto-lens-stage>
              <div className="v17-price-canvas">
            <VetoChartsErrorBoundary key={key} ru={ru}>
              <VetoChartsCanvas
                key={key}
                result={result}
                objects={visible}
                selectedId={selected?.id ?? null}
                onSelect={(id) => (id ? inspect(id, false, false) : (setView({ selectedId: null }), setLensOpen(false)))}
                viewport={view.viewport}
                onViewport={onViewport}
                ema={view.mode !== "clean" && view.layers.includes("ema")}
                drawings={drawings}
                drawingTool={replay || storageError || !storageReady ? "cursor" : drawingTool}
                onCreateDrawing={createDrawing}
                onMoveDrawingAnchor={updateDrawingAnchor}
                canEditDrawings={!replay && !storageError && storageReady}
                selectedDrawingId={selectedDrawingId}
                onSelectDrawing={(id) => {
                  const d = drawings.find((item) => item.id === id);
                  setSelectedDrawingId(id);
                  setEditPrices(d?.points.map((p) => String(p.price)) ?? []);
                  setView({ selectedId: null });
                }}
                ru={ru}
                waiting={current.pending}
                sourceFailed={current.failed}
                replaying={!!replay}
                scenario={view.mode === "clean" ? null : scenario}
                scenarios={view.mode === "clean" ? [] : quickScenarios}
                focused={focus}
                onScenarioSelect={(id) => {
                  const candidate = quickScenarios.find((item) => item.id === id);
                  if (candidate) showScenarioOnChart(candidate);
                }}
              />
            </VetoChartsErrorBoundary>
              <div className="v17-lens-overlay" data-veto-lens>
                <button type="button" className="v17-lens-trigger"
                  aria-expanded={lensOpen}
                  aria-label={ru ? "Открыть объяснение VETO LENS" : "Open VETO LENS explanation"}
                  onClick={() => {
                    if (lensOpen) {
                      setLensOpen(false);
                    } else {
                      if (!selected && discoveryObject) inspect(discoveryObject.id, false, false);
                      setLensOpen(true);
                    }
                  }}
                >
                  <Activity size={15} aria-hidden="true" />
                  <strong>VETO LENS</strong>
                  <span>{ru ? "Почему?" : "Why?"}</span>
                  <ChevronDown size={13} aria-hidden="true" />
                </button>
                {lensOpen && (
                  <div className="v17-lens-explanation" role="region"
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
                        <p>{selectedExplanation.conclusion}</p>
                        <small>{selectedExplanation.invalidation}</small>
                        <div className="v17-lens-explanation-actions">
                          <span><i aria-hidden="true" />{ru ? "Алгоритмическое доказательство" : "Algorithmic evidence"}</span>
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
              </div>
              </div>
            {view.mode !== "clean" &&
              quickScenarios.length > 0 &&
              view.viewport.endTime == null &&
              space === "charts" &&
              !focus && (
                <section
                  className="v13-market-thesis"
                  data-v13-market-thesis
                  data-v16-market-conditions
                  aria-label={ru ? "Сценарии текущего рынка" : "Current market scenarios"}
                >
                  <div className="v13-thesis-intro">
                    <span className="v13-thesis-dot" aria-hidden="true" />
                    <div>
                      <span className="v14-readout-eyebrow">VETO / DECISION INTELLIGENCE</span>
                      <strong>
                        {ru
                          ? result.direction === "UP" ? "Преобладает рост" : result.direction === "DOWN" ? "Преобладает снижение" : "Рынок в диапазоне"
                          : result.direction === "UP" ? "Upward market bias" : result.direction === "DOWN" ? "Downward market bias" : "Range market"}
                      </strong>
                      <small>{ru ? "Две условные границы · не торговый сигнал" : "Two conditional boundaries · not a trading signal"}</small>
                    </div>
                  </div>
                  <div className="v13-thesis-conditions">
                    {quickScenarios.map((candidate) => (
                      <button
                        type="button"
                        key={candidate.id}
                        data-v13-scenario={candidate.direction}
                        aria-pressed={scenario?.id === candidate.id}
                        onClick={() => showScenarioOnChart(candidate)}
                        title={
                          ru
                            ? "Показать условную границу на графике"
                            : "Show the conditional boundary on the chart"
                        }
                      >
                        <span>
                          {candidate.direction === "ABOVE"
                            ? ru
                              ? "ВЫШЕ"
                              : "ABOVE"
                            : ru
                              ? "НИЖЕ"
                              : "BELOW"}
                        </span>
                        <strong>{fmt(candidate.trigger)}</strong>
                        <small>{ru ? "2 закрытия для подтверждения" : "2 closes to confirm"}</small>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="v13-thesis-details"
                    onClick={() => openTab("scenarios")}
                  >
                    {ru ? "Разобрать сценарии" : "Explore scenarios"} <ArrowUpRight size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="v14-chart-zoom"
                    onClick={() => setView({
                      viewport: { count: 76, endTime: null, futureBars: 12 },
                    })}
                  >
                    <Maximize2 size={14} aria-hidden="true" />
                    {ru ? "Крупнее график" : "Closer chart"}
                  </button>
                </section>
              )}
            {space === "charts" && !focus && (
              <section className="v15-decision-footer" data-v16-ask-entry aria-label={ru ? "Интеллект рынка" : "Market intelligence actions"}>
                <button className="v15-ai-entry" type="button" onClick={() => openTab("ask")} aria-label="Ask VETO">
                  <span className="v15-ai-mark"><Activity size={19} aria-hidden="true" /></span>
                  <span className="v15-ai-copy">
                    <strong>Ask VETO <span>· {ru ? "АНАЛИТИКА" : "INTELLIGENCE"}</span></strong>
                    <small>{ru ? "Почему эта структура? Что изменится при пробое?" : "Why this structure? What changes on a break?"}</small>
                  </span>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </button>
                <button className="v15-memory-entry" type="button" onClick={() => chooseSpace("memory")}>
                  <Clock3 size={17} aria-hidden="true" />
                  <span>{ru ? "Рыночная память" : "Market Memory"}</span>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </button>
              </section>
            )}

            {view.mode === "scenarios" && (
              <div className="v11-scenario-availability" role="status">
                {ru
                  ? "Траектория цены и калиброванная вероятность недоступны. Пунктир обозначает условия на наблюдаемых уровнях."
                  : "Price paths and calibrated probabilities unavailable. Dashed levels mark conditions from observed evidence."}
              </div>
            )}
            {!selected &&
              !selectedDrawing &&
              ready &&
              discoveryObject &&
              view.viewport.endTime == null && (
                <button
                  type="button"
                  className="v11-evidence-entry"
                  data-discovery-object={discoveryObject.id}
                  onClick={() => inspect(discoveryObject.id, false, false)}
                >
                  <Crosshair size={15} />
                  <strong>{ru ? "Почему эта линия?" : "Why this line?"}</strong>
                  <span>
                    {chartObjectLabel(discoveryObject, ru)} · {fmt(discoveryObject.price)}
                  </span>
                  <ArrowUpRight size={14} />
                </button>
              )}
            {selected && selectedExplanation && view.mode !== "clean" && (
              <section
                className="v10-selection-brief"
                aria-label={
                  ru ? "Объяснение выбранного построения" : "Selected construction explanation"
                }
                data-selected-evidence={selected.kind}
              >
                <div className="v10-selection-brief-content">
                  <div className="v10-selection-brief-heading">
                    <span className={"v10-selection-brief-side " + selected.side} />
                    <strong>{chartObjectLabel(selected, ru)}</strong>
                    <span className="v10-selection-brief-state">{selected.state}</span>
                    <span className="v10-selection-brief-price">{fmt(selected.price)}</span>
                  </div>
                  <p>{selectedExplanation.conclusion}</p>
                  <small>
                    {ru ? "Подтверждено: " : "Confirmed: "}
                    {date(selected.confirmedAt, ru)}
                    {" · "}
                    {selected.anchors.length} {ru ? "опор" : "anchors"}
                    {" · "}
                    {ru ? "не вероятность сделки" : "not trade probability"}
                  </small>
                </div>
                <div className="v10-selection-brief-actions">
                  <button type="button" onClick={() => openTab("evidence")}>
                    {ru ? "Почему?" : "Why?"} <ArrowUpRight size={13} />
                  </button>
                  <button type="button" onClick={() => inspect(selected.id, true)}>
                    <Crosshair size={13} /> {ru ? "К опорам" : "Find anchors"}
                  </button>
                  <button
                    type="button"
                    className="v10-selection-brief-clear"
                    onClick={() => setView({ selectedId: null })}
                    aria-label={ru ? "Снять выбор объекта" : "Clear evidence selection"}
                  >
                    <X size={14} />
                  </button>
                </div>
              </section>
            )}
            <section className={"v10-timeline " + (timelineOpen ? "expanded" : "")} data-v16-history>
              <header>
                <button
                  type="button"
                  onClick={() => setTimelineOpen(!timelineOpen)}
                  aria-expanded={timelineOpen}
                >
                  <Clock3 size={15} /> TIME MACHINE <ChevronDown size={12} />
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
                  onClick={() =>
                    replay
                      ? (setReplay(null),
                        setEventStudy(null),
                        setSelectedScenario(null),
                        setPlaying(false),
                        // Returning to live candles dismisses the mobile
                        // temporal sheet so chart evidence is tappable again.
                        setTimelineOpen(window.matchMedia("(min-width:901px)").matches),
                        setView({
                          selectedId: null,
                          viewport: { ...view.viewport, endTime: null },
                        }))
                      : startReplay()
                  }
                >
                  {replay ? (ru ? "К текущему срезу" : "Return to current") : "Replay"}
                </button>
              </header>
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
                    disabled={!replay || replay.index <= 0}
                    onClick={() =>
                      setReplay((old) =>
                        old ? { ...old, index: Math.max(0, old.index - 1) } : null,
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
                    min="0"
                    max={Math.max(0, replayMax)}
                    disabled={!replay}
                    value={replay?.index ?? Math.max(0, replayMax)}
                    onChange={(e) => {
                      setPlaying(false);
                      const index = Number(e.target.value);
                      setReplay((old) => (old ? { ...old, index } : null));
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
            </div>
          </div>
          {panelOpen && (
            <button
              type="button"
              className="v10-panel-mask"
              aria-label={ru ? "Вернуться к графику" : "Return to chart"}
              onClick={() => setPanelOpen(false)}
            />
          )}
          <VetoChartsContextPanel
            context={context}
            tab={tab}
            space={space}
            setTab={setTab}
            ru={ru}
            open={panelOpen}
            onClose={closePanel}
            onSpace={setSpace}
            onSelect={inspect}
            onAction={runAction}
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
            onFullscreen={() => setAnalysisFullscreen((value) => !value)}
            fullscreen={analysisFullscreen}
          />
        </section>
        <footer className="v10-statusbar">
          <span>
            <Activity size={12} />
            {ru
              ? "Наблюдение OHLCV · Без торговых операций"
              : "OHLCV observation · No trade execution"}
          </span>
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
        <div className="v10-more-menu">
          <button type="button" onClick={() => openTab("overview")}>
            <Activity size={17} />{ru ? "Анализ рынка" : "Market analysis"}
          </button>
          <button type="button" disabled={!ready} onClick={() => { void copyEvidence(); setMoreOpen(false); }}>
            <Copy size={17} />
            {ru ? "Копировать доказательства" : "Copy evidence"}
          </button>
          <button type="button" disabled={!ready} onClick={() => { exportEvidence(); setMoreOpen(false); }}>
            <Download size={17} />
            {ru ? "Экспорт доказательств" : "Export evidence"}
          </button>
          <button type="button" onClick={() => openTab("structure")}>
            <TrendingUp size={17} />
            {ru ? "Структура" : "Structure"}
          </button>
          <button type="button" onClick={() => openTab("evidence")}>
            <Crosshair size={17} />
            {ru ? "Доказательства" : "Evidence"}
          </button>
          <button type="button" onClick={() => chooseSpace("radar")}>
            <Radar size={17} />
            Market Radar
          </button>
          <button type="button" onClick={() => chooseSpace("memory")}>
            <Clock3 size={17} />
            Market Memory
          </button>
          <button type="button" onClick={() => chooseSpace("research")}>
            <BookOpen size={17} />
            Research Lab
          </button>
        </div>
      )}
      <nav
        className="v10-mobile-dock"
        aria-label={ru ? "Навигация VETO Charts" : "VETO Charts navigation"}
      >
        {(
          [
            ["chart", ChartCandlestick, ru ? "Рынок" : "Market"],
            ["scenarios", TrendingUp, ru ? "Сценарии" : "Scenarios"],
            ["ask", MessageSquare, "Ask VETO"],
            ["memory", Clock3, ru ? "Память" : "Memory"],
            ["more", MoreHorizontal, ru ? "Ещё" : "More"],
          ] as const
        ).map(([name, Icon, label]) => (
          <button
            type="button"
            key={name}
            aria-current={
              name === "chart"
                ? !panelOpen
                  ? "page"
                  : undefined
                : name === "memory"
                  ? panelOpen && space === "memory" ? "page" : undefined
                  : name === "more"
                    ? moreOpen ? "page" : undefined
                    : name === tab && panelOpen
                      ? "page"
                      : undefined
            }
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
      </nav>
    </div>
  );
}
