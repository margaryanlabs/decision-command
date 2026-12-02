import type { EvidenceReply } from "./chart-analyst-tools";

/**
 * Questions about past *recorded* VETO forecasts use the present-day server
 * receipt archive. That archive is not a historical replay prefix: a receipt
 * (and especially its outcome) can be newer than the replay cursor.
 */
export function isRecordedChartHistoryQuestion(question: string): boolean {
  return /помн|истор.*гипот|раньш|вчера|ошиб|похож|memory|remember|previous|recorded|what did veto|past forecast/iu.test(question);
}

/**
 * Fail closed in Time Machine. A current server archive cannot be used as
 * evidence that was known at an earlier candle cursor, even if the selected
 * symbol/timeframe matches. The live workspace may query recorded receipts.
 *
 * Return null when the guard does not apply; never trigger a network request.
 */
export function guardReplayRecordedHistory(
  question: string,
  replaying: boolean,
  ru: boolean,
  baseline: EvidenceReply,
): EvidenceReply | null {
  if (!replaying || !isRecordedChartHistoryQuestion(question)) return null;
  return {
    ...baseline,
    conclusion: ru
      ? "Серверный архив нельзя проверять как доказательство этого исторического момента."
      : "The present-day server archive cannot verify this historical moment.",
    evidence: [],
    evidenceIds: [],
    action: null,
    limitations: ru
      ? "Time Machine использует только свечи, известные к курсору. Серверные записи и их исходы могли появиться позже. Вернитесь к текущему срезу для просмотра архива; это не доказательство прогноза, сделанного в прошлом."
      : "Time Machine uses only candles known by the cursor. Server receipts and outcomes may have been recorded later. Return to the current workspace to inspect the archive; it is not proof of a forecast issued in the past.",
  };
}

/**
 * Time Capsule suggestions are not general chat drafts. Their validity ends
 * when the candle-prefix revision, cursor, market or replay mode changes.
 */
export type HistoricalAskSeed = { nonce: number; question: string; sliceKey: string };

export function isHistoricalAskSeedCurrent(
  seed: HistoricalAskSeed | null,
  replaying: boolean,
  activeSliceKey: string,
): seed is HistoricalAskSeed {
  return seed !== null && replaying && seed.sliceKey === activeSliceKey;
}
