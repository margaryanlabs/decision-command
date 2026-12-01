import type { UnifiedAccountSnapshot, UnifiedPosition } from "@/domain/unified-account";
import { calculateConsolidatedRisk, type ConsolidatedRiskSnapshot } from "@/domain/consolidated-risk";
import { aggregateAssetExposure } from "@/domain/cross-venue-risk";
import type { VenueRoutingDecision } from "@/domain/venue-routing";
import type { DecisionDraft } from "@/domain/trading";
import type { VenueId } from "@/domain/execution-infra";

export type CrossVenuePreflight = {
  before: ConsolidatedRiskSnapshot;
  after: ConsolidatedRiskSnapshot;
  beforeScore: number;
  afterScore: number;
  riskDelta: number;
  proposedVenue?: VenueId | undefined;
  backupVenue?: VenueId | undefined;
  routingScore?: number | undefined;
  existingAssetGrossUsd: number;
  existingAssetNetUsd: number;
  duplicateSameDirection: boolean;
  projectedVenueExposurePct: number;
  warnings: string[];
  veto: boolean;
};

function riskScalar(risk: ConsolidatedRiskSnapshot) {
  const flags = risk.flags.length * 8;
  return Math.round(Math.max(0, Math.min(100,
    risk.marginUtilizationPct * 0.35 +
    Math.min(100, risk.grossLeverage * 14) * 0.2 +
    risk.venueConcentrationPct * 0.18 +
    risk.largestPositionPct * 0.17 +
    flags,
  )));
}

function withProposedPosition(accounts: UnifiedAccountSnapshot[], decision: DecisionDraft, venue: VenueId | undefined) {
  if (!venue) return accounts;
  const position: UnifiedPosition = {
    venue,
    symbol: decision.symbol,
    side: decision.side,
    sizeBase: decision.entry > 0 ? decision.sizeUsd / decision.entry : 0,
    notionalUsd: decision.sizeUsd,
    entryPrice: decision.entry,
    markPrice: decision.entry,
    unrealizedPnlUsd: 0,
    leverage: decision.leverage,
  };
  const margin = decision.leverage > 0 ? decision.sizeUsd / decision.leverage : decision.sizeUsd;
  const index = accounts.findIndex((account) => account.venue === venue);
  if (index >= 0) {
    return accounts.map((account, i) => i === index ? {
      ...account,
      marginUsedUsd: account.marginUsedUsd + margin,
      totalNotionalUsd: account.totalNotionalUsd + decision.sizeUsd,
      positions: [...account.positions, position],
    } : account);
  }
  return [...accounts, {
    venue,
    accountId: `${venue}-preflight`,
    equityUsd: 0,
    availableUsd: 0,
    marginUsedUsd: margin,
    totalNotionalUsd: decision.sizeUsd,
    balances: [],
    positions: [position],
    openOrders: [],
    fills: [],
    fetchedAt: Date.now(),
  }];
}

export function simulateCrossVenuePreflight(
  accounts: UnifiedAccountSnapshot[],
  decision: DecisionDraft,
  routing: VenueRoutingDecision,
): CrossVenuePreflight {
  const before = calculateConsolidatedRisk(accounts);
  const existing = aggregateAssetExposure(accounts).find((asset) => asset.symbol === decision.symbol.toUpperCase());
  const sameDirectionExisting = existing
    ? decision.side === "LONG" ? existing.longUsd > 0 : existing.shortUsd > 0
    : false;
  const primary = routing.primary;
  const afterAccounts = withProposedPosition(accounts, decision, primary);
  const after = calculateConsolidatedRisk(afterAccounts);
  const beforeScore = riskScalar(before);
  const afterScore = riskScalar(after);
  const venueAccount = afterAccounts.find((account) => account.venue === primary);
  const projectedVenueExposure = venueAccount?.positions.reduce((sum, p) => sum + Math.abs(p.notionalUsd), 0) ?? 0;
  const projectedVenueExposurePct = after.grossExposureUsd > 0 ? projectedVenueExposure / after.grossExposureUsd * 100 : 0;
  const routeScore = routing.ranked.find((row) => row.venue === primary)?.score;
  const warnings: string[] = [];
  if (sameDirectionExisting) warnings.push(`${decision.symbol}: proposed ${decision.side} adds to existing same-direction exposure across the consolidated portfolio.`);
  if (projectedVenueExposurePct >= 60) warnings.push(`${primary ?? "Primary venue"}: projected infrastructure concentration reaches ${projectedVenueExposurePct.toFixed(1)}% of gross exposure.`);
  if (routing.degraded) warnings.push(`${decision.symbol}: venue routing is degraded; independent quote confidence is insufficient.`);
  if ((routeScore ?? 0) < 60) warnings.push(`${primary ?? "Primary venue"}: route quality is below the preferred 60/100 boundary.`);
  if (after.marginUtilizationPct >= 70) warnings.push(`Projected consolidated margin utilization reaches ${after.marginUtilizationPct.toFixed(1)}%.`);
  if (after.grossLeverage >= 5) warnings.push(`Projected consolidated gross leverage reaches ${after.grossLeverage.toFixed(2)}x.`);
  const veto = routing.degraded && (routeScore ?? 0) < 45 || after.riskLevel === "CRITICAL" || projectedVenueExposurePct >= 80;
  return {
    before,
    after,
    beforeScore,
    afterScore,
    riskDelta: afterScore - beforeScore,
    proposedVenue: primary,
    backupVenue: routing.backup,
    routingScore: routeScore,
    existingAssetGrossUsd: existing?.grossUsd ?? 0,
    existingAssetNetUsd: existing?.netUsd ?? 0,
    duplicateSameDirection: sameDirectionExisting,
    projectedVenueExposurePct,
    warnings,
    veto,
  };
}
