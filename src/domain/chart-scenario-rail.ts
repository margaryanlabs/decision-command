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
    plotTop, plotBottom, 24,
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
