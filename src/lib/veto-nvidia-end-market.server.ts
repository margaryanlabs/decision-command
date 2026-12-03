import "@tanstack/react-start/server-only";
import { createHash } from "node:crypto";
import {
  NVIDIA_10Q_MAX_AGE_MS, NVIDIA_10Q_MAX_BYTES, parseNvidiaEndMarkets, selectNvidia10Q,
  type NvidiaEndMarketEvidence, type NvidiaQuarter,
} from "../domain/veto-nvidia-end-market";
import { readSecText } from "./veto-charts-sec-source.server";

const SUBMISSIONS = "https://data.sec.gov/submissions/CIK0001045810.json";
let cached: {
  key: string;
  until: number;
  pending: boolean;
  result: Promise<NvidiaEndMarketEvidence | null>;
} | null = null;

export async function readNvidiaEndMarkets(
  quarter: NvidiaQuarter,
  userAgent: string,
  reviewId: string,
  stillAllowed: () => boolean,
) {
  if (!stillAllowed()) return null;
  const now = Date.now();
  const key = JSON.stringify([reviewId, quarter.accession, quarter.end, quarter.filed, quarter.revenueUsd]);
  if (cached?.pending) return cached.key === key ? cached.result : null;
  if (cached?.key === key && cached.until > now) return cached.result;

  const result = (async () => {
    const deadline = AbortSignal.timeout(5_000);
    const submissions = await readSecText(SUBMISSIONS, userAgent, "application/json", NVIDIA_10Q_MAX_BYTES, deadline);
    if (!submissions || !stillAllowed()) return null;
    const filing = selectNvidia10Q(JSON.parse(submissions), quarter, Date.now());
    if (!filing) return null;
    const html = await readSecText(filing.sourceUrl, userAgent, "text/html", NVIDIA_10Q_MAX_BYTES, deadline);
    const captureMs = Date.now();
    if (!html || !stillAllowed() || captureMs < filing.acceptedMs) return null;
    const periods = parseNvidiaEndMarkets(html, quarter);
    if (!periods) return null;
    const rawSha256 = createHash("sha256").update(html, "utf8").digest("hex");
    const receiptId = createHash("sha256").update(JSON.stringify([
      "nvda-end-market-receipt-v1", filing.sourceUrl, filing.acceptedMs, captureMs, rawSha256,
    ])).digest("hex");
    return { ...periods, ...filing, accession: quarter.accession, filed: quarter.filed, captureMs, rawSha256, receiptId };
  })().catch(() => null);
  const entry = { key, pending: true, until: 0, result };
  cached = entry;
  const evidence = await result;
  entry.pending = false;
  entry.until = evidence ? evidence.captureMs + NVIDIA_10Q_MAX_AGE_MS : Date.now() + 30_000;
  return stillAllowed() ? evidence : null;
}
