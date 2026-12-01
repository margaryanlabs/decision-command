const INFO_URL = "https://api.hyperliquid.xyz/info";

export type HyperliquidPosition = {
  symbol: string;
  side: "LONG" | "SHORT";
  size: number;
  entryPrice: number;
  positionValue: number;
  unrealizedPnl: number;
  leverage: number;
  liquidationPrice?: number | undefined;
};

export type HyperliquidOrder = {
  coin: string;
  side: "BUY" | "SELL";
  price: number;
  size: number;
  orderType: string;
  reduceOnly: boolean;
  timestamp: number;
};

export type HyperliquidFill = {
  coin: string;
  side: "BUY" | "SELL";
  direction: string;
  price: number;
  size: number;
  closedPnl: number;
  fee: number;
  time: number;
  hash?: string | undefined;
};

export type HyperliquidAccountSnapshot = {
  address: string;
  accountValue: number;
  withdrawable: number;
  totalNotional: number;
  marginUsed: number;
  positions: HyperliquidPosition[];
  openOrders: HyperliquidOrder[];
  fills: HyperliquidFill[];
  fetchedAt: number;
};

type HyperliquidPositionRow = {
  position?: {
    coin?: unknown;
    szi?: unknown;
    entryPx?: unknown;
    positionValue?: unknown;
    unrealizedPnl?: unknown;
    leverage?: { value?: unknown } | null;
    liquidationPx?: unknown;
  } | null;
};

type HyperliquidClearinghouseState = {
  assetPositions?: HyperliquidPositionRow[] | null;
  marginSummary?: {
    accountValue?: unknown;
    totalNtlPos?: unknown;
    totalMarginUsed?: unknown;
  } | null;
  withdrawable?: unknown;
};

type HyperliquidOpenOrderRow = {
  coin?: unknown;
  side?: unknown;
  limitPx?: unknown;
  sz?: unknown;
  orderType?: unknown;
  reduceOnly?: unknown;
  timestamp?: unknown;
};

type HyperliquidFillRow = {
  coin?: unknown;
  side?: unknown;
  dir?: unknown;
  px?: unknown;
  sz?: unknown;
  closedPnl?: unknown;
  fee?: unknown;
  time?: unknown;
  hash?: unknown;
};

export function isHyperliquidAddress(value: string) {
  return /^0x[a-fA-F0-9]{40}$/.test(value.trim());
}

async function info<T>(body: Record<string, unknown>): Promise<T> {
  const response = await fetch(INFO_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Hyperliquid info ${response.status}`);
  return response.json() as Promise<T>;
}

function n(value: unknown, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export async function fetchHyperliquidAccount(address: string): Promise<HyperliquidAccountSnapshot> {
  const user = address.trim();
  if (!isHyperliquidAddress(user)) throw new Error("Invalid Hyperliquid address");

  const [state, openOrders, fills] = await Promise.all([
    info<HyperliquidClearinghouseState>({ type: "clearinghouseState", user }),
    info<HyperliquidOpenOrderRow[]>({ type: "frontendOpenOrders", user }),
    info<HyperliquidFillRow[]>({ type: "userFills", user, aggregateByTime: true }),
  ]);

  const positions: HyperliquidPosition[] = (state.assetPositions ?? []).map((entry) => {
    const p = entry.position ?? {};
    const signedSize = n(p.szi);
    return {
      symbol: String(p.coin ?? ""),
      side: signedSize >= 0 ? "LONG" : "SHORT",
      size: Math.abs(signedSize),
      entryPrice: n(p.entryPx),
      positionValue: n(p.positionValue),
      unrealizedPnl: n(p.unrealizedPnl),
      leverage: n(p.leverage?.value, 1),
      liquidationPrice: p.liquidationPx == null ? undefined : n(p.liquidationPx),
    };
  });

  return {
    address: user,
    accountValue: n(state?.marginSummary?.accountValue),
    withdrawable: n(state?.withdrawable),
    totalNotional: n(state?.marginSummary?.totalNtlPos),
    marginUsed: n(state?.marginSummary?.totalMarginUsed),
    positions,
    openOrders: openOrders.map((o) => ({
      coin: String(o.coin ?? ""),
      side: o.side === "B" ? "BUY" : "SELL",
      price: n(o.limitPx),
      size: n(o.sz),
      orderType: String(o.orderType ?? "Unknown"),
      reduceOnly: Boolean(o.reduceOnly),
      timestamp: n(o.timestamp),
    })),
    fills: fills.map((f) => ({
      coin: String(f.coin ?? ""),
      side: f.side === "B" ? "BUY" : "SELL",
      direction: String(f.dir ?? ""),
      price: n(f.px),
      size: n(f.sz),
      closedPnl: n(f.closedPnl),
      fee: n(f.fee),
      time: n(f.time),
      hash: f.hash ? String(f.hash) : undefined,
    })),
    fetchedAt: Date.now(),
  };
}
