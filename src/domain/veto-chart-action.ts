import { chartCommand, type ChartCommand } from "./veto-chart-command.ts";
import {
  chartContextKey,
  type ChartContext,
  type ChartCandleSource,
} from "./chart-intelligence.ts";
import { confirmedObjects, closedSeries } from "./veto-chart-evidence.ts";
import { NATIVE_FIXED_CHART_INTERVALS } from "./chart-native-intervals.ts";
import {
  calculateChartStudy,
  CHART_STUDIES,
  readChartStudies,
  type ChartStudy,
} from "./chart-studies.ts";
import type { RangeSelection } from "./veto-copilot-selected-range.ts";

export type ActionContext = {
  chart: ChartContext;
  source: ChartCandleSource;
  scope: string | null;
  pane: number;
  studies: ChartStudy[];
  range: RangeSelection | null;
  point: number | null;
  venue: string;
};
export type ChartAction = Readonly<{
  version: "veto.chart-action/1";
  contextId: string;
  targetChartId: "primary";
  command: ChartCommand;
  objectIds: string[];
  evidence: string[];
  cutoff: number;
  authority: "local-display";
}>;

export function proposeChartAction(input: string, s: ActionContext): ChartAction | null {
  const command = chartCommand(input);
  if (!command || s.pane !== 0 || !s.scope) return null;
  const { chart: c, source } = s;
  const step = NATIVE_FIXED_CHART_INTERVALS[c.interval];
  if (
    c.result.status !== "READY" ||
    c.asOf !== Number(c.result.lastCloseTime) + 1 ||
    !closedSeries(c.result.rows, step, c.asOf)
  )
    return null;
  if (
    source === "Hyperliquid/candleSnapshot"
      ? s.venue !== "hyperliquid"
      : source !== "Binance/klines" || !(s.venue === "binance-usdm" || s.venue === "binance-spot")
  )
    return null;
  const objects = confirmedObjects(c, source, command.kind);
  if (
    (command.kind.startsWith("draw_") || command.kind.startsWith("highlight_")) &&
    !objects.length
  )
    return null;
  if ((command.kind === "focus_range" || command.kind === "analyze_range") && s.range?.last == null)
    return null;
  if (
    command.kind === "inspect_candle" &&
    (!s.point || !c.result.rows.some((b) => b.closeTime === s.point))
  )
    return null;
  if (c.replaying && ["set_timeframe", "set_chart_layout", "set_instrument"].includes(command.kind))
    return null;
  return {
    version: "veto.chart-action/1",
    targetChartId: "primary",
    authority: "local-display",
    contextId: JSON.stringify([
      s.scope,
      chartContextKey(c),
      source,
      s.venue,
      s.range,
      s.point,
      s.studies,
    ]),
    command,
    objectIds: objects.map((o) => o.id),
    cutoff: c.asOf,
    evidence: [source, ...objects.flatMap((o) => o.evidenceRefs)],
  };
}

// Never execute fields received from a proposer. Re-resolve the original
// request against the current chart, including corrections to old bars.
export function acceptChartAction(input: string, proposal: unknown, current: ActionContext) {
  const canonical = proposeChartAction(input, current);
  try {
    return canonical && JSON.stringify(proposal) === JSON.stringify(canonical) ? canonical : null;
  } catch {
    return null;
  }
}

export function updatedStudies(action: ChartAction, s: ActionContext): ChartStudy[] | null {
  const cmd = action.command;
  if (cmd.kind === "hide_indicators") return s.studies.map((study) => ({ ...study, hidden: true }));
  if (cmd.kind !== "add_indicator" && cmd.kind !== "remove_indicator") return null;
  const spec = CHART_STUDIES.find((study) => study.id === cmd.study);
  const match = (study: ChartStudy) => study.id === cmd.study && study.period === cmd.period;
  if (cmd.kind === "remove_indicator")
    return s.studies.some(match) ? s.studies.filter((study) => !match(study)) : null;
  if (!spec) return null;
  const study = s.studies.find(match) ?? {
    id: spec.id,
    period: cmd.period,
    color: spec.color,
    dashed: false,
    width: 2,
  };
  const values = calculateChartStudy(
    s.chart.result.rows,
    NATIVE_FIXED_CHART_INTERVALS[s.chart.interval],
    study,
  );
  if (!values.length || values.some((v) => !Number.isFinite(v.at(-1)))) return null;
  const next = readChartStudies([
    ...s.studies.filter((study) => !match(study)),
    { ...study, hidden: false },
  ]);
  return next.some(match) ? next : null;
}
