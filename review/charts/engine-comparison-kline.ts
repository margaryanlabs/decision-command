import { dispose, init } from "klinecharts";
import { mountComparisonHandles } from "./engine-comparison-handles";
import type { EngineComparison } from "./engine-comparison-model";
import { comparisonDrawingPoint, type ComparisonDrawing } from "./engine-comparison-drawings";
import { comparisonEvidenceAt, comparisonLogicalRange, nativeComparisonWindow, type ComparisonView } from "./engine-comparison-interaction";

export function mountKLine(host: HTMLDivElement, model: EngineComparison, view: ComparisonView) {
  const instance = init(host, {
    timezone: "Etc/UTC",
    styles: {
      grid: { horizontal: { color: "#242428" }, vertical: { color: "#242428" } },
      candle: { bar: {
        upColor: "#61BDA9", downColor: "#D4828B",
        upBorderColor: "#61BDA9", downBorderColor: "#D4828B",
        upWickColor: "#61BDA9", downWickColor: "#D4828B",
      } },
      xAxis: { tickText: { color: "#a5a5ad", family: "system-ui" } },
      yAxis: { tickText: { color: "#a5a5ad", family: "system-ui" } },
    },
  });
  if (!instance) throw new Error("KLineChart initialization failed");
  const chart = instance;

  const bars = model.plot.rows.map(({ openTime, open, high, low, close, volume }) =>
    ({ timestamp: openTime, open, high, low, close, volume }));
  chart.setDataLoader({ getBars: ({ type, callback }) => callback(type === "init" ? bars : [], false) });
  chart.setSymbol({ ticker: "BTC", pricePrecision: 1, volumePrecision: 2 });
  chart.setPeriod({ type: "hour", span: 1 });
  chart.createIndicator({ name: "VOL", calcParams: [], styles: { bars: [{
    upColor: "#427d71", downColor: "#8a555d", noChangeColor: "#767680",
  }] } });
  for (const object of model.objects) {
    const points = object.line
      ? [{ timestamp: object.line.from, value: object.line.startPrice },
         { timestamp: object.line.to, value: object.line.endPrice }]
      : [{ timestamp: bars.at(-1)!.timestamp, value: object.price }];
    chart.createOverlay({
      id: object.id,
      name: object.line ? "segment" : "horizontalStraightLine",
      points,
      styles: { line: { color: "#a5a5ad", size: 1 } },
      lock: true,
    });
  }
  const pane = "candle_pane";
  let viewport = view.viewport;
  let restoring = false;
  let measuredWidth = 0;
  let measuredHeight = 0;
  let resizeGeneration = 0;
  let confirmedThrough = 0;
  let selectedId: string | null = null;
  let opposingId: string | null = null;
  const applyObjects = () => {
    for (const object of model.objects) {
      const selected = selectedId === object.id;
      const opposing = opposingId === object.id;
      chart.overrideOverlay({
        id: object.id,
        visible: object.confirmedAt <= confirmedThrough,
        styles: { line: { color: selected ? "#f5f5f6" : opposing ? "#c3c3c8" : "#a5a5ad", size: selected ? 3 : opposing ? 2 : 1 } },
      });
    }
  };
  let handles: ReturnType<typeof mountComparisonHandles> | null = null;
  const updateRange = () => {
    if (restoring || host.clientWidth !== measuredWidth || host.clientHeight !== measuredHeight) return;
    const { from, to } = chart.getVisibleRange();
    const next = nativeComparisonWindow(model.plot.rows, from, to - 1);
    if (!next) return;
    handles?.schedule();
    host.dataset["engineObservedEnd"] = String(next.endTime ?? model.plot.rows.at(-1)?.closeTime ?? "");
    host.dataset["engineObservedCount"] = String(next.count);
    host.dataset["engineRange"] = from + ":" + to;
    viewport = next;
    const edge = next.endTime ?? model.plot.rows.at(-1)?.closeTime ?? 0;
    if (edge !== confirmedThrough) {
      confirmedThrough = edge;
      applyObjects();
    }
    view.onViewport(next);
  };
  const restoreRange = () => {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (width === measuredWidth && height === measuredHeight) return;
    measuredWidth = width;
    measuredHeight = height;
    const generation = ++resizeGeneration;
    restoring = true;
    chart.resize();
    // KLineChart batches pane layout in a microtask after resize(). Reading
    // its width immediately would apply the previous screen's candle spacing.
    queueMicrotask(() => {
      if (generation !== resizeGeneration) return;
      const range = comparisonLogicalRange(model.plot.rows, viewport);
      const paneWidth = chart.getSize(pane, "main")?.width ?? width - 52;
      const targetCount = Math.max(19, range.to - range.from);
      const space = Math.max(1, Math.min(50, paneWidth / targetCount));
      const last = model.plot.rows.length - 1;
      chart.setBarSpace(space);
      chart.setOffsetRightDistance(Math.max(0, range.to - last) * space);
      if (range.to <= last) {
        chart.scrollToDataIndex(range.to, 0);
        const offsetInBars = chart.getVisibleRange().to - (range.to + 1);
        if (offsetInBars !== 0) chart.scrollByDistance(offsetInBars * space, 0);
      }
      queueMicrotask(() => {
        if (generation !== resizeGeneration) return;
        restoring = false;
        updateRange();
      });
    });
  };
  const plot = chart.getDom(pane, "main");
  let down: { x: number; y: number; pointerId: number } | null = null;
  const rememberDown = (event: PointerEvent) => {
    if (!event.isPrimary) { down = null; return; }
    down = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
  };
  const pick = (event: PointerEvent) => {
    const start = down;
    down = null;
    if (!plot || !event.isPrimary || !start || start.pointerId !== event.pointerId ||
      Math.hypot(event.clientX - start.x, event.clientY - start.y) > 7) return;
    const bounds = plot.getBoundingClientRect();
    const point = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    if (point.x < 0 || point.y < 0 || point.x > bounds.width || point.y > bounds.height) return;
    const result = chart.convertFromPixel([point], {paneId: pane});
    const converted = Array.isArray(result) ? result[0] : result;
    const anchor = !converted || converted.dataIndex == null || converted.value == null ? null :
      comparisonDrawingPoint(model.plot.rows, converted.dataIndex, converted.value);
    if (view.onPlotPoint?.(anchor)) return;
    const id = comparisonEvidenceAt(model.objects, point, confirmedThrough, (value, timestamp) => {
      const position = chart.convertToPixel(timestamp == null ? { value } : { value, timestamp }, { paneId: pane });
      if (Array.isArray(position) || position.y == null) return null;
      return { x: position.x ?? 0, y: position.y };
    });
    if (id) view.onEvidence(id);
  };
  const cancelTap = () => { down = null; };
  plot?.addEventListener("pointercancel", cancelTap, true);
  plot?.addEventListener("pointerdown", rememberDown, true);
  plot?.addEventListener("pointerup", pick, true);
  chart.subscribeAction("onVisibleRangeChange", updateRange);
  restoreRange();
  const observer = new ResizeObserver(restoreRange);
  observer.observe(host);
  if (plot && !view.readOnly && view.onDrawingMove) handles = mountComparisonHandles(host, {
    project: point => {
      const pixel = chart.convertToPixel(point, {paneId:pane});
      if (Array.isArray(pixel) || pixel.x == null || pixel.y == null) return null;
      const rect = plot.getBoundingClientRect(), parent = host.getBoundingClientRect();
      return pixel.x < 0 || pixel.x > rect.width || pixel.y < 0 || pixel.y > rect.height ? null :
        {x:pixel.x + rect.left-parent.left,y:pixel.y + rect.top-parent.top};
    },
    unproject: point => {
      const rect = plot.getBoundingClientRect(), parent = host.getBoundingClientRect();
      const x = point.x - rect.left + parent.left, y = point.y - rect.top + parent.top;
      if (x < 0 || x > rect.width || y < 0 || y > rect.height) return null;
      const result = chart.convertFromPixel([{x,y}],{paneId:pane});
      const pixel = Array.isArray(result) ? result[0] : result;
      return !pixel || pixel.dataIndex == null || pixel.value == null ? null :
        comparisonDrawingPoint(model.plot.rows,pixel.dataIndex,pixel.value);
    },
    commit: view.onDrawingMove,
  });
  const manualIds: string[] = [];
  function setDrawings(drawings: readonly ComparisonDrawing[], selectedDrawingId: string | null = null) {
    for (const id of manualIds.splice(0)) chart.removeOverlay({id});
    for (const drawing of drawings) {
      const id = "review-manual:" + drawing.id;
      chart.createOverlay({id, name: drawing.kind === "horizontal" ? "horizontalStraightLine" : "segment",
        points: drawing.points.map(({timestamp,value}) => ({timestamp,value})), styles: {line: {color: "#F5F5F6", size: 2}}, lock: true});
      manualIds.push(id);
    }
    host.dataset["engineManualCount"] = String(drawings.length);
    handles?.update(drawings, selectedDrawingId);
  }
  return {
    setDrawings,
    select: (id: string | null, opposing: string | null = null) => {
      if (selectedId === id && opposingId === opposing) return;
      selectedId = id;
      opposingId = opposing;
      applyObjects();
    },
    dispose: () => {
      resizeGeneration++;
      observer.disconnect();
      chart.unsubscribeAction("onVisibleRangeChange", updateRange);
      plot?.removeEventListener("pointercancel", cancelTap, true);
      plot?.removeEventListener("pointerdown", rememberDown, true);
      plot?.removeEventListener("pointerup", pick, true);
      handles?.dispose();
      dispose(chart);
    },
  };
}
