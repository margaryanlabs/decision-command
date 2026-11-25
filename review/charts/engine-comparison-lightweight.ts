import {
  CandlestickSeries,
  ColorType,
  createChart,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type UTCTimestamp,
} from "lightweight-charts";
import { comparisonBarCount, type EngineComparison } from "./engine-comparison-model";

const time = (ms: number) => (ms / 1000) as UTCTimestamp;

export function mountLightweight(host: HTMLDivElement, model: EngineComparison) {
  const chart = createChart(host, {
    autoSize: true,
    layout: {
      background: { type: ColorType.Solid, color: "#0A0A0C" },
      textColor: "#a5a5ad",
      attributionLogo: true,
    },
    grid: { vertLines: { color: "#242428" }, horzLines: { color: "#242428" } },
    timeScale: { timeVisible: true, rightOffset: 4 },
  });
  const candles = chart.addSeries(CandlestickSeries, {
    upColor: "#61BDA9", downColor: "#D4828B",
    wickUpColor: "#61BDA9", wickDownColor: "#D4828B", borderVisible: false,
  });
  candles.setData(model.result.rows.map(({ openTime, open, high, low, close }) =>
    ({ time: time(openTime), open, high, low, close })));
  const volume = chart.addSeries(HistogramSeries, {
    priceScaleId: "", priceFormat: { type: "volume" }, lastValueVisible: false,
    priceLineVisible: false,
  });
  volume.priceScale().applyOptions({ scaleMargins: { top: 0.83, bottom: 0 } });
  volume.setData(model.result.rows.map((row) => ({
    time: time(row.openTime), value: row.volume, color: row.close >= row.open ? "#427d71" : "#8a555d",
  })));

  const setSelection = new Map<string, (selected: boolean) => void>();
  for (const object of model.objects) {
    if (object.line) {
      const series = chart.addSeries(LineSeries, {
        color: "#a5a5ad", lineWidth: 1, priceLineVisible: false, lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      series.setData([
        { time: time(object.line.from), value: object.line.startPrice },
        { time: time(object.line.to), value: object.line.endPrice },
      ]);
      setSelection.set(object.id, (selected) =>
        series.applyOptions({ color: selected ? "#f5f5f6" : "#a5a5ad", lineWidth: selected ? 3 : 1 }));
    } else {
      const line = candles.createPriceLine({
        price: object.price, color: "#a5a5ad", lineWidth: 1, lineStyle: LineStyle.Dashed,
        axisLabelVisible: false,
      });
      setSelection.set(object.id, (selected) =>
        line.applyOptions({ color: selected ? "#f5f5f6" : "#a5a5ad", lineWidth: selected ? 3 : 1 }));
    }
  }
  const scale = chart.timeScale();
  scale.setVisibleLogicalRange({
    from: Math.max(0, model.result.rows.length - comparisonBarCount),
    to: model.result.rows.length + 3,
  });
  const updateRange = () => {
    const range = scale.getVisibleLogicalRange();
    if (range) host.dataset["engineRange"] = Math.round(range.from) + ":" + Math.round(range.to);
  };
  scale.subscribeVisibleLogicalRangeChange(updateRange);
  updateRange();
  return {
    select: (id: string | null) => setSelection.forEach((select, key) => select(key === id)),
    dispose: () => {
      scale.unsubscribeVisibleLogicalRangeChange(updateRange);
      chart.remove();
    },
  };
}
