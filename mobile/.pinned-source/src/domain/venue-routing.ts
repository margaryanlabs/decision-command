import type { VenueId } from "@/domain/execution-infra";
import type { VenueHealth, VenueMarketSnapshot } from "@/data/venues/public-market";

export type VenueQuoteRank = {
  venue: VenueId;
  score: number;
  priceDeviationBps: number;
  spreadBps: number;
  latencyMs: number;
  status: VenueHealth["status"];
  reasons: string[];
};

export type VenueRoutingDecision = {
  symbol: string;
  referencePrice: number;
  primary?: VenueId | undefined;
  backup?: VenueId | undefined;
  ranked: VenueQuoteRank[];
  degraded: boolean;
};

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export function rankVenues(
  symbol: string,
  snapshots: VenueMarketSnapshot[],
  health: VenueHealth[],
): VenueRoutingDecision {
  const valid = snapshots.filter((q) => Number.isFinite(q.last) && q.last > 0);
  const referencePrice = median(valid.map((q) => q.last));
  const healthMap = new Map(health.map((h) => [h.venue, h]));

  const ranked = valid
    .map((q): VenueQuoteRank => {
      const h = healthMap.get(q.venue);
      const status = h?.status ?? "STALE";
      const priceDeviationBps = referencePrice > 0 ? Math.abs(q.last - referencePrice) / referencePrice * 10_000 : 0;
      const spreadPenalty = Math.min(35, q.spreadBps * 4);
      const latencyPenalty = Math.min(30, q.latencyMs / 60);
      const deviationPenalty = Math.min(30, priceDeviationBps * 1.5);
      const statusPenalty = status === "HEALTHY" ? 0 : status === "DEGRADED" ? 18 : 45;
      const score = Math.max(0, Math.round(100 - spreadPenalty - latencyPenalty - deviationPenalty - statusPenalty));
      const reasons: string[] = [];
      if (q.spreadBps > 3) reasons.push(`Wide spread ${q.spreadBps.toFixed(1)} bps`);
      if (q.latencyMs > 750) reasons.push(`Latency ${q.latencyMs}ms`);
      if (priceDeviationBps > 8) reasons.push(`Quote deviation ${priceDeviationBps.toFixed(1)} bps`);
      if (status !== "HEALTHY") reasons.push(`Connector ${status.toLowerCase()}`);
      if (!reasons.length) reasons.push("Healthy quote, latency and consistency");
      return { venue: q.venue, score, priceDeviationBps, spreadBps: q.spreadBps, latencyMs: q.latencyMs, status, reasons };
    })
    .sort((a, b) => b.score - a.score);

  return {
    symbol,
    referencePrice,
    primary: ranked[0]?.venue,
    backup: ranked[1]?.venue,
    ranked,
    degraded: ranked.length < 2 || (ranked[0]?.score ?? 0) < 55,
  };
}
