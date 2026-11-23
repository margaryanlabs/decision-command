import "@tanstack/react-start/server-only";
import { parseSecRegistrationIndex, recentSecWeekdays, secIndexUrl } from "../domain/veto-ipo-filings";
import { readSecText, secUserAgent } from "./veto-charts-sec-source.server";

async function collect(userAgent: string, dates: readonly string[]) {
  const loaded = await Promise.all(dates.map(async date => {
    const sourceUrl = secIndexUrl(date);
    try {
      const text = await readSecText(sourceUrl, userAgent, "text/plain", 4_000_000);
      return text === null ? { date, sourceUrl, state: "NO_INDEX" as const, rows: [] }
        : { date, sourceUrl, state: "AVAILABLE" as const, rows: parseSecRegistrationIndex(text, date) };
    } catch {
      return { date, sourceUrl, state: "UNAVAILABLE" as const, rows: [] };
    }
  }));
  const filings = loaded.flatMap(day => day.rows);
  return {
    ok: loaded.some(day => day.state === "AVAILABLE"),
    filings: filings.slice(0, 200),
    truncated: filings.length > 200,
    coverage: loaded.map(({ date, sourceUrl, state, rows }) => ({ date, sourceUrl, state, count: rows.length })),
  };
}

let cache: { key: string; expires: number; data: ReturnType<typeof collect> } | null = null;

export async function recentIpoRegistrations() {
  const userAgent = secUserAgent();
  if (!userAgent) return { ok: false as const, code: "SEC_ACCESS_NOT_CONFIGURED" };
  const dates = recentSecWeekdays();
  const key = dates.join(",");
  const now = Date.now();
  if (!cache || cache.expires <= now || cache.key !== key) {
    const current = { key, expires: now + 900_000, data: collect(userAgent, dates) };
    cache = current;
    void current.data.then(result => {
      if (!result.ok) current.expires = now + 30_000;
    });
  }
  return cache.data;
}
