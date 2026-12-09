import type { ChartContext, ChartIntelligenceObject } from "./chart-intelligence.ts";
import { chartSliceKey } from "./chart-intelligence.ts";
import type { ScenarioResearch } from "./chart-scenario-research.ts";
import { buildScenarioResearch } from "./chart-scenario-research.ts";

/** A source-bound presentation over an existing conditional hypothesis.
 * Never infer future candles, create trade orders, or present display priority
 * as a probability of success. */
export type V96ScenarioExplanation = {
  status: "SOURCE_BACKED" | "UNAVAILABLE";
  condition: string;
  confirmation: string;
  invalidation: string;
  evidence: Array<Pick<ChartIntelligenceObject, "id" | "kind" | "price" | "confirmedAt" | "source">>;
  horizon: string;
  provenance: string;
  limitations: string;
  watchMeaning: string;
  probability: null;
  historicalPerformance: null;
};

function unavailable(ru: boolean): V96ScenarioExplanation {
  return {
    status: "UNAVAILABLE",
    condition: ru ? "Условие невозможно проверить на этом срезе." : "Condition cannot be verified in this slice.",
    confirmation: ru ? "Подтверждение отсутствует" : "Confirmation unavailable",
    invalidation: ru ? "Граница отмены не проверена" : "Invalidation boundary unverified",
    evidence: [],
    horizon: ru ? "Срок проверки недоступен" : "Review horizon unavailable",
    provenance: "UNAVAILABLE",
    limitations: ru
      ? "Не создаём уровни, вероятности или результаты из отсутствующих либо будущих свечей."
      : "No levels, probabilities or outcomes are constructed from missing or future candles.",
    watchMeaning: ru ? "Наблюдение не готово" : "Watch not available",
    probability: null,
    historicalPerformance: null,
  };
}

const printedPrice = (value: number, ru: boolean) =>
  new Intl.NumberFormat(ru ? "ru-RU" : "en-US", { maximumFractionDigits: 6 }).format(value);

const trusted = (object: ChartIntelligenceObject, context: ChartContext, closeTimes: Set<number>) =>
  object.symbol === context.symbol &&
  object.interval === context.interval &&
  object.source === "Hyperliquid/candleSnapshot" &&
  (object.kind === "support_zone" || object.kind === "resistance_zone") &&
  (object.state === "ACTIVE" || object.state === "CONFIRMED") &&
  Number.isFinite(object.price) && object.price > 0 &&
  Number.isFinite(object.asOf) && object.asOf <= context.asOf &&
  Number.isFinite(object.confirmedAt) && object.confirmedAt <= context.asOf &&
  object.anchors.length > 0 &&
  object.anchors.every(anchor =>
    Number.isFinite(anchor.price) && anchor.price > 0 &&
    Number.isFinite(anchor.time) && closeTimes.has(anchor.time) &&
    Number.isFinite(anchor.confirmedAt) && closeTimes.has(anchor.confirmedAt) &&
    anchor.confirmedAt >= anchor.time && anchor.confirmedAt <= context.asOf
  ) &&
  object.candleRefs.every(time => closeTimes.has(time));

/** Returns an explanation only if the supplied scenario still matches the
 * authoritative generator AND every referenced boundary is source-verified. */
export function explainV96Scenario(
  item: ScenarioResearch,
  context: ChartContext,
  ru: boolean,
): V96ScenarioExplanation {
  const missing = unavailable(ru);
  if (context.result.status !== "READY" ||
      !Number.isFinite(context.asOf) ||
      !Number.isFinite(context.result.lastCloseTime) ||
      context.result.lastCloseTime == null ||
      context.result.lastCloseTime > context.asOf ||
      item.state !== "CONDITIONAL" ||
      item.horizonBars !== 12 ||
      item.probability !== null || item.historicalPerformance !== null ||
      item.method !== "veto-scenario-research/11.0" ||
      (item.direction !== "bullish" && item.direction !== "bearish" && item.direction !== "neutral"))
    return missing;

  // A UI caller must not substitute a similarly named hypothesis from another
  // symbol, interval, repaired OHLCV revision, or Replay cursor.
  const exact = buildScenarioResearch(context).find(record => record.direction === item.direction);
  if (!exact || exact.state !== "CONDITIONAL" ||
      exact.scenario?.id !== item.scenario?.id ||
      exact.scenario?.contextKey !== item.scenario?.contextKey ||
      exact.lower !== item.lower || exact.upper !== item.upper ||
      exact.scheduledReviewAt !== item.scheduledReviewAt ||
      exact.evidenceIds.length !== item.evidenceIds.length ||
      exact.evidenceIds.some((id, index) => id !== item.evidenceIds[index]))
    return missing;

  // A caller must not remove or substitute an opposing boundary while retaining
  // the same scenario ID. Compare every authoritative scenario field before
  // constructing a source-backed explanation.
  const candidate = item.scenario;
  const authoritative = exact.scenario;
  const scenarioFields = ["id","category","direction","trigger","confirmation","invalidation",
    "horizonBars","createdAt","source","algorithmVersion","state","evidenceObjectId",
    "opposingEvidenceObjectId","contextKey","historicalOutcome"] as const;
  if (candidate && (!authoritative || scenarioFields.some(field => candidate[field] !== authoritative[field])))
    return missing;

  if (item.scenario && (item.scenario.contextKey !== chartSliceKey(context) ||
      item.scenario.state !== "CONDITIONAL" ||
      item.scenario.source !== "RECONSTRUCTED_CANDLE_SLICE" ||
      item.scenario.confirmation !== "TWO_FUTURE_CONSECUTIVE_CLOSES" ||
      item.scenario.horizonBars !== 12 ||
      item.scenario.historicalOutcome !== null ||
      item.scenario.createdAt !== context.asOf))
    return missing;

  if (!item.evidenceIds.length || new Set(item.evidenceIds).size !== item.evidenceIds.length)
    return missing;
  const closeTimes = new Set(context.result.rows.map(bar => bar.closeTime));
  const evidence = item.evidenceIds.map(id => context.objects.find(object => object.id === id));
  if (evidence.some(object => !object || !trusted(object, context, closeTimes)))
    return missing;
  const verified = evidence as ChartIntelligenceObject[];
  const p = (n: number) => printedPrice(n, ru);
  const scenario = item.scenario;

  if (item.direction === "neutral") {
    if (scenario !== null || item.lower == null || item.upper == null ||
        !Number.isFinite(item.lower) || !Number.isFinite(item.upper) ||
        item.lower >= item.upper || verified.length !== 2 ||
        !verified.some(object => object.kind === "support_zone" && object.price === item.lower) ||
        !verified.some(object => object.kind === "resistance_zone" && object.price === item.upper))
      return missing;
  } else {
    if (!scenario || scenario.trigger == null ||
        !Number.isFinite(scenario.trigger) || scenario.trigger <= 0 ||
        scenario.direction !== (item.direction === "bullish" ? "ABOVE" : "BELOW") ||
        !verified.some(object => object.id === scenario.evidenceObjectId &&
          object.price === scenario.trigger &&
          object.kind === (scenario.direction === "ABOVE" ? "resistance_zone" : "support_zone")))
      return missing;
    const opponent = scenario.opposingEvidenceObjectId;
    if (opponent !== null &&
        !verified.some(object => object.id === opponent && object.price === scenario.invalidation))
      return missing;
    if (opponent === null && scenario.invalidation !== null) return missing;
  }

  const neutral = item.direction === "neutral";
  const above = scenario?.direction === "ABOVE";
  const trigger = scenario?.trigger;
  const condition = neutral
    ? ru
      ? `Только если все следующие 12 закрытых свечей останутся строго между ${p(item.lower!)} и ${p(item.upper!)}.`
      : `Only if all next 12 closed candles remain strictly between ${p(item.lower!)} and ${p(item.upper!)}.`
    : ru
      ? `Гипотеза ${above ? "выхода вверх" : "выхода вниз"} за наблюдаемую границу ${p(trigger!)}.`
      : `A conditional ${above ? "upside" : "downside"} break of the observed ${p(trigger!)} boundary.`;
  const confirmation = neutral
    ? ru
      ? "Проверка только после 12 будущих закрытых свечей. Сейчас подтверждённого исхода нет."
      : "Evaluate only after 12 future closed bars. No outcome is confirmed now."
    : ru
      ? `Требуются два последовательных будущих закрытия ${above ? "выше" : "ниже"} ${p(trigger!)}. До этого активации нет.`
      : `Requires two consecutive future closes ${above ? "above" : "below"} ${p(trigger!)}. Not activated yet.`;
  const invalidation = neutral
    ? ru
      ? `Любое закрытие на границе или вне диапазона ${p(item.lower!)}–${p(item.upper!)} отменяет условие консолидации.`
      : `Any close on or outside ${p(item.lower!)}–${p(item.upper!)} invalidates the consolidation condition.`
    : scenario?.invalidation == null
      ? ru
        ? "Противоположная подтверждённая зона отсутствует: числовая граница отмены недоступна."
        : "Opposing confirmed zone is absent: numerical invalidation boundary unavailable."
      : ru
        ? `Гипотеза отменяется при закрытии ${above ? "на уровне или ниже" : "на уровне или выше"} ${p(scenario.invalidation)}; эта граница взята из противоположной подтверждённой зоны.`
        : `Invalidated by a close ${above ? "at or below" : "at or above"} ${p(scenario.invalidation)} from the opposing confirmed zone.`;

  return {
    status: "SOURCE_BACKED",
    condition,
    confirmation,
    invalidation,
    evidence: verified.map(object => ({
      id: object.id, kind: object.kind, price: object.price,
      confirmedAt: object.confirmedAt, source: object.source,
    })),
    horizon: ru
      ? `Горизонт: 12 свечей · ${context.interval.toUpperCase()} · условная проверка после закрытий`
      : `Horizon: 12 bars · ${context.interval.toUpperCase()} · conditional close-based check`,
    provenance: item.method + " / " + (scenario?.algorithmVersion ?? "range-from-verified-zones"),
    limitations: ru
      ? "Вероятность, цели, доходность и результаты прошлых прогнозов не рассчитаны. Реконструкция текущего среза не является ранее опубликованным прогнозом или торговым сигналом."
      : "Probability, targets, returns and past-forecast performance are unavailable. Current-slice reconstruction is neither a previously issued forecast nor a trade signal.",
    watchMeaning: context.replaying
      ? ru ? "Исторический Replay: запуск нового Watch недоступен." : "Historical Replay: starting a new Watch is disabled."
      : ru ? "Watch следит за будущими закрытиями только после отдельного подтверждения." : "Watch follows future closes only after explicit confirmation.",
    probability: null,
    historicalPerformance: null,
  };
}
