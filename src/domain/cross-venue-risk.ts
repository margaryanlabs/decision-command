import type { UnifiedAccountSnapshot, UnifiedPosition } from "@/domain/unified-account";
import type { VenueId } from "@/domain/execution-infra";

export type AggregatedAssetExposure = {
  symbol: string;
  venues: VenueId[];
  longUsd: number;
  shortUsd: number;
  grossUsd: number;
  netUsd: number;
  unrealizedPnlUsd: number;
  duplicateExposure: boolean;
  sameDirectionDuplicate: boolean;
};

export type VenueOutageImpact = {
  venue: VenueId;
  trappedExposureUsd: number;
  trappedExposurePct: number;
  affectedSymbols: string[];
  severity: "LOW" | "ELEVATED" | "HIGH" | "CRITICAL";
};

const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);

export function aggregateAssetExposure(accounts: UnifiedAccountSnapshot[]): AggregatedAssetExposure[] {
  const grouped = new Map<string, UnifiedPosition[]>();
  for (const position of accounts.flatMap((a) => a.positions)) {
    const symbol = position.symbol.toUpperCase();
    grouped.set(symbol, [...(grouped.get(symbol) ?? []), position]);
  }

  return [...grouped.entries()].map(([symbol, positions]) => {
    const longUsd = sum(positions.filter((p) => p.side === "LONG").map((p) => Math.abs(p.notionalUsd)));
    const shortUsd = sum(positions.filter((p) => p.side === "SHORT").map((p) => Math.abs(p.notionalUsd)));
    const venues = [...new Set(positions.map((p) => p.venue))];
    const duplicateExposure = venues.length > 1;
    const sameDirectionDuplicate = duplicateExposure && (longUsd === 0 || shortUsd === 0);
    return {
      symbol,
      venues,
      longUsd,
      shortUsd,
      grossUsd: longUsd + shortUsd,
      netUsd: longUsd - shortUsd,
      unrealizedPnlUsd: sum(positions.map((p) => p.unrealizedPnlUsd)),
      duplicateExposure,
      sameDirectionDuplicate,
    };
  }).sort((a, b) => b.grossUsd - a.grossUsd);
}

export function detectDuplicateExposure(accounts: UnifiedAccountSnapshot[]) {
  return aggregateAssetExposure(accounts).filter((asset) => asset.duplicateExposure);
}

export function simulateVenueOutages(accounts: UnifiedAccountSnapshot[]): VenueOutageImpact[] {
  const totalGross = sum(accounts.flatMap((a) => a.positions).map((p) => Math.abs(p.notionalUsd)));
  return accounts.map((account) => {
    const trappedExposureUsd = sum(account.positions.map((p) => Math.abs(p.notionalUsd)));
    const trappedExposurePct = totalGross > 0 ? trappedExposureUsd / totalGross * 100 : 0;
    const severity: VenueOutageImpact["severity"] = trappedExposurePct >= 60 ? "CRITICAL" : trappedExposurePct >= 35 ? "HIGH" : trappedExposurePct >= 15 ? "ELEVATED" : "LOW";
    return {
      venue: account.venue,
      trappedExposureUsd,
      trappedExposurePct,
      affectedSymbols: [...new Set(account.positions.map((p) => p.symbol))],
      severity,
    };
  }).sort((a, b) => b.trappedExposureUsd - a.trappedExposureUsd);
}

export function buildCrossVenueWarnings(accounts: UnifiedAccountSnapshot[]) {
  const assets = aggregateAssetExposure(accounts);
  const outages = simulateVenueOutages(accounts);
  const warnings: string[] = [];
  for (const asset of assets.filter((x) => x.sameDirectionDuplicate)) {
    warnings.push(`${asset.symbol}: same-direction exposure is duplicated across ${asset.venues.length} venues (${asset.venues.join(", ")}).`);
  }
  const worst = outages[0];
  if (worst && worst.trappedExposurePct >= 35) warnings.push(`${worst.venue}: outage would trap ${worst.trappedExposurePct.toFixed(0)}% of gross exposure.`);
  if (!warnings.length) warnings.push("No material duplicate-exposure or single-venue outage concentration detected.");
  return warnings;
}
