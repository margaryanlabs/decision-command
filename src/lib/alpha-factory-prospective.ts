/**
 * VETO Alpha Factory — local prospective reference-observation journal.
 *
 * One-step-ahead locked stances can only be scored AFTER the next exchange
 * candle is CLOSED and observed. Never creates an exchange order, fill,
 * simulated paper order, account equity, audited track record or live PnL.
 * Local browser storage is editable and therefore NOT an immutable ledger.
 */
import { nextReferenceExposure, type Candle, type StrategySpec } from "./alpha-factory.ts";
export const JOURNAL_VERSION = "alpha-factory-prospective-local-v0.4";
export const HOUR_MS = 3_600_000;
export const MAX_LOCAL_OBSERVATIONS = 240;

export interface ProspectiveReference {
  id: string;
  version: typeof JOURNAL_VERSION;
  source: "KRAKEN_PUBLIC_SPOT_XBTUSD_1H";
  modelId: string;
  datasetSha256: string;
  issuedAt: string;
  referenceOpenTimeMs: number;
  referenceClose: number;
  targetOpenTimeMs: number;
  exposure: -1 | 0 | 1;
  costPerTurnoverBps: number;
  state: "PENDING" | "OBSERVED";
  observation: null | {
    observedAt: string;
    targetClose: number;
    hypotheticalDirectionalGrossPct: number;
    hypotheticalNetPct: number;
    turnover: number;
    scienceStatus: "UNVERIFIED_LOCAL_REFERENCE_NOT_PAPER_FILL";
  };
}
function isRecord(x: unknown): x is Record<string, unknown> {
  return x !== null && typeof x === "object" && !Array.isArray(x);
}
function validTimestamp(x: string): boolean {
  return Number.isFinite(Date.parse(x)) && x.endsWith("Z");
}
function assertJournalLine(x: unknown): asserts x is ProspectiveReference {
  if (!isRecord(x) || x["version"] !== JOURNAL_VERSION ||
      x["source"] !== "KRAKEN_PUBLIC_SPOT_XBTUSD_1H" ||
      typeof x["id"] !== "string" || !/^[a-f0-9]{64}:[A-Za-z0-9-]+:\d+$/.test(x["id"]) ||
      typeof x["modelId"] !== "string" || !/^[A-Za-z0-9-]{1,100}$/.test(x["modelId"]) ||
      typeof x["datasetSha256"] !== "string" || !/^[a-f0-9]{64}$/.test(x["datasetSha256"]) ||
      typeof x["issuedAt"] !== "string" || !validTimestamp(x["issuedAt"]) ||
      typeof x["referenceOpenTimeMs"] !== "number" || !Number.isInteger(x["referenceOpenTimeMs"]) ||
      x["referenceOpenTimeMs"] % HOUR_MS !== 0 ||
      typeof x["targetOpenTimeMs"] !== "number" ||
      x["targetOpenTimeMs"] !== x["referenceOpenTimeMs"] + HOUR_MS ||
      typeof x["referenceClose"] !== "number" || !Number.isFinite(x["referenceClose"]) ||
      x["referenceClose"] <= 0 || ![-1, 0, 1].includes(x["exposure"] as number) ||
      typeof x["costPerTurnoverBps"] !== "number" || !Number.isFinite(x["costPerTurnoverBps"]) ||
      x["costPerTurnoverBps"] < 0 || x["costPerTurnoverBps"] > 500 ||
      !["PENDING", "OBSERVED"].includes(String(x["state"]))) {
    throw new Error("Local journal contains an invalid or edited forecast record");
  }
  const expectedId = x["datasetSha256"] + ":" + x["modelId"] + ":" + x["targetOpenTimeMs"];
  if (x["id"] !== expectedId) throw new Error("Local journal forecast identity mismatch");
  if (Date.parse(x["issuedAt"]) < x["referenceOpenTimeMs"] + HOUR_MS) {
    throw new Error("Forecast precedes the close of the reference candle");
  }
  if (x["state"] === "PENDING" && x["observation"] !== null) {
    throw new Error("Pending forecast cannot have an outcome");
  }
  if (x["state"] === "OBSERVED") {
    const o = x["observation"];
    if (!isRecord(o) || o["scienceStatus"] !== "UNVERIFIED_LOCAL_REFERENCE_NOT_PAPER_FILL" ||
        typeof o["observedAt"] !== "string" || !validTimestamp(o["observedAt"]) ||
        Date.parse(o["observedAt"]) < x["targetOpenTimeMs"] + HOUR_MS ||
        typeof o["targetClose"] !== "number" || !Number.isFinite(o["targetClose"]) || o["targetClose"] <= 0 ||
        ["hypotheticalDirectionalGrossPct", "hypotheticalNetPct", "turnover"].some((key) =>
          typeof o[key] !== "number" || !Number.isFinite(o[key]))) {
      throw new Error("Observed prospective reference record is inconsistent");
    }
    const expectedGross = (x["exposure"] as number) * ((o["targetClose"] as number) / (x["referenceClose"] as number) - 1) * 100;
    const expectedTurnover = Math.abs(x["exposure"] as number) * 2; // idealized open+close only
    const expectedNet = expectedGross - expectedTurnover * (x["costPerTurnoverBps"] as number) / 100;
    if (Math.abs((o["hypotheticalDirectionalGrossPct"] as number) - expectedGross) > 1e-7 ||
        Math.abs((o["hypotheticalNetPct"] as number) - expectedNet) > 1e-7 ||
        o["turnover"] !== expectedTurnover) {
      throw new Error("Prospective observation arithmetic failed");
    }
  }
}
export function parseLocalJournal(input: unknown): ProspectiveReference[] {
  if (!Array.isArray(input) || input.length > MAX_LOCAL_OBSERVATIONS) {
    throw new Error("Invalid or oversized local prospective journal");
  }
  const seen = new Set<string>();
  const observations: ProspectiveReference[] = [];
  for (const entry of input) {
    assertJournalLine(entry);
    if (seen.has(entry.id)) throw new Error("Repeated journal forecast ID");
    seen.add(entry.id);
    observations.push(entry);
  }
  return observations;
}
export function registerReferenceForecast(
  existing: readonly ProspectiveReference[], bars: readonly Candle[], spec: StrategySpec,
  datasetSha256: string, issuedAt: string, costBps: number,
): ProspectiveReference[] {
  const journal = parseLocalJournal(existing);
  if (journal.length >= MAX_LOCAL_OBSERVATIONS) {
    throw new Error("Local journal full: export records before further observations");
  }
  if (!/^[a-f0-9]{64}$/.test(datasetSha256) || bars.length < 500 ||
      typeof spec.id !== "string" || !/^[A-Za-z0-9-]{1,100}$/.test(spec.id) ||
      !Number.isFinite(costBps) || costBps < 0 || costBps > 500 ||
      !validTimestamp(issuedAt)) throw new Error("Invalid prospective research input");
  const last = bars[bars.length - 1]!;
  const issuedMs = Date.parse(issuedAt);
  // A forecast MUST be frozen after its reference close but BEFORE the target closes.
  // A delayed/backfilled browser observation cannot masquerade as a forecast.
  if (issuedMs < last.time + HOUR_MS || issuedMs >= last.time + 2 * HOUR_MS) {
    throw new Error("Cannot issue a prospective forecast on future or stale candles");
  }
  const targetOpenTimeMs = last.time + HOUR_MS;
  // This is a frozen research stance, not an executable decision.
  const exposure = nextReferenceExposure(bars, spec);
  const id = datasetSha256 + ":" + spec.id + ":" + targetOpenTimeMs;
  if (journal.some((row) => row.id === id ||
      (row.modelId === spec.id && row.targetOpenTimeMs === targetOpenTimeMs))) {
    throw new Error("Prospective forecast already recorded for this model and time");
  }
  const next: ProspectiveReference = {
    id,
    version: JOURNAL_VERSION,
    source: "KRAKEN_PUBLIC_SPOT_XBTUSD_1H",
    modelId: spec.id,
    datasetSha256,
    issuedAt,
    referenceOpenTimeMs: last.time,
    referenceClose: last.close,
    targetOpenTimeMs,
    exposure,
    costPerTurnoverBps: costBps,
    state: "PENDING",
    observation: null,
  };
  return [...journal, next];
}
export function reconcileObservedMarket(
  existing: readonly ProspectiveReference[], bars: readonly Candle[], observedAt: string,
): ProspectiveReference[] {
  const journal = parseLocalJournal(existing);
  if (!validTimestamp(observedAt)) throw new Error("Invalid market observation time");
  const asOfMs = Date.parse(observedAt);
  const byOpen = new Map(bars.map((b) => [b.time, b]));
  return journal.map((item): ProspectiveReference => {
    if (item.state === "OBSERVED") return item; // never rewrite settled outcomes
    const next = byOpen.get(item.targetOpenTimeMs);
    if (!next || next.time + HOUR_MS > asOfMs || Date.parse(item.issuedAt) >= asOfMs) return item;
    // If the local reference close differs from the market history that is now
    // available, DO NOT infer an outcome; preserve pending and request review.
    const reference = byOpen.get(item.referenceOpenTimeMs);
    if (!reference || Math.abs(reference.close / item.referenceClose - 1) > 1e-10) return item;
    const gross = item.exposure * (next.close / item.referenceClose - 1) * 100;
    const turnover = Math.abs(item.exposure) * 2;
    const net = gross - turnover * item.costPerTurnoverBps / 100;
    const observation: NonNullable<ProspectiveReference["observation"]> = {
      observedAt,
      targetClose: next.close,
      hypotheticalDirectionalGrossPct: gross,
      hypotheticalNetPct: net,
      turnover,
      scienceStatus: "UNVERIFIED_LOCAL_REFERENCE_NOT_PAPER_FILL",
    };
    return { ...item, state: "OBSERVED", observation };
  });
}
