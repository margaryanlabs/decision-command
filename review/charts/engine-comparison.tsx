import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { VetoChartsCanvas } from "@/components/charts/veto-charts-canvas";
import { fetchHyperliquidCandleHistory, type Candle } from "@/data/market/market-intelligence";
import { chartObjectLabel } from "@/domain/chart-intelligence";
import { chartWindow, sameChartViewport, type ChartViewport } from "@/domain/chart-viewport";
import { DRAWING_TOOLS, type DrawingKind, commitDrawingHistory, emptyDrawingHistory, moveManualDrawingAnchor, redoDrawingHistory, undoDrawingHistory, type ManualChartDrawing, type DrawingPoint } from "@/domain/chart-drawings";
import { comparisonDrawingPoint, comparisonDrawingProjection, type ComparisonDrawing } from "./engine-comparison-drawings";
import type { ChartStudy } from "@/domain/chart-studies";
import { comparisonStudies } from "./engine-comparison-studies";
import type { ChartScenario } from "@/domain/chart-scenarios";
import {
  buildEngineComparison,
  comparisonBarCount,
  comparisonDeepHistoryLimit,
  comparisonHistoryLimit,
  comparisonMediumHistoryLimit,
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

function ExistingChart({ model, selectedId, onSelect, ru, view, replaying, scenario, onScenarioDismiss, drawings, drawingId, onDrawingSelect, onDrawingMove }: ChartProps & { replaying: boolean; scenario: ChartScenario | null; onScenarioDismiss: () => void; drawings: ManualChartDrawing[]; drawingId: string | null; onDrawingSelect: (id: string) => void; onDrawingMove: (id: string, index: number, point: DrawingPoint) => void }) {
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
        onViewport={updateViewport} ema={false} drawings={drawings} drawingTool="cursor"
        canAddDrawing={false} canEditDrawings={!replaying} selectedDrawingId={drawingId}
        onDrawingTool={noop} onUndoDrawing={noop} canUndoDrawing={false} onShowDrawings={noop}
        onCreateDrawing={noop} onMoveDrawingAnchor={onDrawingMove} onSelectDrawing={onDrawingSelect}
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
type MountedEngine = { setStudies?: (studies:readonly ChartStudy[])=>void; select: (id: string | null, opposingId?: string | null) => void; setDrawings: (drawings: readonly ComparisonDrawing[], selectedDrawingId?: string | null) => void; setViewport?: (viewport: ChartViewport) => void; navigate?: (action: "in" | "out" | "latest" | "reset") => void; dispose: () => void };

const noStudies: readonly ChartStudy[] = [];
function CanvasEngine({ engine, model, selectedId, ru, view, opposingId, drawings, followViewport, selectedDrawingId = null, studies = noStudies }: Omit<ChartProps, "onSelect"> & { engine: Exclude<Engine, "svg">; opposingId: string | null; drawings: readonly ComparisonDrawing[]; followViewport?: ChartViewport; selectedDrawingId?: string | null; studies?: readonly ChartStudy[] }) {
  const host = useRef<HTMLDivElement>(null);
  const mounted = useRef<MountedEngine | null>(null);
  const initialView = useRef(view);
  const selection = useRef({ selectedId, opposingId });
  const currentDrawings = useRef({drawings,selectedDrawingId});
  const currentStudies = useRef(studies);
  useEffect(()=>{currentStudies.current=studies;mounted.current?.setStudies?.(studies);},[studies]);
  const followerRange = useRef(followViewport);
  useEffect(() => {
    followerRange.current = followViewport;
    if (followViewport) mounted.current?.setViewport?.(followViewport);
  }, [followViewport]);
  useEffect(() => { currentDrawings.current = {drawings,selectedDrawingId}; mounted.current?.setDrawings(drawings,selectedDrawingId); }, [drawings,selectedDrawingId]);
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
        mounted.current?.setDrawings(currentDrawings.current.drawings,currentDrawings.current.selectedDrawingId);
        mounted.current?.setStudies?.(currentStudies.current);
        if (followerRange.current) mounted.current?.setViewport?.(followerRange.current);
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
      {engine === "lightweight" && !view.readOnly && <div className="veto-engine-native-toolbar" aria-label={ru ? "Управление графиком" : "Chart navigation"}>
        {([["in", "+", ru ? "Увеличить масштаб" : "Zoom in"],
          ["out", "−", ru ? "Уменьшить масштаб" : "Zoom out"],
          ["latest", "→", ru ? "К последней свече" : "Latest candle"],
          ["reset", "↺", ru ? "Сбросить положение" : "Reset viewport"]] as const).map(([action,label,title]) =>
          <button key={action} type="button" aria-label={title} title={title} disabled={status !== "ready"}
            onClick={() => mounted.current?.navigate?.(action)}>{label}</button>)}
      </div>}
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
  const [studyIds,setStudyIds]=useState<string[]>([]);
  const studies=useMemo(()=>comparisonStudies.filter(s=>studyIds.includes(s.id)),[studyIds]);
  const [limit, setLimit] = useState<number>(() => {
    const history=new URLSearchParams(window.location.search).get("history");
    return history==="deep"?comparisonDeepHistoryLimit:history==="medium"?comparisonMediumHistoryLimit:comparisonHistoryLimit;
  });
  const [snapshot, setSnapshot] = useState<{ rows: Candle[]; capturedAt: number } | null>(null);
  const [sourceError, setSourceError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [replayOffset, setReplayOffset] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scenarioId, setScenarioId] = useState<string | null>(null);
  const [atLatest, setAtLatest] = useState(true);
  const [visibleEnd, setVisibleEnd] = useState<number | null>(null);
  const viewport = useRef(initialViewport);
  const [linked, setLinked] = useState(false);
  const linkedEnabled = useRef(false);
  const [linkedViewport, setLinkedViewport] = useState(initialViewport);
  const linkedFrame = useRef<number | null>(null);
  useEffect(() => () => { if (linkedFrame.current != null) cancelAnimationFrame(linkedFrame.current); }, []);
  const [drawingHistory, setDrawingHistory] = useState(emptyDrawingHistory);
  const [drawingId, setDrawingId] = useState<string | null>(null);
  const [anchorEdit, setAnchorEdit] = useState<{id:string; index:number} | null>(null);
  const anchorEditRef = useRef<{id:string; index:number} | null>(null);
  const [anchorMessage, setAnchorMessage] = useState<"invalid" | "applied" | null>(null);
  const armAnchor = (target: {id:string; index:number} | null) => {
    anchorEditRef.current = target;
    setAnchorEdit(target);
    setAnchorMessage(null);
  };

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
  const drawings = useMemo(() => replayOffset == null ? drawingHistory.present : [], [drawingHistory.present, replayOffset]);
  const projectedDrawings = useMemo(() => model ? comparisonDrawingProjection(drawings, model.plot.rows, replayOffset != null,engine === "lightweight") : [], [drawings, model, replayOffset,engine]);
  const moveDrawing = useCallback((id: string, index: number, point: DrawingPoint) => {
    if (!model || replayOffset != null) return;
    const loaded = new Set(model.plot.rows.map(row => row.closeTime));
    setDrawingHistory(previous => {
      const target = previous.present.find(item => item.id === id);
      const next = target && moveManualDrawingAnchor(target, index, point, loaded);
      return next ? commitDrawingHistory(previous, previous.present.map(item => item.id === id ? next : item)) : previous;
    });
  }, [model, replayOffset]);
  // Keep the mounted adapter callback current without remounting on each edit.
  const moveHandler = useRef(moveDrawing);
  useEffect(() => {moveHandler.current = moveDrawing;},[moveDrawing]);
  const onDrawingMove = useCallback((id:string,index:number,point:DrawingPoint) => {
    armAnchor(null);
    moveHandler.current(id,index,point);
  },[]);
  const editHandler = useRef<(point: DrawingPoint | null) => boolean>(() => false);
  useEffect(() => {
    editHandler.current = (point) => {
      const target = anchorEditRef.current;
      if (!target) return false;
      const drawing = drawingHistory.present.find(item => item.id === target.id);
      if (!model || replayOffset != null || !drawing) {
        armAnchor(null);
        return true;
      }
      const loaded = new Set(model.plot.rows.map(row => row.closeTime));
      if (!point || !moveManualDrawingAnchor(drawing, target.index, point, loaded)) {
        setAnchorMessage("invalid");
        return true;
      }
      moveDrawing(target.id, target.index, point);
      armAnchor(null);
      setAnchorMessage("applied");
      return true;
    };
  }, [model, replayOffset, drawingHistory.present, moveDrawing]);
  const onPlotPoint = useCallback((point: DrawingPoint | null) => editHandler.current(point), []);
  useEffect(() => {
    if (!anchorEdit) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape") armAnchor(null);
    };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [anchorEdit]);
  const addDrawing = (kind: DrawingKind) => {
    if (!model || replayOffset != null || drawingHistory.present.length >= 20) return;
    const visible = chartWindow(model.plot.rows, viewport.current).rows;
    const last = visible.at(-1);
    const first = visible.at(-Math.min(12, visible.length));
    if (!last || !first || (DRAWING_TOOLS[kind].anchors === 2 && first.closeTime === last.closeTime)) return;
    const drawing: ManualChartDrawing = {
      id: crypto.randomUUID(), origin: "USER", symbol: comparisonSymbol, interval: comparisonInterval, kind,
      points: DRAWING_TOOLS[kind].anchors === 1 ? [{time: last.closeTime, price: last.close}] :
        [{time: first.closeTime, price: first.close}, {time: last.closeTime, price: last.close}],
    };
    setDrawingHistory(previous => commitDrawingHistory(previous, [...previous.present, drawing]));
    setDrawingId(drawing.id);
  };
  const syncViewport = useCallback((next: ChartViewport) => {
    viewport.current = next;
    if (linkedEnabled.current && linkedFrame.current == null) linkedFrame.current = requestAnimationFrame(() => {
      linkedFrame.current = null;
      setLinkedViewport(previous => sameChartViewport(previous, viewport.current) ? previous : viewport.current);
    });
    setVisibleEnd(next.endTime);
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
    armAnchor(null);
    viewport.current = initialViewport;
    setLinkedViewport(initialViewport);
    setSelectedId(null);
    setReplayOffset(null);
    setScenarioId(null);
    setVisibleEnd(null);
    setAtLatest(true);
    setSourceError(false);
    setSnapshot(null);
    setLimit(next);
  };
  const seek = (offset: number | null) => {
    armAnchor(null);
    viewport.current = initialViewport;
    setLinkedViewport(initialViewport);
    setSelectedId(null);
    setReplayOffset(offset);
    setScenarioId(null);
    setVisibleEnd(null);
    setAtLatest(true);
  };
  const extendedLayers = new URLSearchParams(window.location.search).get("layers") === "extended" && engine === "lightweight";
  const view = { viewport: viewport.current, onViewport: syncViewport, onEvidence: pickEvidence, onPlotPoint, onDrawingMove, extendedLayers };
  const followerView: ComparisonView = { viewport: linkedViewport, onViewport: noop, onEvidence: noop, readOnly: true };
  const visibleObjects = useMemo(() => model ? [...model.objects, ...(extendedLayers ? model.extendedObjects : [])].filter(object => object.confirmedAt <= (visibleEnd ?? model.result.lastCloseTime ?? 0)) : [], [model, visibleEnd, extendedLayers]);
  const selected = visibleObjects.find(object => object.id === selectedId);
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
          <button key={id} type="button" aria-pressed={id === engine} onClick={() => { armAnchor(null); setEngine(id); }}>
            {label}
          </button>
        ))}
      </nav>
      <nav className="veto-engine-controls" aria-label={ru ? "История и воспроизведение" : "History and replay"}>
        <button type="button" aria-pressed={limit === comparisonHistoryLimit} onClick={() => setHistory(comparisonHistoryLimit)}>
          240 {ru ? "свечей" : "candles"}
        </button>
        <button type="button" aria-pressed={limit === comparisonMediumHistoryLimit} onClick={() => setHistory(comparisonMediumHistoryLimit)}>
          {ru ? "До 1 000 свечей" : "Up to 1,000 candles"}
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
      {extendedLayers && <nav className="veto-engine-controls" aria-label={ru ? "Индикаторы" : "Indicators"}>
        {comparisonStudies.map(s=><button key={s.id} type="button" data-study-id={s.id} aria-pressed={studyIds.includes(s.id)} onClick={()=>setStudyIds(old=>old.includes(s.id)?old.filter(id=>id!==s.id):[...old,s.id])}>{s.id==="bollinger"?"Bollinger":s.id==="volume-ma"?"Volume MA":s.id.toUpperCase()}</button>)}
      </nav>}
      {model && <nav className="veto-engine-controls" aria-label={ru ? "Синхронизация" : "Synchronization"}>
        <button type="button" data-testid="review-link-toggle" aria-pressed={linked} onClick={() => { setLinkedViewport(viewport.current); linkedEnabled.current = !linkedEnabled.current; setLinked(linkedEnabled.current); }}>{ru ? "Связанный график" : "Linked chart"}</button>
      </nav>}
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
            {replayOffset == null ? "" : "Replay · "}{model.plot.rows.length} {ru ? "свечей" : "candles"} · {model.objects.length + (extendedLayers ? model.extendedObjects.length : 0)} {ru ? "объектов" : "objects"}
            {" · "}{new Date(model.result.lastCloseTime!).toISOString().replace("T", " ").slice(0, 16)} UTC
          </p>
          {anchorEdit && <div className="veto-engine-edit-banner" role="status" data-testid="review-anchor-armed">
            <span>{anchorMessage === "invalid" ? (ru ? "Недопустимая опора. Выберите другую наблюдаемую свечу." : "Invalid anchor. Choose another observed candle.") : (ru ? "Коснитесь графика: новая опора на наблюдаемой свече." : "Tap the plot to place the anchor on an observed candle.")}</span>
            <button type="button" onClick={() => armAnchor(null)}>{ru ? "Отмена" : "Cancel"}</button>
          </div>}
          <section className="veto-engine-plot" data-engine={engine} data-anchor-edit={anchorEdit ? "true" : "false"}>
            {engine === "svg"
              ? <ExistingChart key={model.result.lastCloseTime} model={model} selectedId={selectedId}
                  onSelect={selectObject} ru={ru} view={view} replaying={replayOffset != null} scenario={scenario} onScenarioDismiss={dismissScenario} drawings={drawings} drawingId={drawingId} onDrawingSelect={setDrawingId} onDrawingMove={moveDrawing} />
              : <CanvasEngine key={engine + ":" + String(model.result.lastCloseTime) + ":" + String(replayOffset == null)}
                  engine={engine} model={model} selectedId={selectedId} ru={ru} view={view} studies={extendedLayers?studies:noStudies} opposingId={scenario?.opposingEvidenceObjectId ?? null} drawings={projectedDrawings} selectedDrawingId={replayOffset == null ? drawingId : null} />}
          </section>
          {linked && <section className="veto-engine-linked" data-testid="review-linked-chart" aria-label={ru ? "Связанный график" : "Linked chart"}>
            <div className="veto-engine-section-heading">
              <h2>{ru ? "Связанный график · Lightweight Charts" : "Linked chart · Lightweight Charts"}</h2>
              <small>{ru ? "Следует за основным · только просмотр" : "Follows primary · read only"}</small>
            </div>
            <CanvasEngine key={"linked:" + String(model.result.lastCloseTime) + ":" + String(replayOffset == null)}
              engine="lightweight" model={model} selectedId={selectedId} ru={ru} view={followerView}
              opposingId={scenario?.opposingEvidenceObjectId ?? null} drawings={projectedDrawings} followViewport={linkedViewport} />
          </section>}
          <section className="veto-engine-drawings" aria-label={ru ? "Ручные линии" : "Manual drawings"}>
            <div className="veto-engine-section-heading"><h2>{ru ? "Ручные линии" : "Manual drawings"}</h2><small>{ru ? "Только текущая сессия" : "Session only"}</small></div>
            {replayOffset != null ? <p>{ru ? "В Replay ручные линии скрыты, история изменений сохранена." : "Manual drawings are hidden in Replay; edits are retained."}</p> : <>
              <div className="veto-engine-drawing-actions">
                <button type="button" data-testid="review-add-level" onClick={() => addDrawing("horizontal")} disabled={drawings.length >= 20}>{ru ? "+ Уровень" : "+ Level"}</button>
                <button type="button" data-testid="review-add-trend" onClick={() => addDrawing("trendline")} disabled={drawings.length >= 20}>{ru ? "+ Тренд" : "+ Trend"}</button>
                {extendedLayers && (Object.keys(DRAWING_TOOLS) as DrawingKind[]).filter(kind=>kind!=="horizontal"&&kind!=="trendline").map(kind=><button key={kind} type="button" data-drawing-kind={kind} onClick={()=>addDrawing(kind)} disabled={drawings.length>=20}>+ {DRAWING_TOOLS[kind][ru?"ru":"en"]}</button>)}
                <button type="button" data-testid="review-undo" onClick={() => { armAnchor(null); setDrawingHistory(undoDrawingHistory); }} disabled={!drawingHistory.past.length}>{ru ? "Отменить" : "Undo"}</button>
                <button type="button" data-testid="review-redo" onClick={() => { armAnchor(null); setDrawingHistory(redoDrawingHistory); }} disabled={!drawingHistory.future.length}>{ru ? "Повторить" : "Redo"}</button>
              </div>
              {anchorMessage === "applied" && <p role="status" data-testid="review-anchor-applied">{ru ? "Опора изменена." : "Anchor updated."}</p>}
              <p className="veto-engine-drawing-help">{ru ? "Начальные опоры — закрытия видимых свечей. Измените цену и свечу в редакторе." : "Initial anchors use visible candle closes. Edit the price and candle below."}</p>
              {drawings.map(drawing => <div key={drawing.id} className="veto-engine-drawing-row" data-testid="review-drawing">
                <div className="veto-engine-section-heading">
                  <button type="button" aria-pressed={drawingId === drawing.id} onClick={() => setDrawingId(drawing.id)}>{drawing.kind==="trendline"?(ru?"Тренд":"Trend"):DRAWING_TOOLS[drawing.kind][ru?"ru":"en"]}</button>
                  <button type="button" onClick={() => { armAnchor(null); setDrawingHistory(previous => commitDrawingHistory(previous, previous.present.filter(item => item.id !== drawing.id))); if (drawingId === drawing.id) setDrawingId(null); }}>{ru ? "Удалить" : "Delete"}</button>
                </div>
                {drawing.points.map((point,index) => {
                  const choices = model.plot.rows.filter((bar,i) => i >= model.plot.rows.length - 120 || bar.closeTime === point.time);
                  return <form key={index + ":" + point.time + ":" + point.price} onSubmit={event => {
                    event.preventDefault();
                    const values = new FormData(event.currentTarget);
                    const time = Number(values.get("anchor"));
                    const next = comparisonDrawingPoint(model.plot.rows, model.plot.rows.findIndex(row => row.closeTime === time), Number(values.get("price")));
                    if (next) { armAnchor(null); moveDrawing(drawing.id,index,next); }
                  }}>
                    <label>{ru ? "Свеча" : "Candle"} {index+1}<select name="anchor" defaultValue={point.time} required>
                      {choices.map(bar => <option key={bar.closeTime} value={bar.closeTime}>{new Date(bar.closeTime).toISOString().slice(0,16).replace("T"," ")} UTC</option>)}
                    </select></label>
                    <label>{ru ? "Цена" : "Price"}<input name="price" type="number" min="0.00000001" step="any" defaultValue={point.price} required /></label>
                    <button type="submit">{ru ? "Применить" : "Apply"}</button>
                    {engine !== "svg" && (engine==="lightweight"||drawing.kind==="horizontal"||drawing.kind==="trendline") && <button type="button" aria-pressed={anchorEdit?.id === drawing.id && anchorEdit.index === index} data-testid="review-arm-anchor" onClick={() => { setDrawingId(drawing.id); armAnchor({id:drawing.id,index}); }}>{ru ? "На графике" : "On chart"}</button>}
                  </form>;
                })}
              </div>)}
            </>}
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
            ) : <p role="status" data-testid="engine-scenario-unavailable" data-reason={replayOffset != null ? "replay" : !atLatest ? "historical-window" : "no-eligible-evidence"}>
              {replayOffset != null
                ? (ru ? "Replay: активные сценарии отключены." : "Replay: active scenarios are disabled.")
                : !atLatest
                  ? (ru ? "Вы смотрите исторический диапазон. Вернитесь к последней свече, чтобы увидеть актуальные условия." : "You are viewing a historical range. Return to the latest candle for current conditions.")
                  : (ru ? "WAIT — для последней закрытой свечи нет сценария с достаточными подтверждёнными доказательствами в отображаемом наборе." : "WAIT — no scenario with sufficient confirmed evidence in the displayed registry for the latest closed candle.")}
            </p>}
          </section>
          <section className="veto-engine-evidence" aria-label={ru ? "Доказательства" : "Evidence"}>
            <h2>{ru ? "Объекты VETO" : "VETO objects"} <small>{visibleObjects.length}</small></h2>
            <div className="veto-engine-object-list">
              {visibleObjects.map((object) => (
                <button key={object.id} type="button" aria-pressed={selectedId === object.id} data-confirmed-at={object.confirmedAt} data-object-id={object.id}
                  onClick={() => selectObject(object.id)}>
                  <span>{chartObjectLabel(object, ru)}</span><strong>{object.price.toLocaleString(ru ? "ru-RU" : "en-US", { maximumFractionDigits: 4 })}</strong>
                </button>
              ))}
            </div>
            {!visibleObjects.length && <p role="status">{ru ? "В этом историческом окне нет подтверждённых объектов из текущего набора." : "No confirmed objects from the current registry in this historical window."}</p>}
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
