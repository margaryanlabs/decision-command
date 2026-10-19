/**
 * Curated editorial route through market thinking.
 * No ranking, recommendation, quote attribution, participant data or AI inference.
 */
export const GENESIS_GUIDED_PATH = [
  { id: "marks", chapter: "01", topic: { ru: "Риск", en: "Risk" }, note: { ru: "Сначала пойми, чем рискуешь", en: "Understand what can go wrong" } },
  { id: "livermore", chapter: "02", topic: { ru: "Терпение", en: "Patience" }, note: { ru: "Действие — не всегда преимущество", en: "Action is not always an edge" } },
  { id: "munger", chapter: "03", topic: { ru: "Суждение", en: "Judgment" }, note: { ru: "Избегай ошибок мышления", en: "Recognize cognitive traps" } },
] as const;

export type GenesisJourneyDirection = -1 | 1;
export function advanceGenesisJourney(step: number, direction: GenesisJourneyDirection): number | "complete" {
  if (!Number.isInteger(step) || step < 0 || step >= GENESIS_GUIDED_PATH.length) return 0;
  if (direction === 1 && step === GENESIS_GUIDED_PATH.length - 1) return "complete";
  return Math.max(0, Math.min(GENESIS_GUIDED_PATH.length - 1, step + direction));
}
