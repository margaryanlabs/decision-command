/**
 * Formative knowledge-check milestones, stored exclusively on this device.
 * Correct answers do not constitute course graduation or investment competence.
 */
export type FoundationProgressLocale = "ru" | "en" | "hy";
export type FoundationProgressStore = Pick<Storage,"getItem"|"setItem">;
export const FOUNDATION_PROGRESS_KEY = "veto-foundation-formative-v1-";
const isKnownId = (id: unknown): id is string =>
  typeof id === "string" && /^00[1-9]$/.test(id);

export function getFoundationMilestones(store: FoundationProgressStore, locale: FoundationProgressLocale): string[] {
  try {
    const value: unknown = JSON.parse(store.getItem(FOUNDATION_PROGRESS_KEY + locale) || "[]");
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter(isKnownId))].sort();
  } catch {
    return [];
  }
}

export function recordFoundationMilestone(store: FoundationProgressStore, locale: FoundationProgressLocale, id: string): string[] {
  const completed = getFoundationMilestones(store,locale);
  if (!isKnownId(id)) return completed;
  const updated = [...new Set([...completed,id])].sort();
  try { store.setItem(FOUNDATION_PROGRESS_KEY + locale, JSON.stringify(updated)); }
  catch { /* Storage unavailable; current session still has the result. */ }
  return updated;
}

export function gradeFoundationAnswer(correctIndex: number, selectedIndex: number, optionCount = 3): boolean {
  return Number.isInteger(correctIndex) && correctIndex >= 0 && correctIndex < optionCount
    && Number.isInteger(selectedIndex) && selectedIndex >= 0 && selectedIndex < optionCount
    && correctIndex === selectedIndex;
}
