import type { ChartIntelligenceObject } from "./chart-intelligence.ts";

/**
 * V95 evidence-first rationale: this is a VIEW over already-confirmed objects.
 * It never mutates candles, infers unobserved prices, turns display salience
 * into confidence/probability, or labels a SHIFT? candidate as a reversal.
 */
export type V95ObjectRationale = {
  availability: "OK" | "UNAVAILABLE";
  why: string;
  confirmation: string;
  evidence: string[];
  uncertainty: string;
  source: string;
  state: ChartIntelligenceObject["state"] | "UNAVAILABLE";
};

const noEvidence = (ru: boolean): V95ObjectRationale => ({
  availability: "UNAVAILABLE",
  why: ru
    ? "Объяснение недоступно: для выбранного среза нет подтверждённого объекта."
    : "Explanation unavailable: no verified object is available in this chart slice.",
  confirmation: ru ? "Подтверждение не проверено" : "Confirmation unverified",
  evidence: [],
  uncertainty: ru
    ? "Нельзя восстанавливать отсутствующие свечи, опоры или прошлые сигналы."
    : "Missing candles, anchors or previously issued signals cannot be reconstructed.",
  source: "UNAVAILABLE",
  state: "UNAVAILABLE",
});

export function explainV95ChartObject(
  object: ChartIntelligenceObject | null | undefined,
  slice: { asOf: number; status: string; symbol: string; interval: string },
  ru: boolean,
): V95ObjectRationale {
  if (
    !object || slice.status !== "READY" ||
    object.symbol !== slice.symbol || object.interval !== slice.interval ||
    !Number.isFinite(slice.asOf) ||
    !Number.isFinite(object.asOf) || object.asOf > slice.asOf ||
    !Number.isFinite(object.confirmedAt) || object.confirmedAt > slice.asOf ||
    !Number.isFinite(object.price) ||
    !object.anchors.length ||
    object.anchors.some(anchor =>
      !Number.isFinite(anchor.time) || !Number.isFinite(anchor.price) ||
      !Number.isFinite(anchor.confirmedAt) ||
      anchor.confirmedAt > slice.asOf || anchor.time > slice.asOf ||
      anchor.confirmedAt < anchor.time
    )
  ) return noEvidence(ru);

  const count = object.anchors.length;
  const time = new Date(object.confirmedAt).toISOString().slice(0, 16).replace("T", " ") + " UTC";
  const evidence = [
    ru ? `Проверенных опор: ${count}` : `Verified anchors: ${count}`,
    ru ? `Известно не раньше: ${time}` : `Known no earlier than: ${time}`,
    ru ? `Источник: ${object.source}` : `Source: ${object.source}`,
    ru ? `Метод: ${object.algorithm} (${object.algorithmVersion})`
       : `Method: ${object.algorithm} (${object.algorithmVersion})`,
  ];
  const why =
    object.kind === "trendline"
      ? ru
        ? "Линия проведена через подтверждённые swing-опоры; её продолжение — геометрическая проекция, не прогноз цены."
        : "The line connects confirmed swing anchors; the extension is geometry, not a price forecast."
      : object.kind === "support_zone" || object.kind === "resistance_zone"
        ? ru
          ? "Зона построена из членов кластера подтверждённых экстремумов. Кластер может измениться на следующем срезе."
          : "The zone derives from a cluster of confirmed pivots. Membership can change in the next slice."
        : object.kind === "structure_event"
          ? object.state === "CANDIDATE"
            ? ru
              ? "Зафиксировано закрытие за ранее подтверждённым swing против прежнего направления. SHIFT? остаётся кандидатом, не разворотом."
              : "A close beyond a previously confirmed swing opposes the prior direction. SHIFT? is a candidate, not a reversal."
            : ru
              ? "BOS: наблюдалось закрытие за ранее подтверждённым swing. Это факт прошлого, а не сигнал продолжения."
              : "BOS: an observed close beyond a previously confirmed swing. This is historical evidence, not a continuation signal."
          : object.kind === "fibonacci"
            ? ru
              ? "Уровни Fibonacci получены из двух подтверждённых разнонаправленных swing, а не из будущей траектории."
              : "Fibonacci levels derive from two confirmed alternating swings, not a future trajectory."
            : ru
              ? "Локальный swing подтверждён закрытыми свечами справа от экстремума, а не в момент появления экстремума."
              : "The local swing was confirmed by closed bars to the right, not at the time the extreme appeared.";
  const confirmation = object.state === "BROKEN"
    ? ru ? "Статус: нарушен по правилам движка" : "State: broken under engine rules"
    : object.state === "CANDIDATE"
      ? ru ? "Статус: кандидат, не подтверждённый разворот" : "State: candidate, not a confirmed reversal"
      : object.state === "CONFIRMED"
        ? ru ? "Статус: исторически подтверждён" : "State: historically confirmed"
        : ru ? "Статус: активен на текущем срезе" : "State: active in this slice";
  return {
    availability: "OK", why, confirmation, evidence,
    uncertainty: ru
      ? "Важность отображения не является вероятностью исхода. OHLCV не подтверждает глубину стакана, будущую прибыль или исполнение сделки."
      : "Display salience is not an outcome probability. OHLCV does not prove order-book depth, future profit or execution.",
    source: object.source,
    state: object.state,
  };
}
