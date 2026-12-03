import type { Candle } from "../data/market/market-intelligence.ts";
import { AUTO_CHART_INTERVALS, analyzeAutoChart, type AutoChartInterval } from "./auto-chart-analysis.ts";
import { type ChartContext, type ChartCandleSource } from "./chart-intelligence.ts";
import { chartCandleSourceForSymbol } from "./chart-venue-capabilities.ts";
import { type ChartScenario } from "./chart-scenarios.ts";

export type SetupState = "WATCHING" | "CONFIRMING" | "CONFIRMED" | "INVALIDATED" | "EXPIRED" | "DATA_UNAVAILABLE";
type CheckedClose = { closeTime: number; close: number };
type SetupEvent = {
  at: number;
  state: SetupState;
  reason: "ORIGIN" | "FIRST_CLOSE" | "BREAK_FAILED" | "TWO_CLOSES" | "OPPOSITE_LEVEL" | "HORIZON";
  closes?: readonly CheckedClose[];
  level?: { price: number; evidenceId: string | null };
};
type CheckedBars = readonly (readonly [number, string])[];
const barKey = (bar: Candle) =>
  [bar.openTime, bar.open, bar.high, bar.low, bar.close, bar.volume, bar.trades].join("|");
const checkedClose = ({ closeTime, close }: Candle): CheckedClose => ({ closeTime, close });

function validSetupBar(bar: Candle, span: number) {
  return Number.isSafeInteger(bar.openTime) && Number.isSafeInteger(bar.closeTime)
    && bar.openTime >= 0 && bar.openTime % span === 0 && bar.closeTime === bar.openTime + span - 1
    && [bar.open, bar.high, bar.low, bar.close].every(value => Number.isFinite(value) && value > 0)
    && bar.low <= Math.min(bar.open, bar.close) && bar.high >= Math.max(bar.open, bar.close)
    && Number.isFinite(bar.volume) && bar.volume >= 0;
}

export function isChartSetupCheckedPrefix(origin: number, span: number, checked: CheckedBars) {
  return checked.length <= 12 && checked.every(([time, key], i) =>
    Number.isSafeInteger(time) && time === origin + span * (i + 1) && key.length > 0 && key.length <= 256);
}

export type TrackedChartSetup = {
  scenario: ChartScenario;
  symbol: string;
  interval: AutoChartInterval;
  source: ChartCandleSource;
  origin: number;
  frozen: ReadonlyMap<number, string>;
  checked?: CheckedBars;
  previousCheckedClose?: number;
  targets: { price: number; evidenceId: string }[];
};

export function trackChartSetup(context: ChartContext, scenario: ChartScenario, sliceKey: string): TrackedChartSetup | null {
  if (context.replaying || context.result.status !== "READY" || scenario.state !== "CONDITIONAL" ||
      scenario.contextKey !== sliceKey || scenario.createdAt !== context.asOf || scenario.trigger == null ||
      scenario.direction == null || context.result.lastCloseTime == null) return null;
  const source = chartCandleSourceForSymbol(context.symbol);
  const origin = context.result.lastCloseTime;
  if (context.result.rows.at(-1)?.closeTime !== origin || context.asOf !== origin + 1 ||
      !Number.isFinite(scenario.trigger) || scenario.trigger <= 0 ||
      (scenario.direction !== "ABOVE" && scenario.direction !== "BELOW") ||
      scenario.source !== "RECONSTRUCTED_CANDLE_SLICE" ||
      scenario.confirmation !== "TWO_FUTURE_CONSECUTIVE_CLOSES" || scenario.horizonBars !== 12) return null;
  const kind = scenario.direction === "ABOVE" ? "resistance_zone" : "support_zone";
  const eligible = (item:ChartContext["objects"][number]) =>
    item.source === source && item.symbol === context.symbol && item.interval === context.interval &&
    (item.state === "ACTIVE" || item.state === "CONFIRMED") &&
    Number.isFinite(item.price) && item.price > 0 &&
    Number.isSafeInteger(item.confirmedAt) && item.confirmedAt <= origin &&
    item.anchors.length > 0 &&
    item.anchors.every(anchor => Number.isSafeInteger(anchor.time) &&
      Number.isSafeInteger(anchor.confirmedAt) && anchor.time <= anchor.confirmedAt && anchor.confirmedAt <= origin) &&
    item.candleRefs.every(time => Number.isSafeInteger(time) && time <= origin);
  const triggers = context.objects.filter(item => item.id === scenario.evidenceObjectId);
  if (triggers.length !== 1 || !eligible(triggers[0]!) ||
      triggers[0]!.kind !== kind || triggers[0]!.price !== scenario.trigger) return null;
  const opposing = context.objects.filter(item => item.id === scenario.opposingEvidenceObjectId);
  if (scenario.invalidation !== null ?
      opposing.length !== 1 || !eligible(opposing[0]!) || opposing[0]!.kind === kind ||
      opposing[0]!.kind !== (kind === "resistance_zone" ? "support_zone" : "resistance_zone") ||
      opposing[0]!.price !== scenario.invalidation ||
      (scenario.direction === "ABOVE" ? scenario.invalidation >= scenario.trigger : scenario.invalidation <= scenario.trigger)
      : scenario.opposingEvidenceObjectId !== null) return null;
  const objects = [...triggers, ...opposing];
  const targetObjects = context.objects.filter(item =>
    item.kind === kind && eligible(item));
  const refs = new Set([origin, ...[...objects, ...targetObjects].flatMap(item => [...item.candleRefs, ...item.anchors.flatMap(a => [a.time, a.confirmedAt])])]);
  const frozen = new Map(context.result.rows.filter(bar => refs.has(bar.closeTime)).map(bar => [bar.closeTime, barKey(bar)]));
  if (frozen.size !== refs.size) return null;
  return { scenario: { ...scenario }, symbol: context.symbol, interval: context.interval, source, origin, frozen,
    targets: targetObjects.map(item => ({ price: item.price, evidenceId: item.id })) };
}

type Evaluation = {
  state: SetupState;
  events: SetupEvent[];
  confirmed: Candle | null;
  evidenceIssue: "REVISED" | "GAP" | "SOURCE" | null;
  issueAt: number | null;
  lastChecked: CheckedClose | null;
  checked: CheckedBars;
};

type ChartSetupContext = Pick<ChartContext, "symbol" | "interval" | "asOf" | "result" | "replaying">;

/** Evaluate against the original hypothesis and a closed prefix for the exact market. */
export function evaluateChartSetup(track: TrackedChartSetup, context: ChartSetupContext, ready: boolean): Evaluation {
  const start: SetupEvent = { at: track.origin + 1, state: "WATCHING", reason: "ORIGIN" };
  const unavailable = (issue: NonNullable<Evaluation["evidenceIssue"]>, issueAt: number | null = null): Evaluation =>
    ({ state: "DATA_UNAVAILABLE", events: [start], confirmed: null, evidenceIssue: issue,
      issueAt, lastChecked: null, checked: [] });
  if (!ready || context.replaying || context.symbol !== track.symbol || context.interval !== track.interval ||
      context.result.status !== "READY" || chartCandleSourceForSymbol(context.symbol) !== track.source)
    return unavailable("SOURCE");
  const last = context.result.lastCloseTime;
  const span = AUTO_CHART_INTERVALS[track.interval];
  if (last === null || !Number.isSafeInteger(last) || !Number.isSafeInteger(context.asOf)
    || last < track.origin || last >= context.asOf
    || !isChartSetupCheckedPrefix(track.origin, span, track.checked ?? [])) return unavailable("SOURCE");
  const candles = new Map<number, Candle>();
  for (const bar of context.result.rows) {
    if (bar.closeTime > last) continue;
    const prior = candles.get(bar.closeTime);
    if (prior && barKey(prior) !== barKey(bar)) return unavailable("REVISED", bar.closeTime);
    candles.set(bar.closeTime, bar);
  }
  for (const [time, original] of [...track.frozen, ...(track.checked ?? [])]) {
    const bar = candles.get(time);
    if (!bar) return unavailable("GAP", time);
    if (barKey(bar) !== original) return unavailable("REVISED", time);
    if (!validSetupBar(bar, span)) return unavailable("GAP", time);
  }
  const origin = candles.get(track.origin);
  if (!origin || !validSetupBar(origin, span)) return unavailable("GAP", track.origin);
  const advertised = candles.get(last);
  if (!advertised || !validSetupBar(advertised, span)) return unavailable("GAP", last);
  const events: SetupEvent[] = [{ ...start, closes: [checkedClose(origin)] }];
  const long = track.scenario.direction === "ABOVE";
  const trigger = track.scenario.trigger!;
  const invalidation = track.scenario.invalidation;
  let state: SetupState = "WATCHING";
  let confirmed: Candle | null = null;
  let latest = origin;
  const checked: [number, string][] = [];
  const triggerLevel = { price: trigger, evidenceId: track.scenario.evidenceObjectId };
  const transition = (
    bar: Candle, next: SetupState, reason: SetupEvent["reason"],
    level?: SetupEvent["level"], previous?: Candle,
  ) => {
    const closes = previous ? [checkedClose(previous), checkedClose(bar)] : [checkedClose(bar)];
    events.push({ at: bar.closeTime + 1, state: next, reason, closes, ...(level ? { level } : {}) });
    return next;
  };
  for (let i = 1; i <= track.scenario.horizonBars && track.origin + span * i <= last; i++) {
    const time = track.origin + span * i;
    const bar = candles.get(time);
    if (!bar || !validSetupBar(bar, span)) return unavailable("GAP", time);
    const previous = latest;
    latest = bar;
    checked.push([time, barKey(bar)]);
    const beyond = long ? bar.close > trigger : bar.close < trigger;
    if (invalidation != null && (long ? bar.close <= invalidation : bar.close >= invalidation)) {
      state = transition(bar, "INVALIDATED", "OPPOSITE_LEVEL",
        { price: invalidation, evidenceId: track.scenario.opposingEvidenceObjectId });
      break;
    }
    if (!confirmed && i < track.scenario.horizonBars) {
      if (state === "CONFIRMING" && beyond) {
        confirmed = bar;
        state = transition(bar, "CONFIRMED", "TWO_CLOSES", triggerLevel, previous);
      } else if (beyond) {
        state = transition(bar, "CONFIRMING", "FIRST_CLOSE", triggerLevel);
      } else if (state === "CONFIRMING") {
        state = transition(bar, "WATCHING", "BREAK_FAILED", triggerLevel);
      }
    }
    if (i === track.scenario.horizonBars) state = transition(bar, "EXPIRED", "HORIZON");
  }
  return { state, events, confirmed, evidenceIssue: null, issueAt: null, lastChecked: checkedClose(latest), checked };
}

/** Retain verified closes so a later response cannot rewrite a prior check. */
export function advanceChartSetup(track: TrackedChartSetup, context: ChartSetupContext, ready: boolean) {
  const evaluation = evaluateChartSetup(track, context, ready);
  return { snapshot: context, evaluation, track: evaluation.checked.length > (track.checked?.length ?? 0)
    ? { ...track, checked: evaluation.checked, previousCheckedClose: track.checked?.at(-1)?.[0] ?? track.origin }
    : track };
}

export type ChartSetupReview = ReturnType<typeof advanceChartSetup>;

export function chartSetupPlan(track: TrackedChartSetup, evaluation: Evaluation) {
  if (evaluation.state !== "CONFIRMED" || !evaluation.confirmed || track.scenario.invalidation == null) return null;
  const closed = evaluation.confirmed;
  const trigger = track.scenario.trigger!;
  const long = track.scenario.direction === "ABOVE";
  const entry = [Math.min(trigger, closed.close), Math.max(trigger, closed.close)] as const;
  const worst = entry[long ? 1 : 0];
  const stop = track.scenario.invalidation;
  const risk = Math.abs(worst - stop);
  if (!(risk > 0 && (long ? stop < entry[0] : stop > entry[1]))) return null;
  const targets = [...new Map(track.targets.filter(target => long ? target.price > worst : target.price < worst)
    .sort((a, b) => Math.abs(a.price - worst) - Math.abs(b.price - worst))
    .map(target => [target.price, target.evidenceId] as const)).entries()].slice(0, 3)
    .map(([price, evidenceId]) => ({ price, evidenceId, rewardRisk: Math.abs(price - worst) / risk }));
  return { entry, worst, stop, risk, stopPct: risk / worst * 100, targets };
}

export function cockpitTimeframe(rows: readonly Candle[], interval: AutoChartInterval, asOf: number) {
  const result = analyzeAutoChart(rows, interval, asOf);
  return result.status === "READY" && result.lastCloseTime != null &&
    result.lastCloseTime + AUTO_CHART_INTERVALS[interval] > asOf - 5_000
    ? { direction: result.direction, close: result.lastCloseTime + 1, support: result.supports[0]?.price ?? null,
        resistance: result.resistances[0]?.price ?? null, atr: result.atr14, rsi: result.rsi14 }
    : null;
}

/** Observed price excursion from the confirmation close, on subsequent settled bars. */
export function chartSetupExcursion(track: TrackedChartSetup, evaluation: Evaluation, context: ChartContext) {
  const confirmation = evaluation.confirmed;
  if (!confirmation || evaluation.evidenceIssue || context.symbol !== track.symbol ||
      context.interval !== track.interval || context.replaying) return null;
  const span = AUTO_CHART_INTERVALS[track.interval];
  const finalEvent = evaluation.events.at(-1);
  const terminal = finalEvent?.state === "INVALIDATED" || finalEvent?.state === "EXPIRED";
  const end = Math.min(context.asOf - 1, context.result.lastCloseTime ?? 0,
    terminal ? finalEvent.at - 1 : track.origin + track.scenario.horizonBars * span);
  const bars = new Map(context.result.rows.map(bar => [bar.closeTime, bar]));
  let favorable = 0;
  let adverse = 0;
  let count = 0;
  const long = track.scenario.direction === "ABOVE";
  const base = confirmation.close;
  if (!(base > 0 && Number.isFinite(base))) return null;
  for (let closeTime = confirmation.closeTime + span; closeTime <= end; closeTime += span) {
    const bar = bars.get(closeTime);
    if (!bar || !Number.isFinite(bar.high) || !Number.isFinite(bar.low)) return null;
    favorable = Math.max(favorable, 100 * (long ? bar.high - base : base - bar.low) / base);
    adverse = Math.max(adverse, 100 * (long ? base - bar.low : bar.high - base) / base);
    count++;
  }
  return count ? { bars: count, favorable, adverse, terminal } : null;
}
