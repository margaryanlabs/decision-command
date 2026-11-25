import { useEffect, useRef, useState } from "react";
import { VetoChartsCanvas } from "@/components/charts/veto-charts-canvas";
import { fetchCandles } from "@/data/market/market-intelligence";
import { chartObjectLabel } from "@/domain/chart-intelligence";
import type { ChartViewport } from "@/domain/chart-viewport";
import {
  buildEngineComparison,
  comparisonBarCount,
  comparisonHistoryLimit,
  comparisonInterval,
  comparisonSymbol,
  type EngineComparison,
} from "./engine-comparison-model";
import "@/components/charts/veto-charts-v10.css";
import "@/components/charts/veto-charts-v11.css";
import "@/components/charts/veto-terminal-v19.css";
import "./engine-comparison.css";

type Engine = "svg" | "lightweight" | "kline";
const initialViewport = { count: comparisonBarCount, endTime: null };
const noop = () => {};
const engines: [Engine, string][] = [
  ["svg", "VETO SVG"],
  ["lightweight", "Lightweight Charts"],
  ["kline", "KLineChart"],
];

function ExistingChart({ model, selectedId, onSelect, ru }: ChartProps) {
  const [viewport, setViewport] = useState<ChartViewport>(initialViewport);
  return (
    <div className="vc13-shell" data-veto-charts-terminal="true">
      <VetoChartsCanvas
        result={model.result} openCandle={null} liveMidPrice={null} interval={comparisonInterval}
        objects={model.objects} selectedId={selectedId} onSelect={onSelect} viewport={viewport}
        onViewport={setViewport} ema={false} drawings={[]} drawingTool="cursor"
        canAddDrawing={false} canEditDrawings={false} selectedDrawingId={null}
        onDrawingTool={noop} onUndoDrawing={noop} canUndoDrawing={false} onShowDrawings={noop}
        onCreateDrawing={noop} onMoveDrawingAnchor={noop} onSelectDrawing={noop}
        ru={ru} waiting={false} sourceFailed={false} replaying={false} scenario={null}
        scenarios={[]} scenarioEvidenceObject={null} onScenarioSelect={noop} onScenarioEvidence={noop}
        onScenarioDismiss={noop} onCandleReplay={noop} replayAvailable={false}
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
};
type MountedEngine = { select: (id: string | null) => void; dispose: () => void };

function CanvasEngine({ engine, model, selectedId, ru }: Omit<ChartProps, "onSelect"> & { engine: Exclude<Engine, "svg"> }) {
  const host = useRef<HTMLDivElement>(null);
  const mounted = useRef<MountedEngine | null>(null);
  const selection = useRef(selectedId);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    selection.current = selectedId;
    mounted.current?.select(selectedId);
  }, [selectedId]);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let disposed = false;
    const start = async () => {
      if (engine === "lightweight") {
        const { mountLightweight } = await import("./engine-comparison-lightweight");
        if (!disposed) mounted.current = mountLightweight(element, model);
      } else {
        const { mountKLine } = await import("./engine-comparison-kline");
        if (!disposed) mounted.current = mountKLine(element, model);
      }
      if (!disposed) {
        mounted.current?.select(selection.current);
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
  const [model, setModel] = useState<EngineComparison | null>(null);
  const [sourceError, setSourceError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void fetchCandles(comparisonSymbol, comparisonInterval, comparisonHistoryLimit, controller.signal).then((rows) => {
      if (controller.signal.aborted) return;
      const snapshot = buildEngineComparison(rows, Date.now());
      if (snapshot.result.status !== "READY") throw new Error("Unverified comparison snapshot");
      setModel(snapshot);
    }).catch(() => {
      if (!controller.signal.aborted) setSourceError(true);
    });
    return () => controller.abort();
  }, [attempt]);

  const selected = model?.objects.find((object) => object.id === selectedId);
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
            {model.result.rows.length} {ru ? "свечей" : "candles"} · {model.objects.length} {ru ? "объектов" : "objects"}
            {" · "}{new Date(model.result.lastCloseTime!).toISOString().replace("T", " ").slice(0, 16)} UTC
          </p>
          <section className="veto-engine-plot" data-engine={engine}>
            {engine === "svg"
              ? <ExistingChart model={model} selectedId={selectedId} onSelect={setSelectedId} ru={ru} />
              : <CanvasEngine key={engine} engine={engine} model={model} selectedId={selectedId} ru={ru} />}
          </section>
          <section className="veto-engine-evidence" aria-label={ru ? "Доказательства" : "Evidence"}>
            <h2>{ru ? "Объекты VETO" : "VETO objects"}</h2>
            <div>
              {model.objects.map((object) => (
                <button key={object.id} type="button" aria-pressed={selectedId === object.id}
                  onClick={() => setSelectedId(object.id)}>
                  {chartObjectLabel(object, ru)} · {object.price.toLocaleString(ru ? "ru-RU" : "en-US")}
                </button>
              ))}
            </div>
            {selected && (
              <p data-testid="engine-evidence" role="status">
                {chartObjectLabel(selected, ru)} · {selected.source} · {selected.algorithm}
                {" · "}{selected.candleRefs.length} {ru ? "свечей в доказательствах" : "evidence candles"}
              </p>
            )}
          </section>
        </>
      )}
    </main>
  );
}
