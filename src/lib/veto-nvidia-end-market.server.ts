import "@tanstack/react-start/server-only";
import { createHash } from "node:crypto";
import {
  NVIDIA_10Q_MAX_AGE_MS, NVIDIA_10Q_MAX_BYTES, parseNvidiaEndMarkets, selectNvidia10Q,
  type NvidiaEndMarketEvidence,
} from "../domain/veto-nvidia-end-market";
import {
  nvidiaCfoExhibitUrl, parseNvidiaMarginReconciliation, selectNvidiaEarnings8K,
  type NvidiaMarginEvidence, type NvidiaMarginQuarter,
} from "../domain/veto-nvidia-margin-reconciliation";
import { readSecText } from "./veto-charts-sec-source.server";

const SUBMISSIONS = "https://data.sec.gov/submissions/CIK0001045810.json";
type FilingEvidence = { endMarkets: NvidiaEndMarketEvidence | null; margin: NvidiaMarginEvidence | null };
let cached: {
  key: string;
  until: number;
  pending: boolean;
  result: Promise<FilingEvidence | null>;
} | null = null;

export async function readNvidiaFilingEvidence(
  quarter: NvidiaMarginQuarter,
  userAgent: string,
  reviewId: string,
  stillAllowed: () => boolean,
) {
  if (!stillAllowed()) return null;
  const now = Date.now();
  const key = JSON.stringify([
    reviewId, quarter.accession, quarter.end, quarter.filed, quarter.revenueUsd, quarter.grossProfitUsd,
  ]);
  if (cached?.pending || (cached?.key === key && cached.until > now)) {
    const evidence = cached.key === key ? await cached.result : null;
    return stillAllowed() ? evidence : null;
  }

  const result = (async () => {
    const deadline = AbortSignal.timeout(5_000);
    const submissions = await readSecText(SUBMISSIONS, userAgent, "application/json", NVIDIA_10Q_MAX_BYTES, deadline);
    if (!submissions || !stillAllowed()) return null;
    const metadata: unknown = JSON.parse(submissions);
    const filing = selectNvidia10Q(metadata, quarter, Date.now());
    if (!filing) return null;
    async function captureDocument(sourceUrl: string, acceptedMs: number) {
      if (!stillAllowed()) return null;
      const html = await readSecText(sourceUrl, userAgent, "text/html", NVIDIA_10Q_MAX_BYTES, deadline);
      const captureMs = Date.now();
      if (!html || !stillAllowed() || captureMs < acceptedMs) return null;
      const rawSha256 = createHash("sha256").update(html, "utf8").digest("hex");
      const receiptId = createHash("sha256").update(JSON.stringify([
        "nvda-filing-receipt-v1", sourceUrl, acceptedMs, captureMs, rawSha256,
      ])).digest("hex");
      return { html, provenance: { sourceUrl, acceptedMs, captureMs, rawSha256, receiptId } };
    }
    const endMarketRead = captureDocument(filing.sourceUrl, filing.acceptedMs).then(doc => {
      if (!doc) return null;
      const periods = parseNvidiaEndMarkets(doc.html, quarter);
      return periods ? { ...periods, ...doc.provenance, accession: quarter.accession, filed: quarter.filed } : null;
    }).catch(() => null);
    const marginRead = (async () => {
      if (quarter.grossProfitUsd === null || !stillAllowed()) return null;
      const release = selectNvidiaEarnings8K(metadata, quarter, Date.now());
      if (!release) return null;
      const index = await readSecText(release.indexUrl, userAgent, "text/html", NVIDIA_10Q_MAX_BYTES, deadline);
      if (!index || !stillAllowed()) return null;
      const sourceUrl = nvidiaCfoExhibitUrl(index, release.accession);
      if (!sourceUrl) return null;
      const doc = await captureDocument(sourceUrl, release.acceptedMs);
      if (!doc) return null;
      const margins = parseNvidiaMarginReconciliation(doc.html, quarter);
      return margins ? {
        ...margins, ...doc.provenance, accession: release.accession,
        quarterAccession: quarter.accession, end: quarter.end, filed: release.filed,
      } : null;
    })().catch(() => null);
    const [endMarkets, margin] = await Promise.all([endMarketRead, marginRead]);
    return endMarkets || margin ? { endMarkets, margin } : null;
  })().catch(() => null);
  const entry = { key, pending: true, until: 0, result };
  cached = entry;
  const evidence = await result;
  entry.pending = false;
  entry.until = evidence
    ? Math.min(evidence.endMarkets?.captureMs ?? Infinity, evidence.margin?.captureMs ?? Infinity) + NVIDIA_10Q_MAX_AGE_MS
    : Date.now() + 30_000;
  return stillAllowed() ? evidence : null;
}
