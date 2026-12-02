import "@tanstack/react-start/server-only";
import { parseOfferingTimeline, type FilingIdentity, type OfferingTimeline } from "../domain/veto-ipo-lifecycle.ts";
import { readSecText, secUserAgent } from "./veto-charts-sec-source.server.ts";

const SEC_SUBMISSIONS = "https://data.sec.gov/submissions/";
const CACHE_LIMIT = 48;
const CACHE_MS = 300_000;
const FAILURE_CACHE_MS = 20_000;
const MAX_NEW_REQUESTS_PER_SECOND = 3;
const MAX_IN_FLIGHT = 4;

type Snapshot = { expires: number; payload: Promise<unknown> };
const submissions = new Map<string, Snapshot>();
let recentStarts: number[] = [];
let inFlight = 0;

function loadIssuer(cik: string, userAgent: string, sourceUrl: string): Promise<unknown> {
  const current = submissions.get(cik);
  const now = Date.now();
  if (current && current.expires > now) return current.payload;
  recentStarts = recentStarts.filter(start => now - start < 1_000);
  if (recentStarts.length >= MAX_NEW_REQUESTS_PER_SECOND || inFlight >= MAX_IN_FLIGHT)
    return Promise.reject(Error("SEC_OFFERING_BUSY"));
  recentStarts.push(now);
  inFlight++;
  submissions.delete(cik);
  if (submissions.size >= CACHE_LIMIT) {
    const oldest = submissions.keys().next().value;
    if (oldest !== undefined) submissions.delete(oldest);
  }
  const payload = readSecText(sourceUrl, userAgent, "application/json", 8_000_000).then(text => {
    if (text === null) throw Error("SEC_ISSUER_UNAVAILABLE");
    return JSON.parse(text) as unknown;
  }).finally(() => { inFlight--; });
  const entry = { expires: now + CACHE_MS, payload };
  submissions.set(cik, entry);
  void payload.catch(() => { entry.expires = Date.now() + FAILURE_CACHE_MS; });
  return payload;
}

export type OfferingResponse =
  | { ok: true; timeline: OfferingTimeline; sourceUrl: string }
  | { ok: false; code: string };

export async function offeringTimeline(identity: FilingIdentity): Promise<OfferingResponse> {
  const userAgent = secUserAgent();
  if (!userAgent) return { ok: false, code: "SEC_ACCESS_NOT_CONFIGURED" };
  const sourceUrl = SEC_SUBMISSIONS + "CIK" + identity.cik.padStart(10, "0") + ".json";
  try {
    return { ok: true, timeline: parseOfferingTimeline(await loadIssuer(identity.cik, userAgent, sourceUrl), identity), sourceUrl };
  } catch (error) {
    if (error instanceof Error && ["SEC_REGISTRATION_NOT_IN_RECENT", "SEC_REGISTRATION_NUMBER_UNAVAILABLE", "SEC_OFFERING_BUSY"].includes(error.message))
      return { ok: false, code: error.message };
    return { ok: false, code: "SEC_OFFERING_SOURCE_UNAVAILABLE" };
  }
}
