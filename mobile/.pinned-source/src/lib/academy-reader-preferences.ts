/**
 * Local-only reading preferences and chapter bookmarks for the public Academy.
 * No identity assumptions, server writes, or analytics. Any damaged storage is
 * ignored rather than taking down the reader.
 */
export type ReadingTheme = "night" | "paper";
export type ReadingScale = "regular" | "large" | "extra";
export type ReadingMeasure = "focused" | "wide";
export type ReadingPreferences = {
  theme: ReadingTheme;
  scale: ReadingScale;
  measure: ReadingMeasure;
};
type ReaderStore = Pick<Storage, "getItem" | "setItem">;
export const READER_PREFERENCES_KEY = "veto-academy-reader-preferences-v1";
export const READER_BOOKMARKS_KEY = "veto-academy-bookmarks-v1";
export const DEFAULT_READING_PREFERENCES: ReadingPreferences = {
  theme: "night", scale: "regular", measure: "focused",
};
export function isAcademyChapterId(value: unknown): value is string {
  return typeof value === "string" && /^(00|0[1-9]|[12][0-9]|3[0-5])$/.test(value);
}
export function getReadingPreferences(store: ReaderStore): ReadingPreferences {
  try {
    const raw: unknown = JSON.parse(store.getItem(READER_PREFERENCES_KEY) ?? "null");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...DEFAULT_READING_PREFERENCES };
    const value = raw as Partial<ReadingPreferences>;
    return {
      theme: value.theme === "paper" ? "paper" : "night",
      scale: value.scale === "large" || value.scale === "extra" ? value.scale : "regular",
      measure: value.measure === "wide" ? "wide" : "focused",
    };
  } catch {
    return { ...DEFAULT_READING_PREFERENCES };
  }
}
export function saveReadingPreferences(store: ReaderStore, value: ReadingPreferences): ReadingPreferences {
  const safe: ReadingPreferences = {
    theme: value.theme === "paper" ? "paper" : "night",
    scale: value.scale === "large" || value.scale === "extra" ? value.scale : "regular",
    measure: value.measure === "wide" ? "wide" : "focused",
  };
  try { store.setItem(READER_PREFERENCES_KEY, JSON.stringify(safe)); }
  catch { /* Private mode or quota: keep the current session functional. */ }
  return safe;
}
export function getBookmarkedChapters(store: ReaderStore): string[] {
  try {
    const parsed: unknown = JSON.parse(store.getItem(READER_BOOKMARKS_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter(isAcademyChapterId))].sort();
  } catch {
    return [];
  }
}
export function toggleBookmarkedChapter(store: ReaderStore, id: string): string[] {
  const current = getBookmarkedChapters(store);
  if (!isAcademyChapterId(id)) return current;
  const next = current.includes(id) ? current.filter(x => x !== id) : [...current,id].sort();
  try { store.setItem(READER_BOOKMARKS_KEY, JSON.stringify(next)); }
  catch { /* Device-only and best effort. */ }
  return next;
}
