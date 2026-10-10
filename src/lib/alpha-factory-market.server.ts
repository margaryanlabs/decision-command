/**
 * One-shot public crypto OHLC observation for the Alpha Factory research UI.
 * Fixed endpoint, no user-controlled URL, no exchange keys, no DB or trading.
 * Never import this module from a client component.
 */
import { createHash } from "node:crypto";
import { validateKrakenSnapshot } from "./alpha-factory-automation.ts";

const SOURCE_URL = "https://api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=60";
const MAX_BYTES = 800_000;
const FETCH_TIMEOUT_MS = 12_000;

export class PublicResearchDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PublicResearchDataError";
  }
}

async function boundedJson(response: Response): Promise<unknown> {
  const size = Number(response.headers.get("content-length"));
  if (Number.isFinite(size) && size > MAX_BYTES) throw new PublicResearchDataError("PUBLIC_MARKET_PAYLOAD_TOO_LARGE");
  if (!response.body) throw new PublicResearchDataError("PUBLIC_MARKET_BODY_MISSING");
  const chunks: Uint8Array[] = [];
  const reader = response.body.getReader();
  let count = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      count += value.byteLength;
      if (count > MAX_BYTES) throw new PublicResearchDataError("PUBLIC_MARKET_PAYLOAD_TOO_LARGE");
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(count);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
  } catch {
    throw new PublicResearchDataError("PUBLIC_MARKET_INVALID_JSON");
  }
}

export async function publicMarketSnapshot(fetcher: typeof fetch = fetch, clock = Date.now) {
  let response: Response;
  try {
    response = await fetcher(SOURCE_URL, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      redirect: "error",
      cache: "no-store",
    });
  } catch {
    throw new PublicResearchDataError("PUBLIC_MARKET_FETCH_FAILED");
  }
  if (!response.ok) throw new PublicResearchDataError("PUBLIC_MARKET_BAD_STATUS");
  const payload = await boundedJson(response);
  const observedAtMs = clock();
  let intake;
  try {
    intake = validateKrakenSnapshot(payload, observedAtMs);
  } catch {
    throw new PublicResearchDataError("PUBLIC_MARKET_INTEGRITY_FAILED");
  }
  const sha256 = createHash("sha256").update(JSON.stringify(intake.candles)).digest("hex");
  return {
    ok: true as const,
    authority: "RESEARCH_ONLY" as const,
    source: intake.source,
    intervalMs: intake.intervalMs,
    observedAt: new Date(observedAtMs).toISOString(),
    latestClosedAt: intake.latestClosedAt,
    firstOpenAt: intake.earliestObservedAt,
    closedBars: intake.closedBars,
    lastCandleExcluded: true as const,
    datasetSha256: sha256,
    candles: intake.candles,
  };
}
