import { useEffect, useMemo, useRef, useState } from "react";
import {
  Copy,
  BarChart3,
  GitBranch,
  ListFilter,
  Sparkles,
  MoreHorizontal,
  Crosshair,
  Download,
  Expand,
  Layers3,
  Minus,
  MousePointer2,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  TrendingUp,
  X,
  Clock3,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { fetchCandles, type Candle } from "@/data/market/market-intelligence";
import {
  analyzeAutoChart,
  closedAutoChartCandles,
  type AutoChartInterval,
  type AutoChartLevel,
} from "@/domain/auto-chart-analysis";
import { buildChartReplayWindow } from "@/domain/auto-chart-replay";
import { analyzeChartStructure, type EvidenceTrendline } from "@/domain/veto-charts-structure";
import {
  buildChartObjects,
  buildChartScenarios,
  drawingHistory,
  parseManualObjects,
  visibleChartObjects,
  type ChartAsset,
  type ChartContext,
  type ChartIntelligenceObject,
  type ChartLayer,
  type ChartMode,
  type ChartScenario,
  type DrawingHistory,
} from "@/domain/veto-charts-workspace";
import { validChartAction, type ChartUIAction } from "@/domain/veto-charts-tools";
import { VetoChartsCanvas, type ChartDrawingTool, type ChartViewport } from "./veto-charts-canvas";
import { VetoChartsIntelligencePanel, type ChartPanelTab } from "./veto-charts-intelligence-panel";
import { useI18n } from "@/lib/i18n";
import "./veto-charts-v10.css";

const SYMBOLS: ChartAsset[] = ["BTC", "ETH", "SOL"];
const INTERVALS: AutoChartInterval[] = ["5m", "15m", "1h", "4h", "1d"];
const DEFAULT_LAYERS: ChartLayer[] = ["levels", "trendlines", "structure"];
const EMPTY_HISTORY: DrawingHistory = { past: [], present: [], future: [] };
type Space = "charts" | "radar" | "memory" | "research";
type Source = { key: string; rows: Candle[]; pending: boolean; failed: boolean; fetchedAt: number };
const EMPTY: Source = { key: "", rows: [], pending: true, failed: false, fetchedAt: 0 };
const fmt = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v)
    ? "—"
    : new Intl.NumberFormat("en-US", { maximumFractionDigits: v < 10 ? 4 : 2 }).format(v);
const date = (v: number | null, ru: boolean) =>
  v == null
    ? "—"
    : new Date(v).toLocaleString(ru ? "ru-RU" : "en-US", {
        timeZone: "UTC",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }) + " UTC";

/** Both application routes use this workspace and the original deterministic engines. */
export function VetoChartsExperience({
  embedded = false,
  initialSymbol = "BTC",
  onSymbolChange,
}: {
  embedded?: boolean;
  initialSymbol?: ChartAsset;
  onSymbolChange?: (asset: ChartAsset) => void;
}) {
  const { locale, setLocale } = useI18n(),
    ru = locale === "ru";
  const [symbol, setSymbol] = useState<ChartAsset>(initialSymbol);
  const [interval, setIntervalValue] = useState<AutoChartInterval>("4h");
  const [source, setSource] = useState<Source>(EMPTY);
  const [reload, setReload] = useState(0),
    [clock, setClock] = useState(0);
  const [replay, setReplayPosition] = useState<number | null>(null);
  const [replaySnapshot, setReplaySnapshot] = useState<Source | null>(null);
  const [selection, setSelection] = useState<string | null>(null);
  const [layers, setLayers] = useState<ChartLayer[]>(DEFAULT_LAYERS);
  const [scenarioId, setScenarioId] = useState<string | null>(null);
  const [mode, setMode] = useState<ChartMode>("intelligence");
  const [viewport, setViewport] = useState<ChartViewport>({ bars: 90, endTime: null });
  const [space, setSpace] = useState<Space>("charts");
  const [panel, setPanel] = useState<{ tab: ChartPanelTab; nonce: number }>({
    tab: "observations",
    nonce: 0,
  });
  const [mobilePanel, setMobilePanel] = useState(false),
    [more, setMore] = useState(false);
  const [timeline, setTimeline] = useState(false),
    [focus, setFocus] = useState(false);
  const [tool, setTool] = useState<ChartDrawingTool>("cursor");
  const [history, setHistory] = useState<DrawingHistory>(EMPTY_HISTORY);
  const [manualId, setManualId] = useState<string | null>(null);
  const [storageError, setStorageError] = useState(false),
    [hydratedKey, setHydratedKey] = useState("");
  const [copied, setCopied] = useState(false);
  const [exportError, setExportError] = useState(false);
  useEffect(() => {
    if (!mobilePanel || !window.matchMedia("(max-width:820px)").matches) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobilePanel]);
  const panelRef = useRef<HTMLElement>(null);
  const requestKey = `${symbol}:${interval}`;
  const storedViewport = useRef(new Map<string, ChartViewport>());
  const drawingKey = `veto-charts-drawings-v1:${requestKey}`;
  useEffect(() => {
    try {
      if (!localStorage.getItem("veto-locale")) setLocale("ru");
    } catch {
      /* Session locale remains available. */
    }
  }, [setLocale]);
  useEffect(() => {
    setClock(Date.now());
    const timer = window.setInterval(() => setClock(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const run = async () => {
      try {
        const rows = await fetchCandles(symbol, interval, 240, controller.signal);
        if (!cancelled) {
          const now = Date.now();
          setSource({ key: requestKey, rows, pending: false, failed: false, fetchedAt: now });
          setClock(now);
        }
      } catch {
        if (!cancelled)
          setSource((previous) => ({
            key: requestKey,
            rows: previous.key === requestKey ? previous.rows : [],
            pending: false,
            failed: true,
            fetchedAt: previous.key === requestKey ? previous.fetchedAt : 0,
          }));
      }
    };
    setSource({ ...EMPTY, key: requestKey });
    void run();
    const timer = window.setInterval(() => void run(), 60_000);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [requestKey, symbol, interval, reload]);
  useEffect(() => {
    setStorageError(false);
    setManualId(null);
    try {
      setHistory({
        ...EMPTY_HISTORY,
        present: parseManualObjects(
          JSON.parse(localStorage.getItem(drawingKey) || "[]"),
          symbol,
          interval,
        ),
      });
    } catch {
      setHistory(EMPTY_HISTORY);
      setStorageError(true);
    }
    setHydratedKey(drawingKey);
  }, [drawingKey, symbol, interval]);
  useEffect(() => {
    if (hydratedKey !== drawingKey) return;
    try {
      localStorage.setItem(drawingKey, JSON.stringify(history.present));
    } catch {
      setStorageError(true);
    }
  }, [history.present, hydratedKey, drawingKey]);
  const current =
    replay != null && replaySnapshot?.key === requestKey
      ? replaySnapshot
      : source.key === requestKey
        ? source
        : EMPTY;
  const setReplay = (value: number | null | ((previous: number | null) => number | null)) => {
    const next = typeof value === "function" ? value(replay) : value;
    if (replay == null && next != null) setReplaySnapshot(current);
    if (next == null) setReplaySnapshot(null);
    setReplayPosition(next);
    setTool("cursor");
  };
  // Freeze the fetched, validated sequence during replay; clock freshness only affects live observations.
  const closed = useMemo(
    () => closedAutoChartCandles(current.rows, interval, current.fetchedAt || clock),
    [current.rows, current.fetchedAt, interval, clock],
  );
  const historical = useMemo(
    () => buildChartReplayWindow(closed, replay, replay == null ? clock : current.fetchedAt),
    [closed, replay, clock, current.fetchedAt],
  );
  const result = useMemo(
    () => analyzeAutoChart(historical.candles, interval, historical.asOf),
    [historical.candles, historical.asOf, interval],
  );
  const status = current.pending ? "LOADING" : current.failed ? "SOURCE_ERROR" : result.status;
  const ready = status === "READY";
  const structure = useMemo(() => analyzeChartStructure(result), [result]);
  const objects = useMemo(
    () => (ready ? buildChartObjects(symbol, interval, result, structure) : []),
    [ready, symbol, interval, result, structure],
  );
  const selected = objects.find((o) => o.id === selection) ?? null;
  const selectedManual = history.present.find((d) => d.id === manualId) ?? null;
  const context: ChartContext = {
    key: `${requestKey}:${result.lastCloseTime}:${status}:${replay == null ? "recent" : "replay"}`,
    asset: symbol,
    interval,
    asOf: result.lastCloseTime ?? historical.asOf,
    status,
    replaying: replay != null,
    result,
    structure,
    objects,
    selectedId: selected?.id ?? null,
  };
  const activeScenario =
    buildChartScenarios(context).find((s) => s.id === scenarioId && s.threshold != null) ?? null;
  const showScenario = (scenario: ChartScenario) => {
    if (!ready || !buildChartScenarios(context).some((s) => s.id === scenario.id)) return;
    setScenarioId(scenario.id);
    setMobilePanel(false);
    setSelection(scenario.objectId);
    if (mode === "clean") setMode("intelligence");
  };
  const visible = useMemo(
    () => visibleChartObjects(objects, mode, layers, selected?.id ?? null),
    [objects, mode, layers, selected],
  );
  const requestPanel = (tab: ChartPanelTab, open = true) => {
    setPanel((p) => ({ tab, nonce: p.nonce + 1 }));
    setMobilePanel(open);
    setMore(false);
  };
  const inspect = (object: ChartIntelligenceObject) => {
    setSelection(object.id);
    setManualId(null);
    setFocus(false);
    setLayers((currentLayers) =>
      currentLayers.includes(object.layer) ? currentLayers : [...currentLayers, object.layer],
    );
    if (mode === "clean") setMode("intelligence");
    // Keep canvas visible on a phone; opening Evidence is an explicit dock action.
    requestPanel("evidence", true);
  };
  const chooseMarket = (asset: ChartAsset, tf: AutoChartInterval) => {
    storedViewport.current.set(requestKey, viewport);
    setTool("cursor");
    setSymbol(asset);
    setIntervalValue(tf);
    onSymbolChange?.(asset);
    setViewport(
      storedViewport.current.get(`${asset}:${tf}`) ?? {
        bars: window.matchMedia("(max-width:600px)").matches ? 42 : 90,
        endTime: null,
      },
    );
    setReplay(null);
    setSelection(null);
    setManualId(null);
  };
  useEffect(() => {
    if (window.matchMedia("(max-width:600px)").matches) setViewport((v) => ({ ...v, bars: 42 }));
  }, []);
  const selectLevel = (level: AutoChartLevel | null) => {
    if (!level) {
      setSelection(null);
      return;
    }
    const object = objects.find(
      (o) =>
        o.geometry.kind === "zone" &&
        o.geometry.side === level.kind &&
        o.geometry.price === level.price,
    );
    if (object) inspect(object);
  };
  const selectLine = (line: EvidenceTrendline) => {
    const object = objects.find((o) => o.id.endsWith(`trend:${line.id}`));
    if (object) inspect(object);
  };
  const replayAt = (time: number) => {
    const index = closed.findIndex((c) => c.closeTime === time);
    if (index < 0) return;
    setReplay(index);
    setTimeline(true);
    setViewport((v) => ({ ...v, endTime: null }));
    setMobilePanel(false);
  };
  const applyAction = (action: ChartUIAction) => {
    if (!validChartAction(action, context)) return;
    if (action.type === "HIGHLIGHT_OBJECT") {
      const object = objects.find((o) => o.id === action.objectId);
      if (object) inspect(object);
    } else if (action.type === "OPEN_REPLAY") replayAt(action.closeTime);
    else setLayers(action.layers);
  };
  const navigate = (next: Space) => {
    setSpace(next);
    setMore(false);
    if (next !== "charts")
      requestPanel(next === "radar" ? "radar" : next === "memory" ? "memory" : "delta");
    else setMobilePanel(false);
  };
  const changeHistory = (action: Parameters<typeof drawingHistory>[1]) =>
    setHistory((h) => drawingHistory(h, action));
  const exportPayload = () => ({
    schema: "veto-charts-workspace/10.1",
    priceType: "LAST_CLOSED_CANDLE",
    source: "Hyperliquid",
    capturedAt: new Date().toISOString(),
    origin: replay == null ? "RECENT_RECONSTRUCTION" : "HISTORICAL_RECONSTRUCTION",
    context,
    scenarios: "See deterministic scenario model; no saved forecast or verified outcome",
    manualObjects: history.present,
    serverSigned: false,
  });
  const copyEvidence = async () => {
    if (!ready) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(exportPayload(), null, 2));
      setCopied(true);
    } catch {
      setExportError(true);
    }
  };
  const download = () => {
    if (!ready) return;
    try {
      const payload = exportPayload();
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `veto-${symbol}-${interval}-evidence.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportError(false);
    } catch {
      setExportError(true);
    }
  };
  const relativeVolume =
    result.rows.length >= 21
      ? result.rows.at(-1)!.volume /
        Math.max(0.00001, result.rows.slice(-21, -1).reduce((sum, c) => sum + c.volume, 0) / 20)
      : null;
  const sourceText =
    status === "LOADING"
      ? ru
        ? "Загрузка источника"
        : "Loading source"
      : status === "SOURCE_ERROR"
        ? ru
          ? "Источник недоступен"
          : "Source unavailable"
        : status === "STALE"
          ? ru
            ? "Устаревшие свечи"
            : "Stale candles"
          : status === "INSUFFICIENT"
            ? ru
              ? "Недостаточно истории"
              : "Insufficient history"
            : ru
              ? "Закрытые свечи проверены"
              : "Closed candles verified";
  const label = (layer: ChartLayer) =>
    ({
      levels: ru ? "Зоны S/R" : "S/R zones",
      trendlines: ru ? "Трендовые" : "Trendlines",
      structure: "BOS / Shift",
      pivots: "HH / HL / LH / LL",
      fibonacci: "Fibonacci",
      ema: "EMA 20/50",
    })[layer];
  return (
    <div
      className={`v10-app${embedded ? " v10-embedded" : ""}${focus ? " v10-focus" : ""}`}
      data-mobile-panel={mobilePanel}
      data-space={space}
      onKeyDown={(event) => {
        if (
          (event.ctrlKey || event.metaKey) &&
          event.key.toLowerCase() === "z" &&
          !(event.target instanceof HTMLInputElement)
        ) {
          event.preventDefault();
          changeHistory({ type: event.shiftKey ? "REDO" : "UNDO" });
        }
      }}
    >
      <header className="v10-command">
        <a
          href={embedded ? "/charts" : "/veto-charts"}
          className="v10-brand"
          aria-label="VETO Charts"
        >
          <img src="/veto-mark.svg" width="28" height="28" alt="" />
          <strong>VETO</strong>
          <span>
            CHARTS<span className="v10-edition"> / 10</span>
          </span>
        </a>
        <nav className="v10-spaces" aria-label={ru ? "Рабочие пространства" : "Workspaces"}>
          {(["charts", "radar", "memory", "research"] as Space[]).map((s) => (
            <button
              key={s}
              type="button"
              aria-current={space === s ? "page" : undefined}
              onClick={() => navigate(s)}
            >
              {s === "charts"
                ? "Charts"
                : s === "radar"
                  ? "Market Radar"
                  : s === "memory"
                    ? "Market Memory"
                    : "Research Lab"}
            </button>
          ))}
        </nav>
        <div className="v10-command-actions">
          <span className="v10-source-dot" data-ready={ready} />
          <span className="v10-source-name">HYPERLIQUID</span>
          <button
            type="button"
            onClick={() => setLocale(ru ? "en" : "ru")}
            aria-label={ru ? "Сменить язык" : "Change language"}
          >
            {ru ? "RU" : "EN"}
          </button>
          <button
            type="button"
            onClick={() => setFocus((v) => !v)}
            aria-label={ru ? "Режим фокуса" : "Focus mode"}
          >
            {focus ? <X size={16} /> : <Expand size={16} />}
          </button>
        </div>
      </header>
      <section className="v10-market-bar" aria-label={ru ? "Управление рынком" : "Market controls"}>
        <div className="v10-market-select">
          <div className="v10-assets" role="group" aria-label={ru ? "Актив" : "Asset"}>
            {SYMBOLS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={s === symbol}
                onClick={() => chooseMarket(s, interval)}
              >
                {s}
              </button>
            ))}
          </div>
          <span className="v10-market-venue">{symbol}/USD · PERP</span>
        </div>
        <div className="v10-last-price">
          <strong>{fmt(result.latestPrice)}</strong>
          <span>{ru ? "Цена закрытия" : "Last closed price"}</span>
          {ready && result.lastChangePct != null && (
            <b className={result.lastChangePct >= 0 ? "v10-positive" : "v10-negative"}>
              {result.lastChangePct >= 0 ? "+" : ""}
              {result.lastChangePct.toFixed(2)}%<small>20 {ru ? "свечей" : "bars"}</small>
            </b>
          )}
        </div>
        <div className="v10-intervals" role="group" aria-label={ru ? "Таймфрейм" : "Timeframe"}>
          {INTERVALS.map((tf) => (
            <button
              key={tf}
              type="button"
              aria-pressed={tf === interval}
              onClick={() => chooseMarket(symbol, tf)}
            >
              {tf.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="v10-market-actions">
          <button
            type="button"
            disabled={!ready}
            onClick={() => void copyEvidence()}
            aria-label={ru ? "Копировать доказательства" : "Copy evidence"}
            title={copied ? (ru ? "Скопировано" : "Copied") : "JSON"}
          >
            <Copy size={15} />
          </button>
          <button
            type="button"
            onClick={() => setReload((r) => r + 1)}
            aria-label={ru ? "Обновить данные" : "Refresh data"}
          >
            <RefreshCw size={16} />
          </button>
          <button
            type="button"
            onClick={download}
            disabled={!ready}
            aria-label={ru ? "Экспорт доказательств" : "Export evidence"}
          >
            <Download size={16} />
          </button>
        </div>
      </section>
      <div className="v10-statusbar" role="status">
        <span className={`v10-status v10-status-${status.toLowerCase()}`}>{status}</span>
        <span>{sourceText}</span>
        <span className="v10-status-time">{date(result.lastCloseTime, ru)}</span>
        {replay != null && (
          <strong className="v10-reconstruction">
            {ru ? "ИСТОРИЧЕСКАЯ РЕКОНСТРУКЦИЯ" : "HISTORICAL RECONSTRUCTION"}
          </strong>
        )}
      </div>
      {exportError && (
        <p role="alert" className="v10-notice">
          {ru ? "Не удалось создать экспорт." : "Export failed."}
        </p>
      )}
      <div className="v10-workspace">
        <section className="v10-market-canvas" aria-label="Market Canvas">
          <div className="v10-chart-heading">
            <div>
              <span className="v10-kicker">
                {symbol} · {interval.toUpperCase()} / {ru ? "СТРУКТУРА РЫНКА" : "MARKET STRUCTURE"}
              </span>
              <h1>
                {ready
                  ? structure.latestSwingState === "UNAVAILABLE"
                    ? ru
                      ? "Наблюдаемая структура"
                      : "Observed structure"
                    : structure.latestSwingState
                  : ru
                    ? "Ожидаем подтверждения"
                    : "Awaiting verified history"}
              </h1>
            </div>
            <button
              type="button"
              className="v10-ask"
              onClick={() => {
                setFocus(false);
                setSpace("charts");
                requestPanel("ask");
              }}
            >
              ✦ Ask VETO
            </button>
          </div>
          <div className="v10-chart-controls">
            <div
              className="v10-modes"
              role="group"
              aria-label={ru ? "Режим отображения" : "Display mode"}
            >
              {(["clean", "intelligence", "forensic"] as ChartMode[]).map((m) => (
                <button key={m} type="button" aria-pressed={m === mode} onClick={() => setMode(m)}>
                  {m === "clean" ? "Clean" : m === "intelligence" ? "Intelligence" : "Forensic"}
                </button>
              ))}
            </div>
            <div className="v10-zoom">
              <button
                type="button"
                aria-label={ru ? "Уменьшить масштаб" : "Zoom out"}
                onClick={() =>
                  setViewport((v) => ({ ...v, bars: Math.min(240, Math.round(v.bars * 1.3)) }))
                }
              >
                <Minus size={14} />
              </button>
              <span>{viewport.bars}</span>
              <button
                type="button"
                aria-label={ru ? "Увеличить масштаб" : "Zoom in"}
                onClick={() =>
                  setViewport((v) => ({ ...v, bars: Math.max(12, Math.round(v.bars / 1.3)) }))
                }
              >
                <Plus size={14} />
              </button>
              <button
                type="button"
                aria-label={ru ? "К последней свече" : "Latest candle"}
                onClick={() => setViewport((v) => ({ ...v, endTime: null }))}
              >
                <Crosshair size={14} />
              </button>
            </div>
          </div>
          <div className="v10-canvas-row">
            <div
              className="v10-drawing-tools"
              role="toolbar"
              aria-label={ru ? "Мои инструменты" : "Drawing tools"}
            >
              {(["cursor", "horizontal", "line"] as ChartDrawingTool[]).map((t) => (
                <button
                  type="button"
                  key={t}
                  aria-pressed={tool === t}
                  aria-label={
                    t === "cursor"
                      ? ru
                        ? "Курсор"
                        : "Cursor"
                      : t === "horizontal"
                        ? ru
                          ? "Мой горизонтальный уровень"
                          : "My horizontal line"
                        : ru
                          ? "Моя трендовая линия"
                          : "My trendline"
                  }
                  onClick={() => setTool(t)}
                >
                  {t === "cursor" ? (
                    <MousePointer2 size={17} />
                  ) : t === "horizontal" ? (
                    <Minus size={18} />
                  ) : (
                    <TrendingUp size={18} />
                  )}
                </button>
              ))}
              <span />
              <button
                type="button"
                disabled={!history.past.length}
                onClick={() => changeHistory({ type: "UNDO" })}
                aria-label="Undo"
              >
                <RotateCcw size={16} />
              </button>
              <button
                type="button"
                disabled={!history.future.length}
                onClick={() => changeHistory({ type: "REDO" })}
                aria-label="Redo"
              >
                <RotateCw size={16} />
              </button>
              <details className="v10-layer-menu">
                <summary aria-label={ru ? "Слои графика" : "Chart layers"}>
                  <Layers3 size={16} />
                </summary>
                <div>
                  {(
                    [
                      "levels",
                      "trendlines",
                      "structure",
                      "pivots",
                      "fibonacci",
                      "ema",
                    ] as ChartLayer[]
                  ).map((l) => (
                    <label key={l}>
                      <input
                        type="checkbox"
                        checked={layers.includes(l)}
                        onChange={() => {
                          const enabled = !layers.includes(l);
                          setLayers((currentLayers) =>
                            currentLayers.includes(l)
                              ? currentLayers.filter((i) => i !== l)
                              : [...currentLayers, l],
                          );
                          if (!enabled && selected?.layer === l) setSelection(null);
                          if (enabled && l === "fibonacci") {
                            const fib = objects.find((o) => o.type === "FIBONACCI");
                            if (fib) setSelection(fib.id);
                          }
                        }}
                      />
                      {label(l)}
                    </label>
                  ))}
                </div>
              </details>
            </div>
            <VetoChartsCanvas
              scenario={mode === "clean" ? null : activeScenario}
              result={result}
              objects={visible}
              selectedId={selected?.id ?? null}
              onSelect={inspect}
              viewport={viewport}
              onViewport={setViewport}
              ema={mode !== "clean" && layers.includes("ema")}
              drawings={hydratedKey === drawingKey ? history.present : []}
              tool={tool}
              selectedDrawingId={manualId}
              onSelectDrawing={(id) => {
                setManualId(id);
                setSelection(null);
              }}
              ru={ru}
              status={sourceText}
              onDraw={(anchors) => {
                if (history.present.length >= 100) return;
                changeHistory({
                  type: "SET",
                  objects: [
                    ...history.present,
                    {
                      id: crypto.randomUUID(),
                      asset: symbol,
                      interval,
                      type: tool === "horizontal" ? "horizontal" : "line",
                      anchors,
                      origin: "USER",
                    },
                  ],
                });
                setTool("cursor");
              }}
            />
          </div>
          {storageError && (
            <p className="v10-notice" role="status">
              {ru
                ? "Хранилище недоступно: рисунки сохраняются только до закрытия страницы."
                : "Storage unavailable: drawings last for this session only."}
            </p>
          )}
          {selectedManual && (
            <div className="v10-manual-editor">
              <strong>{ru ? "Мой рисунок" : "My drawing"}</strong>
              {selectedManual.anchors.map((a, i) => (
                <label key={i}>
                  {ru ? "Цена" : "Price"} {i + 1}
                  <input
                    type="number"
                    step="any"
                    min="0.000001"
                    value={a.price}
                    onChange={(e) => {
                      const price = Number(e.target.value);
                      if (price <= 0 || !Number.isFinite(price)) return;
                      changeHistory({
                        type: "SET",
                        objects: history.present.map((d) =>
                          d.id === selectedManual.id
                            ? {
                                ...d,
                                anchors: d.anchors.map((p, j) => (j === i ? { ...p, price } : p)),
                              }
                            : d,
                        ),
                      });
                    }}
                  />
                </label>
              ))}
              <button
                type="button"
                onClick={() => {
                  changeHistory({
                    type: "SET",
                    objects: history.present.filter((d) => d.id !== manualId),
                  });
                  setManualId(null);
                }}
              >
                {ru ? "Удалить" : "Delete"}
              </button>
              <button
                type="button"
                onClick={() => setManualId(null)}
                aria-label={ru ? "Закрыть редактор" : "Close editor"}
              >
                <X size={14} />
              </button>
            </div>
          )}
          {activeScenario && mode !== "clean" && (
            <div className="v10-conditional-strip">
              <span>
                {ru ? "УСЛОВНАЯ ГИПОТЕЗА" : "CONDITIONAL HYPOTHESIS"} ·{" "}
                {activeScenario.direction === "UP" ? ">" : "<"} {fmt(activeScenario.threshold)} · 2{" "}
                {ru ? "закрытия" : "closes"}
              </span>
              <button
                type="button"
                onClick={() => setScenarioId(null)}
                aria-label={ru ? "Скрыть сценарий" : "Hide scenario"}
              >
                <X size={14} />
              </button>
            </div>
          )}
          {selected && (
            <div className="v10-selected-strip">
              <span>
                {selected.type} · {selected.state}
              </span>
              <button type="button" onClick={() => requestPanel("evidence")}>
                {ru ? "Опоры и доказательства" : "Anchors & evidence"} ↗
              </button>
              <button
                type="button"
                onClick={() => setSelection(null)}
                aria-label={ru ? "Снять выделение" : "Clear selection"}
              >
                <X size={14} />
              </button>
            </div>
          )}
          <div className="v10-chart-metrics">
            <span>
              RSI 14 <b>{ready ? fmt(result.rsi14) : "—"}</b>
            </span>
            <span>
              ATR 14 <b>{ready ? fmt(result.atr14) : "—"}</b>
            </span>
            <span>
              RVOL 20 <b>{ready ? fmt(relativeVolume) + "×" : "—"}</b>
            </span>
            <button type="button" onClick={() => setTimeline((v) => !v)} aria-expanded={timeline}>
              <Clock3 size={14} />
              {ru ? "Время и события" : "Timeline & events"}
            </button>
          </div>
          {timeline && (
            <div className="v10-timeline">
              <div>
                <span>
                  {replay == null
                    ? ru
                      ? "Последний срез"
                      : "Recent snapshot"
                    : ru
                      ? "Историческая реконструкция"
                      : "Historical reconstruction"}
                </span>
                <button
                  type="button"
                  disabled={closed.length < 2}
                  onClick={() => {
                    setReplay(replay == null ? Math.max(0, closed.length - 30) : null);
                    setViewport((v) => ({ ...v, endTime: null }));
                  }}
                >
                  {replay == null
                    ? ru
                      ? "Открыть Replay"
                      : "Open Replay"
                    : ru
                      ? "К последним данным"
                      : "Return to recent"}
                </button>
              </div>
              {replay != null && (
                <div className="v10-replay-controls">
                  <button
                    type="button"
                    aria-label={ru ? "Предыдущая свеча" : "Previous candle"}
                    disabled={replay <= 0}
                    onClick={() => setReplay((i) => Math.max(0, (i ?? 0) - 1))}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <input
                    aria-label="Replay"
                    type="range"
                    min="0"
                    max={Math.max(0, closed.length - 1)}
                    value={Math.min(replay, Math.max(0, closed.length - 1))}
                    onChange={(e) => {
                      setReplay(Number(e.target.value));
                      setViewport((v) => ({ ...v, endTime: null }));
                    }}
                  />
                  <button
                    type="button"
                    aria-label={ru ? "Следующая свеча" : "Next candle"}
                    disabled={replay >= closed.length - 1}
                    onClick={() => setReplay((i) => Math.min(closed.length - 1, (i ?? 59) + 1))}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              )}
              <small>
                {ru
                  ? "Анализ пересчитан только по доступным на выбранный момент свечам. Это не сохранённый ранее прогноз."
                  : "Analysis recalculated from the selected historical prefix. Not a previously saved forecast."}
              </small>
              <div className="v10-event-timeline">
                {objects
                  .filter((o) => o.type === "BOS" || o.type === "SHIFT_CANDIDATE")
                  .slice(0, 5)
                  .map((o) => (
                    <button key={o.id} type="button" onClick={() => inspect(o)}>
                      {o.type} · {date(o.confirmedAt, ru)}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </section>
        <section
          className="v10-panel-host"
          hidden={focus}
          ref={panelRef}
          aria-label="Contextual Intelligence"
        >
          <div className="v10-panel-top">
            <span>CONTEXTUAL INTELLIGENCE</span>
            <button
              type="button"
              onClick={() => {
                setMobilePanel(false);
                if (space !== "charts") setSpace("charts");
              }}
              aria-label={ru ? "Вернуться к графику" : "Return to chart"}
            >
              <X size={18} />
            </button>
          </div>
          <VetoChartsIntelligencePanel
            ru={ru}
            result={result}
            symbol={symbol}
            interval={interval}
            ready={ready}
            selectedId={null}
            stories={[]}
            structure={structure}
            selectedLineId={
              selected?.type === "TRENDLINE" ? (selected.id.split(":trend:")[1] ?? null) : null
            }
            onSelectTrendline={selectLine}
            onShowStructure={() => {
              setMode("forensic");
              setLayers((ls) => (ls.includes("structure") ? ls : [...ls, "structure"]));
              setMobilePanel(false);
            }}
            navigationRequest={panel}
            onTabChange={(tab) => setPanel((p) => ({ ...p, tab }))}
            replaying={replay != null}
            drawerOpen={false}
            onClose={() => setMobilePanel(false)}
            onNavigateSymbol={(s) => {
              chooseMarket(s, interval);
              navigate("charts");
            }}
            onSelectLevel={selectLevel}
            onAction={(action) => {
              if (!ready) return;
              if (action === "highlight_support") selectLevel(result.supports[0] ?? null);
              else if (action === "highlight_resistance")
                selectLevel(result.resistances[0] ?? null);
              else if (action === "show_fibonacci") {
                const object = objects.find((o) => o.type === "FIBONACCI");
                if (object) inspect(object);
              } else if (action === "start_replay") {
                setTimeline(true);
                setReplay(Math.max(0, closed.length - 30));
              }
            }}
            context={context}
            selectedObject={selected}
            onSelectObject={inspect}
            onReplayAt={replayAt}
            onUIAction={applyAction}
            onShowScenario={showScenario}
          />
        </section>
      </div>
      <footer className="v10-footer">
        <span>VETO CHARTS / HYBRID INTELLIGENCE</span>
        <span>
          {ru
            ? "Закрытые свечи · объяснимые расчёты · условные гипотезы"
            : "Closed candles · explainable computations · conditional hypotheses"}
        </span>
      </footer>
      {more && (
        <div className="v10-more-menu">
          {(["radar", "memory", "research"] as Space[]).map((s) => (
            <button type="button" key={s} onClick={() => navigate(s)}>
              {s === "radar"
                ? "Market Radar"
                : s === "memory"
                  ? "Market Memory"
                  : "Research Lab / Decision Delta"}{" "}
              ↗
            </button>
          ))}
        </div>
      )}
      <nav
        className="v10-mobile-dock"
        aria-label={ru ? "Мобильная навигация" : "Mobile navigation"}
      >
        {[
          { id: "chart", text: ru ? "График" : "Chart", icon: "⌗" },
          { id: "observations", text: ru ? "Анализ" : "Analysis", icon: "≋" },
          { id: "scenarios", text: ru ? "Сценарии" : "Scenarios", icon: "◇" },
          { id: "ask", text: "VETO AI", icon: "✦" },
          { id: "more", text: ru ? "Ещё" : "More", icon: "···" },
        ].map((d) => (
          <button
            key={d.id}
            type="button"
            aria-pressed={
              d.id === "chart"
                ? !mobilePanel && !more
                : d.id === "more"
                  ? more
                  : mobilePanel && panel.tab === d.id
            }
            onClick={() => {
              if (d.id === "chart") {
                setMobilePanel(false);
                setSpace("charts");
                setMore(false);
              } else if (d.id === "more") setMore((v) => !v);
              else {
                setSpace("charts");
                requestPanel(d.id as ChartPanelTab);
              }
            }}
          >
            <span>
              {d.id === "chart" ? (
                <BarChart3 size={20} />
              ) : d.id === "observations" ? (
                <ListFilter size={20} />
              ) : d.id === "scenarios" ? (
                <GitBranch size={20} />
              ) : d.id === "ask" ? (
                <Sparkles size={20} />
              ) : (
                <MoreHorizontal size={20} />
              )}
            </span>
            {d.text}
          </button>
        ))}
      </nav>
    </div>
  );
}
