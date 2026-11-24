import "@tanstack/react-start/server-only";
import {reportedCommonShares,type ReportedShares} from "../domain/veto-invest-observed-inputs";
import { financialResearch, SEC_COMPANIES } from "../domain/veto-invest-filings";
import { readSecText, secUserAgent } from "./veto-charts-sec-source.server";
import {findSecIssuer, validSecTicker} from "../domain/veto-sec-issuer-directory";
import {loadSecIssuers} from "./veto-sec-issuer-directory.server";

const MAX_BYTES = 12_000_000;
const TTL_MS = 3_600_000;
const MAX_CACHED_ISSUERS = 64;
const MAX_PENDING_READS = 3;
let pendingReads = 0;
type CachedResearch = { expires: number; pending: boolean; data: Promise<{research:ReturnType<typeof financialResearch>;retrievedAt:number;reportedShares:ReportedShares|null}> };
const requestCache = new Map<number, CachedResearch>();

export async function secAnnualResearch(symbol: string) {
  if (!validSecTicker(symbol)) return { ok: false as const, code: "INVEST_ISSUER_UNSUPPORTED" };
  const userAgent = secUserAgent();
  if (!userAgent) {
    return { ok: false as const, code: "SEC_ACCESS_NOT_CONFIGURED" };
  }
  // Preserve existing verified seed issuers even during directory outages.
  // All other tickers resolve against SEC's current ticker/CIK map.
  let issuer: import("../domain/veto-sec-issuer-directory").SecIssuer | undefined = SEC_COMPANIES.find(company => company.symbol === symbol);
  if (!issuer) {
    try {
      const discovered = findSecIssuer(await loadSecIssuers(), symbol);
      if (!discovered) return {ok:false as const,code:"INVEST_ISSUER_UNSUPPORTED"};
      issuer = discovered;
    } catch {
      return {ok:false as const,code:"SEC_DIRECTORY_UNAVAILABLE"};
    }
  }
  const sourceUrl = `https://data.sec.gov/api/xbrl/companyfacts/CIK${String(issuer.cik).padStart(10, "0")}.json`;
  const now = Date.now();
  const cik = issuer.cik;
  let current = requestCache.get(cik);
  if (!current || (!current.pending && current.expires <= now)) {
    if (pendingReads >= MAX_PENDING_READS) return {ok: false as const, code: "SEC_SOURCE_BUSY"};
    requestCache.delete(cik);
    if (requestCache.size >= MAX_CACHED_ISSUERS) {
      const oldest = [...requestCache].find(([, entry]) => !entry.pending);
      if (!oldest) return {ok: false as const, code: "SEC_SOURCE_BUSY"};
      requestCache.delete(oldest[0]);
    }
    pendingReads++;
    const data: CachedResearch["data"] = readSecText(sourceUrl, userAgent, "application/json", MAX_BYTES).then(content => {
      if (content === null) throw new Error("SEC_SOURCE_UNAVAILABLE");
      const retrievedAt=Date.now();
      const asOf = new Date(retrievedAt).toISOString().slice(0, 10);
      const payload:unknown=JSON.parse(content);
      const research = financialResearch(payload, issuer.cik, asOf);
      if (!research.statements.length && !research.quarters.length) throw new Error("SEC_FINANCIAL_STATEMENTS_UNAVAILABLE");
      return {research,retrievedAt,reportedShares:reportedCommonShares(payload,cik,asOf)};
    }).finally(() => {
      pendingReads--;
      const entry = requestCache.get(cik);
      if (entry?.data === data) entry.pending = false;
    });
    current = { expires: now + TTL_MS, pending: true, data };
  }
  requestCache.delete(cik);
  requestCache.set(cik, current);
  try {
    const snapshot=await current.data;
    return { ok: true as const, issuer, sourceUrl, ...snapshot.research,retrievedAt:snapshot.retrievedAt,reportedShares:snapshot.reportedShares };
  } catch {
    // Keep a short failure cooldown to protect SEC's fair-access limits.
    current.expires = Math.min(current.expires, now + 30_000);
    return { ok: false as const, code: "SEC_SOURCE_UNAVAILABLE" };
  }
}
