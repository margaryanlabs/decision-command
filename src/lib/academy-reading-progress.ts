/**
 * Device-local reader state only. No accounts, telemetry, or server writes.
 * Values are monotonic per chapter: reopening a chapter must not erase what
 * was already read. Completion is explicitly chosen by the reader.
 */
export type ReaderLocale = "ru" | "en" | "hy";
export type ReaderStorage = Pick<Storage, "getItem" | "setItem">;
const LEGACY_PROGRESS_PREFIX = "veto-academy-progress-v3-";
const COMPLETED_PREFIX = "veto-academy-read-v1-";

export function clampReaderPercent(value: unknown): number {
  const number = typeof value === "string" && value.trim() === "" ? NaN : Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(100, Math.round(number)));
}

export function getReaderProgress(store: ReaderStorage, locale: ReaderLocale, chapterId: string): number {
  try {
    return clampReaderPercent(store.getItem(LEGACY_PROGRESS_PREFIX + locale + "-" + chapterId));
  } catch {
    return 0;
  }
}

export function setReaderProgress(store: ReaderStorage, locale: ReaderLocale, chapterId: string, value: number): number {
  const next = Math.max(getReaderProgress(store, locale, chapterId), clampReaderPercent(value));
  try {
    store.setItem(LEGACY_PROGRESS_PREFIX + locale + "-" + chapterId, String(next));
  } catch { /* Private browsing may disallow writes. */ }
  return next;
}

export function getCompletedChapters(store: ReaderStorage, locale: ReaderLocale): string[] {
  try {
    const decoded: unknown = JSON.parse(store.getItem(COMPLETED_PREFIX + locale) ?? "[]");
    if (!Array.isArray(decoded)) return [];
    return [...new Set(decoded.filter(
      (value): value is string => typeof value === "string" && /^(0[1-9]|[12][0-9]|3[0-3]|3[45]|00)$/.test(value)
    ))];
  } catch {
    return [];
  }
}

export function setCompletedChapters(store: ReaderStorage, locale: ReaderLocale, chapters: readonly string[]): string[] {
  const safe = [...new Set(chapters.filter(value => /^(00|0[1-9]|[12][0-9]|3[0-5])$/.test(value)))];
  try {
    store.setItem(COMPLETED_PREFIX + locale, JSON.stringify(safe));
    for (const id of safe) setReaderProgress(store, locale, id, 100);
  } catch { /* Completion still works for this page session. */ }
  return safe;
}
