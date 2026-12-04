export type VenueId = "hyperliquid" | "binance" | "bybit" | "okx";
export type PermissionScope = "MARKET_READ" | "ACCOUNT_READ" | "TRADE";
export type ConnectorHealth = "DISCONNECTED" | "CONNECTING" | "HEALTHY" | "DEGRADED" | "STALE";
export type OrderLifecycleStatus = "DRAFT" | "REVIEWED" | "SUBMITTING" | "ACKNOWLEDGED" | "PARTIALLY_FILLED" | "FILLED" | "CANCEL_PENDING" | "CANCELLED" | "REJECTED" | "RECONCILIATION_REQUIRED";

export type VenueCapability = {
  id: VenueId;
  label: string;
  marketData: boolean;
  accountRead: boolean;
  trading: boolean;
  withdrawals: false;
};

export type CredentialDescriptor = {
  venue: VenueId;
  scopes: PermissionScope[];
  fingerprint?: string | undefined;
  createdAt: number;
  lastVerifiedAt?: number | undefined;
};

export type NormalizedOrderDraft = {
  clientOrderId: string;
  decisionId?: string | undefined;
  venue: VenueId;
  symbol: string;
  side: "BUY" | "SELL";
  type: "MARKET" | "LIMIT" | "STOP" | "STOP_LIMIT";
  quantityUsd: number;
  limitPrice?: number | undefined;
  stopPrice?: number | undefined;
  reduceOnly: boolean;
  leverage?: number | undefined;
  createdAt: number;
};

export type OrderLifecycleEvent = {
  id: string;
  clientOrderId: string;
  venueOrderId?: string | undefined;
  status: OrderLifecycleStatus;
  at: number;
  source: "VETO" | "VENUE" | "RECONCILER";
  detail?: string | undefined;
};

export type ReconciliationFinding = {
  clientOrderId: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  code: "MISSING_AT_VENUE" | "UNKNOWN_VENUE_ORDER" | "STATUS_DIVERGENCE" | "FILL_DIVERGENCE" | "STALE_ACK";
  detail: string;
};

export interface ExchangeAdapter {
  readonly venue: VenueId;
  readonly capabilities: VenueCapability;
  health(): Promise<{ status: ConnectorHealth; latencyMs?: number; checkedAt: number }>;
  normalizeSymbol(symbol: string): string;
  fetchAccount?(): Promise<unknown>;
  fetchOpenOrders?(): Promise<unknown[]>;
  fetchRecentFills?(): Promise<unknown[]>;
  submitOrder?(order: NormalizedOrderDraft, idempotencyKey: string): Promise<{ venueOrderId: string; acceptedAt: number }>;
  cancelOrder?(venueOrderId: string, idempotencyKey: string): Promise<void>;
}

export const VENUE_CAPABILITIES: VenueCapability[] = [
  { id: "hyperliquid", label: "Hyperliquid", marketData: true, accountRead: true, trading: false, withdrawals: false },
  { id: "binance", label: "Binance", marketData: true, accountRead: false, trading: false, withdrawals: false },
  { id: "bybit", label: "Bybit", marketData: true, accountRead: false, trading: false, withdrawals: false },
  { id: "okx", label: "OKX", marketData: true, accountRead: false, trading: false, withdrawals: false },
];

export function createClientOrderId(input: Pick<NormalizedOrderDraft, "venue" | "symbol" | "side">) {
  return `veto_${input.venue}_${input.symbol}_${input.side}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createIdempotencyKey(order: NormalizedOrderDraft) {
  const stable = [order.clientOrderId, order.venue, order.symbol, order.side, order.type, order.quantityUsd, order.limitPrice ?? "", order.stopPrice ?? "", order.reduceOnly].join("|");
  let hash = 2166136261;
  for (let i = 0; i < stable.length; i += 1) hash = Math.imul(hash ^ stable.charCodeAt(i), 16777619);
  return `veto_${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

export function transitionAllowed(from: OrderLifecycleStatus, to: OrderLifecycleStatus) {
  const allowed: Record<OrderLifecycleStatus, OrderLifecycleStatus[]> = {
    DRAFT: ["REVIEWED", "REJECTED"], REVIEWED: ["SUBMITTING", "REJECTED"], SUBMITTING: ["ACKNOWLEDGED", "REJECTED", "RECONCILIATION_REQUIRED"],
    ACKNOWLEDGED: ["PARTIALLY_FILLED", "FILLED", "CANCEL_PENDING", "REJECTED", "RECONCILIATION_REQUIRED"], PARTIALLY_FILLED: ["PARTIALLY_FILLED", "FILLED", "CANCEL_PENDING", "RECONCILIATION_REQUIRED"],
    FILLED: [], CANCEL_PENDING: ["CANCELLED", "PARTIALLY_FILLED", "FILLED", "RECONCILIATION_REQUIRED"], CANCELLED: [], REJECTED: [], RECONCILIATION_REQUIRED: ["ACKNOWLEDGED", "PARTIALLY_FILLED", "FILLED", "CANCELLED", "REJECTED"],
  };
  return allowed[from].includes(to);
}
