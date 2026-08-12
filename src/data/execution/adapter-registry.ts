import type { ConnectorHealth, ExchangeAdapter, VenueCapability, VenueId } from "@/domain/execution-infra";

const HL_INFO = "https://api.hyperliquid.xyz/info";

const READ_ONLY: Record<VenueId, VenueCapability> = {
  hyperliquid: { id: "hyperliquid", label: "Hyperliquid", marketData: true, accountRead: true, trading: false, withdrawals: false },
  binance: { id: "binance", label: "Binance", marketData: true, accountRead: false, trading: false, withdrawals: false },
  bybit: { id: "bybit", label: "Bybit", marketData: true, accountRead: false, trading: false, withdrawals: false },
  okx: { id: "okx", label: "OKX", marketData: true, accountRead: false, trading: false, withdrawals: false },
};

async function timedHealth(url: string, init?: RequestInit) {
  const started = performance.now();
  try {
    const response = await fetch(url, init);
    const latencyMs = Math.round(performance.now() - started);
    const status: ConnectorHealth = response.ok ? (latencyMs > 1500 ? "DEGRADED" : "HEALTHY") : "DEGRADED";
    return { status, latencyMs, checkedAt: Date.now() };
  } catch {
    return { status: "STALE" as const, checkedAt: Date.now() };
  }
}

export const hyperliquidReadOnlyAdapter: ExchangeAdapter = {
  venue: "hyperliquid",
  capabilities: READ_ONLY.hyperliquid,
  normalizeSymbol: (symbol) => symbol.replace("/USDT", "").replace("-PERP", "").toUpperCase(),
  health: () => timedHealth(HL_INFO, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "meta" }) }),
};

function placeholderAdapter(venue: Exclude<VenueId, "hyperliquid">): ExchangeAdapter {
  return {
    venue,
    capabilities: READ_ONLY[venue],
    normalizeSymbol: (symbol) => symbol.toUpperCase(),
    health: async () => ({ status: "DISCONNECTED", checkedAt: Date.now() }),
  };
}

const REGISTRY: Record<VenueId, ExchangeAdapter> = {
  hyperliquid: hyperliquidReadOnlyAdapter,
  binance: placeholderAdapter("binance"),
  bybit: placeholderAdapter("bybit"),
  okx: placeholderAdapter("okx"),
};

export function getExchangeAdapter(venue: VenueId) { return REGISTRY[venue]; }
export function listExchangeAdapters() { return Object.values(REGISTRY); }
