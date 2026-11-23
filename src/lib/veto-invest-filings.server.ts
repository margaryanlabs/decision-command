import "@tanstack/react-start/server-only";
import { annualStatements, SEC_COMPANIES } from "../domain/veto-invest-filings";
import { readSecText, secUserAgent } from "./veto-charts-sec-source.server";

const MAX_BYTES = 12_000_000;
const TTL_MS = 3_600_000;
const requestCache = new Map<number, { expires: number; data: Promise<ReturnType<typeof annualStatements>> }>();

export async function secAnnualResearch(symbol: string) {
  const issuer = SEC_COMPANIES.find(company => company.symbol === symbol);
  if (!issuer) return { ok: false as const, code: "INVEST_ISSUER_UNSUPPORTED" };
  const userAgent = secUserAgent();
  if (!userAgent) {
    return { ok: false as const, code: "SEC_ACCESS_NOT_CONFIGURED" };
  }
  const sourceUrl = `https://data.sec.gov/api/xbrl/companyfacts/CIK${String(issuer.cik).padStart(10, "0")}.json`;
  const now = Date.now();
  let current = requestCache.get(issuer.cik);
  if (!current || current.expires <= now) {
    const data = readSecText(sourceUrl, userAgent, "application/json", MAX_BYTES).then(content => {
      if (content === null) throw new Error("SEC_SOURCE_UNAVAILABLE");
      const asOf = new Date(now).toISOString().slice(0, 10);
      const statements = annualStatements(JSON.parse(content), issuer.cik, asOf);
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
