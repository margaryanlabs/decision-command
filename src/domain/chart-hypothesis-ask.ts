import { evaluateChartSetup, type TrackedChartSetup } from "./chart-decision-cockpit.ts";
import { chartContextKey, type ChartContext } from "./chart-intelligence.ts";
import type { EvidenceReply } from "./chart-analyst-tools.ts";

export const chartHypothesisQuestion = (ru: boolean) =>
  ru ? "Моя гипотеза ещё в силе?" : "Is my hypothesis still valid?";

export function isChartHypothesisQuestion(question: string) {
  return /(?:гипотез[аыу]|сценари[йя]).*(?:в силе|ещ[ёе] действу|уже отмен[её]н)|(?:в силе|действует ли).*(?:гипотез[аыу]|сценари[йя])/iu.test(question) ||
    /\b(?:hypothesis|scenario|setup)\b.*\b(?:still (?:valid|active|in play)|invalidated|expired)\b/iu.test(question);
}

type HypothesisScope = { sliceKey: string; owner: string | null };
export type ChartHypothesisAsk = HypothesisScope & { track: TrackedChartSetup };

export function isCurrentChartHypothesisAsk(
  ask: ChartHypothesisAsk | null,
  scope: HypothesisScope,
  liveAsk: boolean,
): ask is ChartHypothesisAsk {
  return liveAsk && ask !== null && ask.sliceKey === scope.sliceKey && ask.owner === scope.owner;
}

export function chartHypothesisReply(
  context: ChartContext,
  track: TrackedChartSetup | null,
  ready: boolean,
  ru: boolean,
): EvidenceReply {
  const tr = (en: string, local: string) => ru ? local : en;
  const base: EvidenceReply = {
    contextKey: chartContextKey(context),
    snapshot: { symbol: context.symbol, interval: context.interval, asOf: context.asOf, status: context.result.status },
    action: null,
    tool: "get_scenarios",
    conclusion: tr("Open a tracked observation in Decision Cockpit and select Check in Ask VETO.",
      "Откройте наблюдение в Decision Cockpit и нажмите «Проверить в Ask VETO»."),
    evidence: [],
    evidenceIds: [],
    limitations: tr("A check of closed candles for this observation. Trade execution is separate.",
      "Проверка наблюдения по закрытым свечам. Допуск к сделке проверяется отдельно."),
  };
  if (context.replaying)
    return { ...base, conclusion: tr("Live observations can be checked on the live chart.",
      "Наблюдения за текущим рынком проверяются на живом графике.") };
  if (!track) return base;

  const review = evaluateChartSetup(track, context, ready);
  const utc = (time: number) => new Date(time + 1).toISOString();
  if (review.state === "DATA_UNAVAILABLE") {
    const reasons = {
      GAP: tr("A required closed candle is missing or incomplete.", "Не хватает корректной закрытой свечи."),
      REVISED: tr("The source revised a previously checked candle.", "Источник изменил ранее проверенную свечу."),
      SOURCE: tr("A verified market snapshot is unavailable for this observation.", "Проверенный срез для этого наблюдения недоступен."),
    };
    return {
      ...base,
      conclusion: tr("The hypothesis verdict is on hold.", "Вывод по гипотезе приостановлен."),
      evidence: [
        reasons[review.evidenceIssue ?? "SOURCE"],
        ...(review.issueAt === null ? [] : [tr("Candle requiring recheck", "Свеча для перепроверки") + " · " + utc(review.issueAt)]),
      ],
    };
  }

  const long = track.scenario.direction === "ABOVE";
  const { trigger, invalidation, horizonBars } = track.scenario;
  const conclusions = {
    WATCHING: tr("The hypothesis is under observation and still awaiting confirmation.", "Гипотеза под наблюдением. Условие ещё не подтверждено."),
    CONFIRMING: tr("One close passed the threshold. A second consecutive close is needed.", "Одно закрытие прошло порог. Нужно ещё одно закрытие подряд."),
    CONFIRMED: tr("The hypothesis is confirmed at this cutoff.", "Гипотеза подтверждена на момент проверки."),
    INVALIDATED: tr("A closed candle invalidated the hypothesis.", "Гипотеза отменена закрытием свечи."),
    EXPIRED: tr("The observation window has ended.", "Горизонт наблюдения истёк."),
  };
  const evidence = [
    tr("Observation", "Наблюдение") + " · " + track.source + " · " + utc(track.origin),
    tr("Confirmation requires two closes", "Для подтверждения нужны два закрытия") + " · " + (long ? ">" : "<") + " " + trigger,
    invalidation === null
      ? tr("An invalidation threshold was unavailable at observation start.", "Порог отмены при начале наблюдения не был установлен.")
      : tr("Invalidation on a close", "Отмена по закрытию") + " · " + (long ? "≤" : "≥") + " " + invalidation,
    tr("Observation horizon", "Горизонт наблюдения") + " · " + horizonBars + " " + tr("candles", "свечей"),
  ];
  const evidenceIds = new Set<string>();
  const labels = {
    FIRST_CLOSE: tr("First qualifying close", "Первое закрытие за порогом"),
    BREAK_FAILED: tr("Close back through the threshold", "Возврат за порог"),
    TWO_CLOSES: tr("Confirmation closes", "Закрытия подтверждения"),
    OPPOSITE_LEVEL: tr("Invalidating close", "Закрытие отмены"),
    HORIZON: tr("Final close in the window", "Последнее закрытие в горизонте"),
  };
  const proof = review.events.filter(event => event.reason === "TWO_CLOSES").slice(-1);
  const latest = review.events.at(-1);
  if (latest && latest.reason !== "ORIGIN" && latest !== proof[0]) proof.push(latest);
  for (const event of proof) {
    if (event.reason === "ORIGIN" || !event.closes) continue;
    const closes = event.closes.map(candle => utc(candle.closeTime) + " · " + candle.close);
    evidence.push(labels[event.reason] + " · " + closes.join(" / "));
    const level = event.level;
    if (level?.evidenceId && context.objects.some(object => object.id === level.evidenceId &&
      object.price === level.price && object.symbol === track.symbol && object.interval === track.interval &&
      object.source === track.source && object.asOf === context.asOf)) evidenceIds.add(level.evidenceId);
  }
  if (review.lastChecked) {
    evidence.push(tr("Checked through close", "Проверено по закрытию") + " · " +
      utc(review.lastChecked.closeTime) + " · " + review.lastChecked.close);
  }
  return { ...base, conclusion: conclusions[review.state], evidence, evidenceIds: [...evidenceIds] };
}
