import type { VenueId } from "@/domain/execution-infra";
import type { HyperliquidAccountSnapshot } from "@/data/account/hyperliquid-account";

export type UnifiedBalance = {
  venue: VenueId;
  asset: string;
  equityUsd: number;
  availableUsd: number;
  marginUsedUsd: number;
};

export type UnifiedPosition = {
  venue: VenueId;
  symbol: string;
  side: "LONG" | "SHORT";
  sizeBase: number;
  notionalUsd: number;
  entryPrice: number;
  markPrice?: number | undefined;
  unrealizedPnlUsd: number;
  leverage: number;
  liquidationPrice?: number | undefined;
};

export type UnifiedOpenOrder = {
  venue: VenueId;
  venueOrderId?: string | undefined;
  clientOrderId?: string | undefined;
  symbol: string;
  side: "BUY" | "SELL";
  type: string;
  price?: number | undefined;
  sizeBase?: number | undefined;
  notionalUsd?: number | undefined;
  reduceOnly: boolean;
  createdAt: number;
};

export type UnifiedFill = {
  venue: VenueId;
  venueTradeId?: string | undefined;
  symbol: string;
  side: "BUY" | "SELL";
  price: number;
  sizeBase: number;
  notionalUsd: number;
  realizedPnlUsd: number;
  feeUsd: number;
  at: number;
};

export type UnifiedAccountSnapshot = {
  venue: VenueId;
  accountId: string;
  equityUsd: number;
  availableUsd: number;
  marginUsedUsd: number;
  totalNotionalUsd: number;
  balances: UnifiedBalance[];
  positions: UnifiedPosition[];
  openOrders: UnifiedOpenOrder[];
  fills: UnifiedFill[];
  fetchedAt: number;
};

export function normalizeHyperliquidAccount(snapshot: HyperliquidAccountSnapshot): UnifiedAccountSnapshot {
  return {
    venue: "hyperliquid",
    accountId: snapshot.address,
    equityUsd: snapshot.accountValue,
    availableUsd: snapshot.withdrawable,
    marginUsedUsd: snapshot.marginUsed,
    totalNotionalUsd: snapshot.totalNotional,
    balances: [{
      venue: "hyperliquid",
      asset: "USD",
      equityUsd: snapshot.accountValue,
      availableUsd: snapshot.withdrawable,
      marginUsedUsd: snapshot.marginUsed,
    }],
    positions: snapshot.positions.map((p) => ({
      venue: "hyperliquid",
      symbol: p.symbol,
      side: p.side,
      sizeBase: p.size,
      notionalUsd: p.positionValue,
      entryPrice: p.entryPrice,
      unrealizedPnlUsd: p.unrealizedPnl,
      leverage: p.leverage,
      liquidationPrice: p.liquidationPrice,
    })),
    openOrders: snapshot.openOrders.map((o) => ({
      venue: "hyperliquid",
      symbol: o.coin,
      side: o.side,
      type: o.orderType,
      price: o.price,
      sizeBase: o.size,
      notionalUsd: o.price * o.size,
      reduceOnly: o.reduceOnly,
      createdAt: o.timestamp,
    })),
    fills: snapshot.fills.map((f) => ({
      venue: "hyperliquid",
      venueTradeId: f.hash,
      symbol: f.coin,
      side: f.side,
      price: f.price,
      sizeBase: f.size,
      notionalUsd: f.price * f.size,
      realizedPnlUsd: f.closedPnl,
      feeUsd: f.fee,
      at: f.time,
    })),
    fetchedAt: snapshot.fetchedAt,
  };
}

export function aggregateUnifiedAccounts(accounts: UnifiedAccountSnapshot[]) {
  return {
    equityUsd: accounts.reduce((sum, a) => sum + a.equityUsd, 0),
    availableUsd: accounts.reduce((sum, a) => sum + a.availableUsd, 0),
    marginUsedUsd: accounts.reduce((sum, a) => sum + a.marginUsedUsd, 0),
    totalNotionalUsd: accounts.reduce((sum, a) => sum + a.totalNotionalUsd, 0),
    positions: accounts.flatMap((a) => a.positions),
    openOrders: accounts.flatMap((a) => a.openOrders),
    fills: accounts.flatMap((a) => a.fills),
  };
}
