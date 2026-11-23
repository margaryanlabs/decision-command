import "@tanstack/react-start/server-only";
import { annualStatements, SEC_COMPANIES } from "../domain/veto-invest-filings";

const MAX_BYTES = 12_000_000;
const TTL_MS = 3_600_000;
const requestCache = new Map<number, { expires: number; data: Promise<ReturnType<typeof annualStatements>> }>();

export async function secAnnualResearch(symbol: string) {
  const issuer = SEC_COMPANIES.find(company => company.symbol === symbol);
  if (!issuer) return { ok: false as const, code: "INVEST_ISSUER_UNSUPPORTED" };
  const userAgent = process.env["VETO_CHARTS_SEC_USER_AGENT"]?.trim();
  if (!userAgent || !/\S+@\S+\.\S+/.test(userAgent)) {
    return { ok: false as const, code: "SEC_ACCESS_NOT_CONFIGURED" };
  }
  const sourceUrl = `https://data.sec.gov/api/xbrl/companyfacts/CIK${String(issuer.cik).padStart(10, "0")}.json`;
  const now = Date.now();
  let current = requestCache.get(issuer.cik);
  if (!current || current.expires <= now) {
    const data = fetch(sourceUrl, {
      headers: { Accept: "application/json", "User-Agent": userAgent },
      redirect: "error", signal: AbortSignal.timeout(9_000),
    }).then(async response => {
      if (!response.ok || !response.body || Number(response.headers.get("content-length")) > MAX_BYTES) {
        await response.body?.cancel();
        throw new Error("SEC_SOURCE_UNAVAILABLE");
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8", { fatal: true });
      let bytes = 0;
      let content = "";
      try {
        for (;;) {
          const chunk = await reader.read();
          if (chunk.done) break;
          bytes += chunk.value.length;
          if (bytes > MAX_BYTES) throw new Error("SEC_PAYLOAD_OVERSIZED");
          content += decoder.decode(chunk.value, { stream: true });
        }
      } catch (error) {
        await reader.cancel().catch(() => undefined);
        throw error;
      } finally {
        reader.releaseLock();
      }
      const asOf = new Date(now).toISOString().slice(0, 10);
      const statements = annualStatements(JSON.parse(content + decoder.decode()), issuer.cik, asOf);
      if (!statements.length) throw new Error("SEC_ANNUAL_STATEMENTS_UNAVAILABLE");
      return statements;
    });
    current = { expires: now + TTL_MS, data };
    requestCache.set(issuer.cik, current);
  }
  try {
    return { ok: true as const, issuer, sourceUrl, statements: await current.data };
  } catch {
    // Keep a short failure cooldown to protect SEC's fair-access limits.
    current.expires = Math.min(current.expires, now + 30_000);
    return { ok: false as const, code: "SEC_SOURCE_UNAVAILABLE" };
  }
}
