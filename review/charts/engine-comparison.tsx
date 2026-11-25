import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { VetoChartsCanvas } from "@/components/charts/veto-charts-canvas";
import { fetchHyperliquidCandleHistory, type Candle } from "@/data/market/market-intelligence";
import { chartObjectLabel } from "@/domain/chart-intelligence";
import type { ChartViewport } from "@/domain/chart-viewport";
import type { ChartScenario } from "@/domain/chart-scenarios";
import {
  buildEngineComparison,
  comparisonBarCount,
  comparisonDeepHistoryLimit,
  comparisonHistoryLimit,
  comparisonInterval,
  comparisonSymbol,
  type EngineComparison,
} from "./engine-comparison-model";
import type { ComparisonView } from "./engine-comparison-interaction";
import "@/components/charts/veto-charts-v10.css";
import "@/components/charts/veto-charts-v11.css";
import "@/components/charts/veto-terminal-v19.css";
import "./engine-comparison.css";

type Engine = "svg" | "lightweight" | "kline";
const initialViewport: ChartViewport = { count: comparisonBarCount, endTime: null };
const noop = () => {};
const engines: [Engine, string][] = [
  ["svg", "VETO SVG"],
  ["lightweight", "Lightweight Charts"],
  ["kline", "KLineChart"],
];

function ExistingChart({ model, selectedId, onSelect, ru, view, replaying, scenario, onScenarioDismiss }: ChartProps & { replaying: boolean; scenario: ChartScenario | null; onScenarioDismiss: () => void }) {
  const [viewport, setViewport] = useState<ChartViewport>(view.viewport);
  const updateViewport = useCallback((next: ChartViewport) => {
    view.onViewport(next);
    setViewport(next);
  }, [view.onViewport]);
  return (
    <div className="vc13-shell v10-workspace veto-engine-svg-shell" data-theme="dark" data-veto-charts-terminal="true">
      <VetoChartsCanvas
        result={model.plot} openCandle={null} liveMidPrice={null} interval={comparisonInterval}
        objects={model.objects} selectedId={selectedId} onSelect={onSelect} viewport={viewport}
        onViewport={updateViewport} ema={false} drawings={[]} drawingTool="cursor"
        canAddDrawing={false} canEditDrawings={false} selectedDrawingId={null}
        onDrawingTool={noop} onUndoDrawing={noop} canUndoDrawing={false} onShowDrawings={noop}
        onCreateDrawing={noop} onMoveDrawingAnchor={noop} onSelectDrawing={noop}
        ru={ru} waiting={false} sourceFailed={false} replaying={replaying} scenario={scenario}
        scenarios={[]} scenarioEvidenceObject={model.objects.find(o => o.id === scenario?.evidenceObjectId) ?? null}
        onScenarioSelect={noop} onScenarioEvidence={onSelect}
        onScenarioDismiss={onScenarioDismiss} onCandleReplay={noop} replayAvailable={false}
        focused={false} theme="dark"
      />
    </div>
  );
}

type ChartProps = {
  model: EngineComparison;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  ru: boolean;
  view: ComparisonView;
};
type MountedEngine = { select: (id: string | null, opposingId?: string | null) => void; dispose: () => void };

function CanvasEngine({ engine, model, selectedId, ru, view, opposingId }: Omit<ChartProps, "onSelect"> & { engine: Exclude<Engine, "svg">; opposingId: string | null }) {
  const host = useRef<HTMLDivElement>(null);
  const mounted = useRef<MountedEngine | null>(null);
  const initialView = useRef(view);
  const selection = useRef({ selectedId, opposingId });
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    selection.current = { selectedId, opposingId };
    mounted.current?.select(selectedId, opposingId);
  }, [selectedId, opposingId]);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let disposed = false;
    const start = async () => {
      if (engine === "lightweight") {
        const { mountLightweight } = await import("./engine-comparison-lightweight");
        if (!disposed) mounted.current = mountLightweight(element, model, initialView.current);
      } else {
        const { mountKLine } = await import("./engine-comparison-kline");
        if (!disposed) mounted.current = mountKLine(element, model, initialView.current);
      }
      if (!disposed) {
        mounted.current?.select(selection.current.selectedId, selection.current.opposingId);
        setStatus("ready");
      }
    };
    void start().catch(() => {
      if (!disposed) setStatus("error");
    });
    return () => {
      disposed = true;
      mounted.current?.dispose();
      mounted.current = null;
    };
  }, [engine, model]);
  return (
    <>
      <div ref={host} className="veto-engine-canvas" data-engine-status={status} />
      {status === "error" && <p role="alert">{ru ? "Движок не загрузился." : "Chart engine failed to load."}</p>}
    </>
  );
}

function initialEngine(): Engine {
  const requested = new URLSearchParams(window.location.search).get("engine");
  return requested === "lightweight" || requested === "kline" ? requested : "svg";
}

export function EngineComparisonPage() {
  const ru = new URLSearchParams(window.location.search).get("lang") === "ru";
  const [engine, setEngine] = useState<Engine>(initialEngine);
  const [limit, setLimit] = useState<number>(() =>
    new URLSearchParams(window.location.search).get("history") === "deep"
      ? comparisonDeepHistoryLimit : comparisonHistoryLimit);
  const [snapshot, setSnapshot] = useState<{ rows: Candle[]; capturedAt: number } | null>(null);
  const [sourceError, setSourceError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [replayOffset, setReplayOffset] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scenarioId, setScenarioId] = useState<string | null>(null);
  const [atLatest, setAtLatest] = useState(true);
  const viewport = useRef(initialViewport);

  useEffect(() => {
    const controller = new AbortController();
    const capturedAt = Date.now();
    void fetchHyperliquidCandleHistory(comparisonSymbol, comparisonInterval, limit, controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) return;
        const settled = rows.filter((row) => row.closeTime < capturedAt);
        if (buildEngineComparison(settled, capturedAt).result.status !== "READY") {
          throw new Error("Unverified comparison snapshot");
        }
        setSnapshot({ rows: settled, capturedAt });
      }).catch(() => {
        if (!controller.signal.aborted) setSourceError(true);
      });
    return () => controller.abort();
  }, [attempt, limit]);

  const model = useMemo(() => {
    if (!snapshot) return null;
    const replayClose = replayOffset == null ? undefined : snapshot.rows.at(-1 - replayOffset);
    return buildEngineComparison(snapshot.rows, replayClose ? replayClose.closeTime + 1 : snapshot.capturedAt, limit);
  }, [snapshot, replayOffset, limit]);
  const syncViewport = useCallback((next: ChartViewport) => {
    viewport.current = next;
    setAtLatest(next.endTime == null);
    if (next.endTime != null) setScenarioId(null);
  }, []);
  const pickEvidence = useCallback((id: string) => {
    setScenarioId(null);
    setSelectedId(previous => previous === id ? null : id);
  }, []);
  const selectObject = useCallback((id: string | null) => {
    setScenarioId(null);
    setSelectedId(id);
  }, []);
  const dismissScenario = useCallback(() => {
    setScenarioId(null);
    setSelectedId(null);
  }, []);
  const setHistory = (next: number) => {
    if (next === limit) return;
    viewport.current = initialViewport;
    setSelectedId(null);
    setReplayOffset(null);
    setScenarioId(null);
    setAtLatest(true);
    setSourceError(false);
    setSnapshot(null);
    setLimit(next);
  };
  const seek = (offset: number | null) => {
    viewport.current = initialViewport;
    setSelectedId(null);
    setReplayOffset(offset);
    setScenarioId(null);
    setAtLatest(true);
  };
  const view = { viewport: viewport.current, onViewport: syncViewport, onEvidence: pickEvidence };
  const selected = model?.objects.find((object) => object.id === selectedId);
  const scenario = atLatest && replayOffset == null ? model?.scenarios.find(item => item.id === scenarioId) ?? null : null;
  return (
    <main className="veto-engine-review" data-testid="veto-engine-comparison">
      <header>
        <a href={ru ? "/veto-charts?lang=ru" : "/veto-charts"}>{ru ? "Терминал" : "Back to Chart"}</a>
        <h1>{ru ? "Сравнение движков графика" : "Chart engine comparison"}</h1>
        <p>BTC / USD · Hyperliquid Perpetual · 1h · {ru ? "Закрытые свечи" : "Closed candles"}</p>
      </header>
      <nav aria-label={ru ? "Движок графика" : "Chart engine"}>
        {engines.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={id === engine} onClick={() => setEngine(id)}>
            {label}
          </button>
        ))}
      </nav>
      <nav className="veto-engine-controls" aria-label={ru ? "История и воспроизведение" : "History and replay"}>
        <button type="button" aria-pressed={limit === comparisonHistoryLimit} onClick={() => setHistory(comparisonHistoryLimit)}>
          240 {ru ? "свечей" : "candles"}
        </button>
        <button type="button" aria-pressed={limit === comparisonDeepHistoryLimit} onClick={() => setHistory(comparisonDeepHistoryLimit)}>
          {ru ? "До 3 000 свечей" : "Up to 3,000 candles"}
        </button>
        {model && replayOffset == null && (
          <button type="button" disabled={model.result.rows.length < 72} onClick={() => seek(12)}>Replay</button>
        )}
        {model && replayOffset != null && (
          <>
            <button type="button" disabled={replayOffset === 0} onClick={() => seek(replayOffset - 1)}>
              {ru ? "Следующая свеча" : "Next candle"}
            </button>
            <button type="button" onClick={() => seek(null)}>{ru ? "К последней" : "Back to latest"}</button>
          </>
        )}
      </nav>
      {sourceError && (
        <div role="alert">
          <p>{ru ? "Проверенные свечи недоступны." : "Verified candles are unavailable."}</p>
          <button type="button" onClick={() => { setSourceError(false); setAttempt((value) => value + 1); }}>
            {ru ? "Повторить" : "Retry"}
          </button>
        </div>
      )}
      {!model && !sourceError && <p role="status">{ru ? "Загрузка свечей…" : "Loading candles…"}</p>}
      {model && (
        <>
          <p className="veto-engine-receipt" data-testid="engine-receipt">
            {replayOffset == null ? "" : "Replay · "}{model.plot.rows.length} {ru ? "свечей" : "candles"} · {model.objects.length} {ru ? "объектов" : "objects"}
            {" · "}{new Date(model.result.lastCloseTime!).toISOString().replace("T", " ").slice(0, 16)} UTC
          </p>
          <section className="veto-engine-plot" data-engine={engine}>
            {engine === "svg"
              ? <ExistingChart key={model.result.lastCloseTime} model={model} selectedId={selectedId}
                  onSelect={selectObject} ru={ru} view={view} replaying={replayOffset != null} scenario={scenario} onScenarioDismiss={dismissScenario} />
              : <CanvasEngine key={engine + ":" + String(model.result.lastCloseTime) + ":" + String(replayOffset == null)}
                  engine={engine} model={model} selectedId={selectedId} ru={ru} view={view} opposingId={scenario?.opposingEvidenceObjectId ?? null} />}
          </section>
          <section className="veto-engine-scenarios" aria-label={ru ? "Сценарии" : "Scenarios"}>
            <div className="veto-engine-section-heading">
              <h2>{ru ? "Условные сценарии" : "Conditional scenarios"}</h2>
              <small>{ru ? "Не прогноз" : "Not a forecast"}</small>
            </div>
            {atLatest && replayOffset == null && model.scenarios.length > 0 ? (
              <>
                <div className="veto-engine-scenario-list">
                  {model.scenarios.map(item => (
                    <button key={item.id} type="button" data-testid="engine-scenario"
                      aria-pressed={scenario?.id === item.id}
                      onClick={() => {
                        if (scenario?.id === item.id) { dismissScenario(); return; }
                        setScenarioId(item.id);
                        setSelectedId(item.evidenceObjectId);
                      }}>
                      <span>{item.category === "PRIMARY" ? (ru ? "Основной" : "Primary") : (ru ? "Альтернативный" : "Alternative")}</span>
                      <strong>{item.direction === "ABOVE" ? "↑" : "↓"} {item.trigger?.toLocaleString(ru ? "ru-RU" : "en-US", { maximumFractionDigits: 4 })}</strong>
                    </button>
                  ))}
                </div>
                {scenario && <div className="veto-engine-scenario-detail" data-testid="engine-scenario-detail" role="status">
                  <strong>{ru ? "Ожидание подтверждения" : "Awaiting confirmation"}</strong>
                  <span>{ru ? "Два будущих последовательных закрытия за границей." : "Two future consecutive closes beyond the boundary."}</span>
                  <span>{ru ? "Противоположная граница" : "Opposing boundary"} · {scenario.invalidation?.toLocaleString(ru ? "ru-RU" : "en-US", { maximumFractionDigits: 4 }) ?? "—"}</span>
                  <span>{ru ? "Горизонт наблюдения" : "Observation horizon"} · {scenario.horizonBars} {ru ? "свечей" : "bars"}</span>
                </div>}
              </>
            ) : <p role="status">{ru ? "Нет доступного сценария для текущего окна. Историческое окно и Replay не активируют условия." : "No eligible scenario for this window. Historical windows and Replay do not activate conditions."}</p>}
          </section>
          <section className="veto-engine-evidence" aria-label={ru ? "Доказательства" : "Evidence"}>
            <h2>{ru ? "Объекты VETO" : "VETO objects"} <small>{model.objects.length}</small></h2>
            <div className="veto-engine-object-list">
              {model.objects.map((object) => (
                <button key={object.id} type="button" aria-pressed={selectedId === object.id}
                  onClick={() => selectObject(object.id)}>
                  <span>{chartObjectLabel(object, ru)}</span><strong>{object.price.toLocaleString(ru ? "ru-RU" : "en-US", { maximumFractionDigits: 4 })}</strong>
                </button>
              ))}
            </div>
            {selected && (
              <p data-testid="engine-evidence" role="status">
                <strong>{chartObjectLabel(selected, ru)}</strong>
                <span>{selected.source} · {selected.candleRefs.length} {ru ? "свечей в доказательствах" : "evidence candles"}</span>
                <code>{selected.algorithm}</code>
              </p>
            )}
          </section>
        </>
      )}
    </main>
  );
}
