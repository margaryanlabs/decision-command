import type { VenueId } from "@/domain/execution-infra";
import type { UnifiedAccountSnapshot } from "@/domain/unified-account";

export type LedgerEventType = "FILL" | "REALIZED_PNL" | "FEE" | "FUNDING";

export type ConsolidatedLedgerEvent = {
  id: string;
  venue: VenueId;
  type: LedgerEventType;
  symbol?: string | undefined;
  side?: "BUY" | "SELL" | undefined;
  price?: number | undefined;
  sizeBase?: number | undefined;
  notionalUsd?: number | undefined;
  realizedPnlUsd: number;
  feeUsd: number;
  fundingUsd: number;
  at: number;
  source: "ACCOUNT_FILL" | "VENUE_HISTORY";
  /** Explicit lineage from the execution adapter; never inferred from symbol/time. */
  decisionId?: string;
  positionSide?: "LONG" | "SHORT";
  positionEffect?: "OPEN" | "INCREASE" | "REDUCE" | "CLOSE";
};

export type LedgerSummary = {
  realizedPnlUsd: number;
  feesUsd: number;
  fundingUsd: number;
  netPnlUsd: number;
  eventCount: number;
  venues: VenueId[];
  byVenue: Array<{
    venue: VenueId;
    realizedPnlUsd: number;
    feesUsd: number;
    fundingUsd: number;
    netPnlUsd: number;
    events: number;
  }>;
};

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export function ledgerFromAccounts(accounts: UnifiedAccountSnapshot[]): ConsolidatedLedgerEvent[] {
  return accounts.flatMap((account) =>
    account.fills.map((fill, index) => ({
      id: `${account.venue}:${fill.venueTradeId ?? `${fill.at}:${index}`}`,
      venue: account.venue,
      type: "FILL" as const,
      symbol: fill.symbol,
      side: fill.side,
      price: fill.price,
      sizeBase: fill.sizeBase,
      notionalUsd: fill.notionalUsd,
      realizedPnlUsd: fill.realizedPnlUsd,
      feeUsd: fill.feeUsd,
      fundingUsd: 0,
      at: fill.at,
      source: "ACCOUNT_FILL" as const,
    })),
  );
}

export function summarizeLedger(events: ConsolidatedLedgerEvent[]): LedgerSummary {
  const venues = [...new Set(events.map((event) => event.venue))];
  const byVenue = venues.map((venue) => {
    const rows = events.filter((event) => event.venue === venue);
    const realizedPnlUsd = sum(rows.map((event) => event.realizedPnlUsd));
    const feesUsd = sum(rows.map((event) => event.feeUsd));
    const fundingUsd = sum(rows.map((event) => event.fundingUsd));
    return {
      venue,
      realizedPnlUsd,
      feesUsd,
      fundingUsd,
      netPnlUsd: realizedPnlUsd + fundingUsd - feesUsd,
      events: rows.length,
    };
  });
  const realizedPnlUsd = sum(byVenue.map((row) => row.realizedPnlUsd));
  const feesUsd = sum(byVenue.map((row) => row.feesUsd));
  const fundingUsd = sum(byVenue.map((row) => row.fundingUsd));
  return {
    realizedPnlUsd,
    feesUsd,
    fundingUsd,
    netPnlUsd: realizedPnlUsd + fundingUsd - feesUsd,
    eventCount: events.length,
    venues,
    byVenue,
  };
}

export function mergeLedgerEvents(...groups: ConsolidatedLedgerEvent[][]) {
  const seen = new Set<string>();
  return groups
    .flat()
    .filter((event) => {
      if (seen.has(event.id)) return false;
      seen.add(event.id);
      return true;
    })
    .sort((a, b) => b.at - a.at);
}
