/**
 * Public, non-personal, licensed-metadata-only VETO evidence contract.
 * Source is the already RLS-public veto_data_core_catalog. Do not publish
 * private flywheel counters, raw trades, orderbooks, proprietary features,
 * or profit claims through this surface.
 */
export type EvidenceState = "CURRENT" | "STALE" | "UNAVAILABLE";
export type PublicCatalogEvidence = {
  component_id: string;
  implementation_state: string;
  data_rights_status: string | null;
  truth: string | null;
  updated_at: string;
};
export type PublicEvidenceNumber = {
  value: number | null;
  status: EvidenceState;
  updatedAt: string | null;
};
export type PublicDatasetEvidence = {
  rawAndFeatureRows: PublicEvidenceNumber;
  decisionRecords: PublicEvidenceNumber;
  measuredOutcomes: PublicEvidenceNumber;
  observedVenues: string[];
  venuesStatus: EvidenceState;
  venuesUpdatedAt: string | null;
};

const MAX_REPORT_AGE_MS = 36 * 60 * 60 * 1000;
const ZERO: PublicEvidenceNumber = { value: null, status: "UNAVAILABLE", updatedAt: null };
const VENUES = new Set(["binance", "bybit", "coinbase", "deribit", "hyperliquid", "okx"]);

function validated(row: PublicCatalogEvidence | undefined, now: number): EvidenceState {
  if (!row || row.implementation_state !== "LIVE") return "UNAVAILABLE";
  const updated = Date.parse(row.updated_at);
  if (!Number.isFinite(updated) || updated > now + 5 * 60_000) return "UNAVAILABLE";
  if (now - updated > MAX_REPORT_AGE_MS) return "STALE";
  return "CURRENT";
}
function safeInteger(value: string | undefined): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}
function metric(row: PublicCatalogEvidence | undefined, match: string | undefined, now: number): PublicEvidenceNumber {
  const value = safeInteger(match);
  const status = validated(row, now);
  if (value === null) return { ...ZERO, status: "UNAVAILABLE" };
  return { value: status === "CURRENT" ? value : null, status, updatedAt: row?.updated_at ?? null };
}
export function parsePublicDatasetEvidence(rows: readonly PublicCatalogEvidence[], now = Date.now()): PublicDatasetEvidence {
  const source = (id: string) => rows.find((row) => row.component_id === id);
  const clickhouse = source("clickhouse");
  const outcome = source("outcome-core");
  const streams = source("multi-venue-streams");
  const rawMatch = clickhouse?.truth?.match(/\b(\d+) active rows across raw\/feature tables\b/i);
  const outcomeMatch = outcome?.truth?.match(/\b(\d+) decision records and (\d+) measured decision outcomes\b/i);
  const venuesMatch = streams?.truth?.match(/physically observed raw providers:\s*([a-z,\s-]+?)(?:\.|$)/i);
  const observedVenues = validated(streams, now) === "CURRENT" && venuesMatch
    ? Array.from(new Set(venuesMatch[1]?.split(",").map((part) => part.trim().toLowerCase()).filter((s) => VENUES.has(s)) ?? []))
    : [];
  return {
    rawAndFeatureRows: metric(clickhouse, rawMatch?.[1], now),
    decisionRecords: metric(outcome, outcomeMatch?.[1], now),
    measuredOutcomes: metric(outcome, outcomeMatch?.[2], now),
    observedVenues,
    venuesStatus: validated(streams, now),
    venuesUpdatedAt: streams?.updated_at ?? null,
  };
}
export function formatPublicEvidenceNumber(value: number | null, locale: string): string {
  if (value == null) return "—";
  return new Intl.NumberFormat(locale === "ru" ? "ru-RU" : "en-US", {
    notation: "compact", maximumFractionDigits: 1,
  }).format(value);
}
