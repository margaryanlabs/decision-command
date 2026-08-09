import { createServerFn } from "@tanstack/react-start";
import type { ConsolidatedLedgerEvent } from "@/domain/consolidated-ledger";
import type { VenueId } from "@/domain/execution-infra";

const n = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

async function hmacHex(secret: string, payload: string) {
  const { createHmac } = await import("node:crypto");
  return createHmac("sha256", secret).update(payload).digest("hex");
}

async function hmacBase64(secret: string, payload: string) {
  const { createHmac } = await import("node:crypto");
  return createHmac("sha256", secret).update(payload).digest("base64");
}

async function fetchBinanceLedger(apiKey: string, apiSecret: string): Promise<ConsolidatedLedgerEvent[]> {
  const timestamp = Date.now();
  const query = `limit=1000&timestamp=${timestamp}&recvWindow=5000`;
  const signature = await hmacHex(apiSecret, query);
  const response = await fetch(`https://fapi.binance.com/fapi/v1/income?${query}&signature=${signature}`, {
    headers: { "X-MBX-APIKEY": apiKey, Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`Binance income history failed: ${response.status}`);
  const rows = await response.json() as any[];
  return rows.flatMap((row, index): ConsolidatedLedgerEvent[] => {
    const income = n(row.income);
    const incomeType = String(row.incomeType ?? "");
    if (!income || !["REALIZED_PNL", "COMMISSION", "FUNDING_FEE"].includes(incomeType)) return [];
    return [{
      id: `binance:${row.tranId ?? `${row.time}:${index}`}:${incomeType}`,
      venue: "binance",
      type: incomeType === "REALIZED_PNL" ? "REALIZED_PNL" : incomeType === "COMMISSION" ? "FEE" : "FUNDING",
      symbol: row.symbol ? String(row.symbol).replace(/USDT$/, "") : undefined,
      realizedPnlUsd: incomeType === "REALIZED_PNL" ? income : 0,
      feeUsd: incomeType === "COMMISSION" ? Math.abs(income) : 0,
      fundingUsd: incomeType === "FUNDING_FEE" ? income : 0,
      at: n(row.time, Date.now()),
      source: "VENUE_HISTORY",
    }];
  });
}

async function bybitGet(path: string, query: string, apiKey: string, apiSecret: string) {
  const timestamp = String(Date.now());
  const recvWindow = "5000";
  const signature = await hmacHex(apiSecret, `${timestamp}${apiKey}${recvWindow}${query}`);
  const response = await fetch(`https://api.bybit.com${path}?${query}`, {
    headers: { "X-BAPI-API-KEY": apiKey, "X-BAPI-SIGN": signature, "X-BAPI-TIMESTAMP": timestamp, "X-BAPI-RECV-WINDOW": recvWindow, Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`Bybit execution history failed: ${response.status}`);
  const data = await response.json() as any;
  if (data.retCode !== 0) throw new Error(data.retMsg || "Bybit API error");
  return data;
}

async function fetchBybitLedger(apiKey: string, apiSecret: string): Promise<ConsolidatedLedgerEvent[]> {
  const data = await bybitGet("/v5/execution/list", "category=linear&limit=100", apiKey, apiSecret);
  return (data.result?.list ?? []).filter((row: any) => row.execType === "Trade").map((row: any): ConsolidatedLedgerEvent => ({
    id: `bybit:${row.execId}`,
    venue: "bybit",
    type: "FILL",
    symbol: String(row.symbol ?? "").replace(/USDT$/, ""),
    side: row.side === "Sell" ? "SELL" : "BUY",
    price: n(row.execPrice),
    sizeBase: n(row.execQty),
    notionalUsd: n(row.execValue, n(row.execPrice) * n(row.execQty)),
    realizedPnlUsd: 0,
    feeUsd: Math.abs(n(row.execFee)),
    fundingUsd: 0,
    at: n(row.execTime, Date.now()),
    source: "VENUE_HISTORY",
  }));
}

async function okxGet(path: string, apiKey: string, apiSecret: string, passphrase: string) {
  const timestamp = new Date().toISOString();
  const signature = await hmacBase64(apiSecret, `${timestamp}GET${path}`);
  const response = await fetch(`https://www.okx.com${path}`, {
    headers: { "OK-ACCESS-KEY": apiKey, "OK-ACCESS-SIGN": signature, "OK-ACCESS-TIMESTAMP": timestamp, "OK-ACCESS-PASSPHRASE": passphrase, Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`OKX fill history failed: ${response.status}`);
  const data = await response.json() as any;
  if (data.code !== "0") throw new Error(data.msg || "OKX API error");
  return data;
}

async function fetchOkxLedger(apiKey: string, apiSecret: string, passphrase: string): Promise<ConsolidatedLedgerEvent[]> {
  const data = await okxGet("/api/v5/trade/fills-history?instType=SWAP&limit=100", apiKey, apiSecret, passphrase);
  return (data.data ?? []).map((row: any): ConsolidatedLedgerEvent => ({
    id: `okx:${row.tradeId ?? row.billId ?? `${row.ts}:${row.ordId}`}`,
    venue: "okx",
    type: "FILL",
    symbol: String(row.instId ?? "").replace(/-USDT-SWAP$/, ""),
    side: row.side === "sell" ? "SELL" : "BUY",
    price: n(row.fillPx),
    sizeBase: Math.abs(n(row.fillSz)),
    notionalUsd: Math.abs(n(row.fillPx) * n(row.fillSz)),
    realizedPnlUsd: n(row.fillPnl || row.pnl),
    feeUsd: Math.abs(n(row.fee)),
    fundingUsd: 0,
    at: n(row.ts, Date.now()),
    source: "VENUE_HISTORY",
  }));
}

export type VenueLedgerResult = {
  venue: Exclude<VenueId, "hyperliquid">;
  configured: boolean;
  ok: boolean;
  events: ConsolidatedLedgerEvent[];
  error?: string;
};

export const getConfiguredVenueLedger = createServerFn({ method: "GET" }).handler(async (): Promise<VenueLedgerResult[]> => {
  const configs = [
    { venue: "binance" as const, key: process.env.VETO_BINANCE_API_KEY, secret: process.env.VETO_BINANCE_API_SECRET },
    { venue: "bybit" as const, key: process.env.VETO_BYBIT_API_KEY, secret: process.env.VETO_BYBIT_API_SECRET },
    { venue: "okx" as const, key: process.env.VETO_OKX_API_KEY, secret: process.env.VETO_OKX_API_SECRET, passphrase: process.env.VETO_OKX_PASSPHRASE },
  ];
  return Promise.all(configs.map(async (config): Promise<VenueLedgerResult> => {
    const configured = Boolean(config.key && config.secret && (config.venue !== "okx" || config.passphrase));
    if (!configured) return { venue: config.venue, configured: false, ok: false, events: [] };
    try {
      const events = config.venue === "binance"
        ? await fetchBinanceLedger(config.key!, config.secret!)
        : config.venue === "bybit"
          ? await fetchBybitLedger(config.key!, config.secret!)
          : await fetchOkxLedger(config.key!, config.secret!, config.passphrase!);
      return { venue: config.venue, configured: true, ok: true, events };
    } catch (error) {
      return { venue: config.venue, configured: true, ok: false, events: [], error: error instanceof Error ? error.message : "Ledger connector error" };
    }
  }));
});
