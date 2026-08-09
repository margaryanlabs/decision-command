import type { ConsolidatedLedgerEvent } from "@/domain/consolidated-ledger";

export type PerformanceBucket = {
  key: string;
  events: number;
  realizedPnlUsd: number;
  feesUsd: number;
  fundingUsd: number;
  netPnlUsd: number;
};

const add = (bucket: PerformanceBucket, event: ConsolidatedLedgerEvent) => {
  bucket.events += 1;
  bucket.realizedPnlUsd += event.realizedPnlUsd;
  bucket.feesUsd += event.feeUsd;
  bucket.fundingUsd += event.fundingUsd;
  bucket.netPnlUsd += event.realizedPnlUsd + event.fundingUsd - event.feeUsd;
};

export function groupPerformance(events: ConsolidatedLedgerEvent[], keyOf: (event: ConsolidatedLedgerEvent) => string | undefined) {
  const map = new Map<string, PerformanceBucket>();
  for (const event of events) {
    const key = keyOf(event);
    if (!key) continue;
    const bucket = map.get(key) ?? { key, events: 0, realizedPnlUsd: 0, feesUsd: 0, fundingUsd: 0, netPnlUsd: 0 };
    add(bucket, event);
    map.set(key, bucket);
  }
  return [...map.values()].sort((a, b) => b.netPnlUsd - a.netPnlUsd);
}

export function performanceByAsset(events: ConsolidatedLedgerEvent[]) {
  return groupPerformance(events, (event) => event.symbol);
}

export function performanceByVenue(events: ConsolidatedLedgerEvent[]) {
  return groupPerformance(events, (event) => event.venue);
}

export function performanceByDay(events: ConsolidatedLedgerEvent[]) {
  const rows = groupPerformance(events, (event) => new Date(event.at).toISOString().slice(0, 10));
  return rows.sort((a, b) => a.key.localeCompare(b.key));
}

export function calculateFeeDrag(events: ConsolidatedLedgerEvent[]) {
  const grossPositive = events.reduce((sum, event) => sum + Math.max(0, event.realizedPnlUsd + event.fundingUsd), 0);
  const fees = events.reduce((sum, event) => sum + event.feeUsd, 0);
  return grossPositive > 0 ? fees / grossPositive * 100 : 0;
}

export function calculateObservedWinRate(events: ConsolidatedLedgerEvent[]) {
  const outcomes = events.filter((event) => event.type === "REALIZED_PNL" || Math.abs(event.realizedPnlUsd) > 0);
  if (!outcomes.length) return null;
  return outcomes.filter((event) => event.realizedPnlUsd > 0).length / outcomes.length * 100;
}
