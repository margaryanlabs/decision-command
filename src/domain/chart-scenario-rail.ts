import { layoutChartPriceLabels } from "./chart-label-layout.ts";
import type { ChartScenario } from "./chart-scenarios.ts";

/** Render-only annotations for conditional levels in EMPTY future time slots.
 * No synthetic candles, projected prices or point-in-time predictions.
 */
export type ChartScenarioRailMarker = {
  id: string;
  trigger: number;
  direction: "ABOVE" | "BELOW";
  evidenceId: string;
  idealY: number;
  y: number;
  shifted: boolean;
  selected: boolean;
};

export function chartScenarioRailMarkers(
  scenarios: readonly ChartScenario[],
  selectedId: string | null,
  plotTop: number,
  plotBottom: number,
  futureBars: number,
  priceToY: (price: number) => number,
): ChartScenarioRailMarker[] {
  if (!Number.isFinite(futureBars) || futureBars < 1 ||
      !Number.isFinite(plotTop) || !Number.isFinite(plotBottom) ||
      plotBottom <= plotTop) return [];
  const eligible = scenarios.filter((scenario) =>
    scenario.state === "CONDITIONAL" &&
    scenario.source === "RECONSTRUCTED_CANDLE_SLICE" &&
    scenario.confirmation === "TWO_FUTURE_CONSECUTIVE_CLOSES" &&
    (scenario.direction === "ABOVE" || scenario.direction === "BELOW") &&
    typeof scenario.evidenceObjectId === "string" &&
    scenario.evidenceObjectId.length > 0 &&
    scenario.trigger != null && Number.isFinite(scenario.trigger) &&
    scenario.trigger > 0,
  );
  const coordinates = eligible
    .map((scenario) => ({
      id: scenario.id,
      price: scenario.trigger!,
      direction: scenario.direction as "ABOVE" | "BELOW",
      evidenceId: scenario.evidenceObjectId!,
      idealY: priceToY(scenario.trigger!),
      selected: scenario.id === selectedId,
      priority: scenario.id === selectedId ? 100 : 50,
    }))
    .filter((item) => Number.isFinite(item.idealY) &&
      item.idealY >= plotTop && item.idealY <= plotBottom);
  const positions = layoutChartPriceLabels(
    coordinates.map(({ id, idealY, selected, priority }) =>
      ({ id, idealY, selected, priority })),
    plotTop, plotBottom, 32,
  );
  const byId = new Map(coordinates.map((coordinate) => [coordinate.id, coordinate]));
  return positions.flatMap((position) => {
    const source = byId.get(position.id);
    return source
      ? [{
          id: source.id,
          trigger: source.price,
          direction: source.direction,
          evidenceId: source.evidenceId,
          idealY: position.idealY,
          y: position.y,
          shifted: position.shifted,
          selected: source.selected,
        }]
      : [];
  });
}

/**
 * Mobile scenario rail price text. Deliberately uses numeric abbreviations
 * instead of directional predictions, keeping tiny labels readable without
 * rounding away the exact underlying trigger (available via Evidence).
 */
export function chartScenarioRailPrice(price: number): string {
  if (!Number.isFinite(price) || price <= 0) return "—";
  const display = (value: number, digits: number) => {
    let text = value.toFixed(digits);
    if (text.includes(".")) {
      while (text.endsWith("0")) text = text.slice(0, -1);
      if (text.endsWith(".")) text = text.slice(0, -1);
    }
    return text;
  };
  if (price >= 1_000_000_000) return display(price / 1_000_000_000, 2) + "B";
  if (price >= 1_000_000) return display(price / 1_000_000, 2) + "M";
  if (price >= 1_000) return display(price / 1_000, 2) + "K";
  if (price >= 100) return display(price, 0);
  if (price >= 1) return display(price, 2);
  if (price >= 0.01) return display(price, 4);
  return price.toPrecision(3).replace(/\\.?0+(?=e|$)/, "");
}

/** Bounded interactive label box inside the future-only rail. Returns null if
 * there is not enough horizontal room to offer an accessible touch target.
 */
export function chartScenarioHitBox(
  start: number,
  right: number,
  baselineY: number,
  top: number,
  bottom: number,
): { x: number; y: number; width: number; height: number } | null {
  if (![start,right,baselineY,top,bottom].every(Number.isFinite)) return null;
  const available = right - start;
  if (available < 38 || bottom - top < 32) return null;
  const width = Math.min(available - 2, 76);
  const height = 30;
  return {
    x: right - width - 1,
    y: Math.max(top + 1, Math.min(bottom - height - 1, baselineY - 17)),
    width,
    height,
  };
}
