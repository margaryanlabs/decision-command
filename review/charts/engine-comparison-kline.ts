import { dispose, init } from "klinecharts";
import { comparisonBarCount, type EngineComparison } from "./engine-comparison-model";

export function mountKLine(host: HTMLDivElement, model: EngineComparison) {
  const chart = init(host, {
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
  if (!chart) throw new Error("KLineChart initialization failed");

  const bars = model.result.rows.map(({ openTime, open, high, low, close, volume }) =>
    ({ timestamp: openTime, open, high, low, close, volume }));
  chart.setDataLoader({ getBars: ({ type, callback }) => callback(type === "init" ? bars : [], false) });
  chart.setSymbol({ ticker: "BTC", pricePrecision: 1, volumePrecision: 2 });
  chart.setPeriod({ type: "hour", span: 1 });
  chart.createIndicator({ name: "VOL", calcParams: [], styles: { bars: [{
    upColor: "#427d71", downColor: "#8a555d", noChangeColor: "#767680",
  }] } });
  chart.setOffsetRightDistance(20);
  chart.setBarSpace(Math.max(2, (host.clientWidth - 52) / comparisonBarCount));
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
  const updateRange = () => {
    const { from, to } = chart.getVisibleRange();
    host.dataset["engineRange"] = from + ":" + to;
  };
  chart.subscribeAction("onVisibleRangeChange", updateRange);
  updateRange();
  const observer = new ResizeObserver(() => chart.resize());
  observer.observe(host);
  return {
    select: (id: string | null) => {
      for (const object of model.objects) {
        const selected = id === object.id;
        chart.overrideOverlay({
          id: object.id,
          styles: { line: { color: selected ? "#f5f5f6" : "#a5a5ad", size: selected ? 3 : 1 } },
        });
      }
    },
    dispose: () => {
      observer.disconnect();
      chart.unsubscribeAction("onVisibleRangeChange", updateRange);
      dispose(chart);
    },
  };
}
