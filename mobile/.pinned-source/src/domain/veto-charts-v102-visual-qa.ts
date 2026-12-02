/** Deterministic V102 viewport diagnostics.
 * Measures actual browser geometry, not a screenshot simulation.
 * No market symbols, URL, email, cookies, device fingerprint or price feed.
 */
export type V102Rect = {
  x: number; y: number; width: number; height: number;
};
export type V102Tap = { width: number; height: number };
export type V102QaInput = {
  viewportWidth: number;
  viewportHeight: number;
  documentWidth: number;
  chart: V102Rect | null;
  scenario: V102Rect | null;
  compact: boolean;
  targets: V102Tap[];
};
export type V102IssueCode =
  | "INVALID_VIEWPORT" | "HORIZONTAL_OVERFLOW" | "CHART_NOT_MOUNTED"
  | "CHART_TOO_NARROW" | "CHART_TOO_SHORT" | "SCENARIO_NOT_SELECTED"
  | "SCENARIO_OVERLAPS_CHART" | "TARGET_TOO_SMALL" | "TARGETS_NOT_FOUND";
export type V102VisualQaResult = {
  version: "veto-visual-qa/102.0";
  status: "PASS" | "ISSUES" | "INCOMPLETE";
  tested: number;
  problems: V102IssueCode[];
  scenarioPresent: boolean;
  compact: boolean;
  tapTargetsMeasured: number;
  viewport: {width: number; height: number; documentWidth: number};
  chart: {width: number; height: number} | null;
};
const finite = (value: number) => Number.isFinite(value) && value >= 0;
const finiteCoord = (value: number) => Number.isFinite(value);
const rounded = (v: number) => Math.round(v * 10) / 10;
const intersects = (a: V102Rect, b: V102Rect) =>
  a.x < b.x + b.width - 2 && a.x + a.width > b.x + 2 &&
  a.y < b.y + b.height - 2 && a.y + a.height > b.y + 2;

export function evaluateV102VisualQa(input: V102QaInput): V102VisualQaResult {
  const problems: V102IssueCode[] = [];
  let tested = 0;
  const valid = [input.viewportWidth, input.viewportHeight, input.documentWidth]
    .every(finite) && input.viewportWidth > 0 && input.viewportHeight > 0;
  if (!valid) problems.push("INVALID_VIEWPORT");
  if (valid) {
    tested++;
    if (input.documentWidth > input.viewportWidth + 1) problems.push("HORIZONTAL_OVERFLOW");
  }
  if (!input.chart || ![input.chart.x, input.chart.y].every(finiteCoord) ||
      ![input.chart.width, input.chart.height].every(finite) ||
      input.chart.width <= 0 || input.chart.height <= 0) {
    problems.push("CHART_NOT_MOUNTED");
  } else if (valid) {
    tested += 2;
    const minimumWidth = Math.min(260, Math.max(160, input.viewportWidth - 32));
    if (input.chart.width < minimumWidth) problems.push("CHART_TOO_NARROW");
    if (input.chart.height < 140) problems.push("CHART_TOO_SHORT");
    if (input.scenario &&
        [input.scenario.x, input.scenario.y].every(finiteCoord) &&
        [input.scenario.width, input.scenario.height].every(finite)) {
      tested++;
      if (intersects(input.chart, input.scenario)) problems.push("SCENARIO_OVERLAPS_CHART");
    }
  }
  if (!input.scenario) problems.push("SCENARIO_NOT_SELECTED");
  if (input.scenario && input.compact && !input.targets.length)
    problems.push("TARGETS_NOT_FOUND");
  if (input.scenario && input.compact && input.targets.length) {
    tested++;
    if (input.targets.some(({width,height}) =>
      !finite(width) || !finite(height) || width < 44 || height < 44
    )) problems.push("TARGET_TOO_SMALL");
  }
  const critical = problems.includes("INVALID_VIEWPORT") ||
    problems.includes("CHART_NOT_MOUNTED") ||
    problems.includes("SCENARIO_NOT_SELECTED") ||
    problems.includes("TARGETS_NOT_FOUND");
  return {
    version: "veto-visual-qa/102.0",
    status: critical ? "INCOMPLETE" : problems.length ? "ISSUES" : "PASS",
    tested,
    problems,
    scenarioPresent: input.scenario !== null,
    compact: input.compact,
    tapTargetsMeasured: input.compact ? input.targets.length : 0,
    viewport: {
      width: valid ? rounded(input.viewportWidth) : 0,
      height: valid ? rounded(input.viewportHeight) : 0,
      documentWidth: valid ? rounded(input.documentWidth) : 0,
    },
    chart: input.chart ? {
      width: finite(input.chart.width) ? rounded(input.chart.width) : 0,
      height: finite(input.chart.height) ? rounded(input.chart.height) : 0,
    } : null,
  };
}
