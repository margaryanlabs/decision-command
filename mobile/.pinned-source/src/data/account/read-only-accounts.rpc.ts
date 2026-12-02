import { createServerFn } from "@tanstack/react-start";
import type { UnifiedAccountSnapshot, UnifiedPosition } from "@/domain/unified-account";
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

function emptySnapshot(venue: VenueId, accountId: string): UnifiedAccountSnapshot {
  return { venue, accountId, equityUsd: 0, availableUsd: 0, marginUsedUsd: 0, totalNotionalUsd: 0, balances: [], positions: [], openOrders: [], fills: [], fetchedAt: Date.now() };
}

async function fetchBinanceAccount(apiKey: string, apiSecret: string): Promise<UnifiedAccountSnapshot> {
  const timestamp = Date.now();
  const query = `timestamp=${timestamp}&recvWindow=5000`;
  const signature = await hmacHex(apiSecret, query);
  const response = await fetch(`https://fapi.binance.com/fapi/v3/account?${query}&signature=${signature}`, { headers: { "X-MBX-APIKEY": apiKey, Accept: "application/json" } });
  if (!response.ok) throw new Error(`Binance account request failed: ${response.status}`);
  const data = await response.json() as any;
  const snapshot = emptySnapshot("binance", "binance-usdm");
  snapshot.equityUsd = n(data.totalMarginBalance || data.totalWalletBalance);
  snapshot.availableUsd = n(data.availableBalance);
  snapshot.marginUsedUsd = n(data.totalInitialMargin);
  snapshot.balances = (data.assets ?? []).filter((a: any) => n(a.marginBalance || a.walletBalance) !== 0).map((a: any) => ({ venue: "binance" as const, asset: String(a.asset), equityUsd: n(a.marginBalance || a.walletBalance), availableUsd: n(a.availableBalance), marginUsedUsd: n(a.initialMargin) }));
  snapshot.positions = (data.positions ?? []).filter((p: any) => Math.abs(n(p.positionAmt)) > 0).map((p: any): UnifiedPosition => {
    const size = Math.abs(n(p.positionAmt)); const entry = n(p.entryPrice); const notional = Math.abs(n(p.notional, size * entry));
    return { venue: "binance", symbol: String(p.symbol).replace(/USDT$/, ""), side: n(p.positionAmt) >= 0 ? "LONG" : "SHORT", sizeBase: size, notionalUsd: notional, entryPrice: entry, markPrice: n(p.markPrice) || undefined, unrealizedPnlUsd: n(p.unrealizedProfit), leverage: n(p.leverage, 1), liquidationPrice: n(p.liquidationPrice) || undefined };
  });
  snapshot.totalNotionalUsd = snapshot.positions.reduce((sum, p) => sum + Math.abs(p.notionalUsd), 0);
  snapshot.fetchedAt = Date.now();
  return snapshot;
}

async function bybitGet(path: string, query: string, apiKey: string, apiSecret: string) {
  const timestamp = String(Date.now()); const recvWindow = "5000"; const signature = await hmacHex(apiSecret, `${timestamp}${apiKey}${recvWindow}${query}`);
  const response = await fetch(`https://api.bybit.com${path}?${query}`, { headers: { "X-BAPI-API-KEY": apiKey, "X-BAPI-SIGN": signature, "X-BAPI-TIMESTAMP": timestamp, "X-BAPI-RECV-WINDOW": recvWindow, Accept: "application/json" } });
  if (!response.ok) throw new Error(`Bybit request failed: ${response.status}`); const data = await response.json() as any; if (data.retCode !== 0) throw new Error(data.retMsg || "Bybit API error"); return data;
}

async function fetchBybitAccount(apiKey: string, apiSecret: string): Promise<UnifiedAccountSnapshot> {
  const [wallet, positions] = await Promise.all([bybitGet("/v5/account/wallet-balance", "accountType=UNIFIED", apiKey, apiSecret), bybitGet("/v5/position/list", "category=linear&settleCoin=USDT&limit=200", apiKey, apiSecret)]);
  const account = wallet.result?.list?.[0] ?? {}; const snapshot = emptySnapshot("bybit", "bybit-unified");
  snapshot.equityUsd = n(account.totalEquity); snapshot.availableUsd = n(account.totalAvailableBalance || account.totalWalletBalance); snapshot.marginUsedUsd = n(account.totalInitialMargin);
  snapshot.balances = (account.coin ?? []).filter((c: any) => n(c.usdValue || c.equity) !== 0).map((c: any) => ({ venue: "bybit" as const, asset: String(c.coin), equityUsd: n(c.usdValue || c.equity), availableUsd: n(c.availableToWithdraw || c.walletBalance), marginUsedUsd: n(c.totalPositionIM) }));
  snapshot.positions = (positions.result?.list ?? []).filter((p: any) => n(p.size) > 0).map((p: any): UnifiedPosition => ({ venue: "bybit", symbol: String(p.symbol).replace(/USDT$/, ""), side: p.side === "Sell" ? "SHORT" : "LONG", sizeBase: n(p.size), notionalUsd: Math.abs(n(p.positionValue)), entryPrice: n(p.avgPrice), markPrice: n(p.markPrice) || undefined, unrealizedPnlUsd: n(p.unrealisedPnl), leverage: n(p.leverage, 1), liquidationPrice: n(p.liqPrice) || undefined }));
  snapshot.totalNotionalUsd = snapshot.positions.reduce((sum, p) => sum + Math.abs(p.notionalUsd), 0); snapshot.fetchedAt = Date.now(); return snapshot;
}

async function okxGet(path: string, apiKey: string, apiSecret: string, passphrase: string) {
  const timestamp = new Date().toISOString(); const signature = await hmacBase64(apiSecret, `${timestamp}GET${path}`);
  const response = await fetch(`https://www.okx.com${path}`, { headers: { "OK-ACCESS-KEY": apiKey, "OK-ACCESS-SIGN": signature, "OK-ACCESS-TIMESTAMP": timestamp, "OK-ACCESS-PASSPHRASE": passphrase, Accept: "application/json" } });
  if (!response.ok) throw new Error(`OKX request failed: ${response.status}`); const data = await response.json() as any; if (data.code !== "0") throw new Error(data.msg || "OKX API error"); return data;
}

async function fetchOkxAccount(apiKey: string, apiSecret: string, passphrase: string): Promise<UnifiedAccountSnapshot> {
  const [balance, positions] = await Promise.all([okxGet("/api/v5/account/balance", apiKey, apiSecret, passphrase), okxGet("/api/v5/account/positions?instType=SWAP", apiKey, apiSecret, passphrase)]);
  const account = balance.data?.[0] ?? {}; const snapshot = emptySnapshot("okx", "okx-trading");
  snapshot.equityUsd = n(account.totalEq); snapshot.availableUsd = n(account.availEq || account.adjEq || account.totalEq); snapshot.marginUsedUsd = Math.max(0, snapshot.equityUsd - snapshot.availableUsd);
  snapshot.balances = (account.details ?? []).filter((d: any) => n(d.eqUsd || d.eq) !== 0).map((d: any) => ({ venue: "okx" as const, asset: String(d.ccy), equityUsd: n(d.eqUsd || d.eq), availableUsd: n(d.availEq || d.cashBal), marginUsedUsd: Math.max(0, n(d.eqUsd || d.eq) - n(d.availEq || d.cashBal)) }));
  snapshot.positions = (positions.data ?? []).filter((p: any) => Math.abs(n(p.pos)) > 0).map((p: any): UnifiedPosition => { const signed = n(p.pos); const side = p.posSide === "short" || (p.posSide === "net" && signed < 0) ? "SHORT" : "LONG"; return { venue: "okx", symbol: String(p.instId).replace(/-USDT-SWAP$/, ""), side, sizeBase: Math.abs(signed), notionalUsd: Math.abs(n(p.notionalUsd)), entryPrice: n(p.avgPx), markPrice: n(p.markPx) || undefined, unrealizedPnlUsd: n(p.upl), leverage: n(p.lever, 1), liquidationPrice: n(p.liqPx) || undefined }; });
  snapshot.totalNotionalUsd = snapshot.positions.reduce((sum, p) => sum + Math.abs(p.notionalUsd), 0); snapshot.fetchedAt = Date.now(); return snapshot;
}

export type ConfiguredAccountResult = { venue: Exclude<VenueId, "hyperliquid">; configured: boolean; ok: boolean; snapshot?: UnifiedAccountSnapshot; error?: string };

export const getConfiguredReadOnlyAccounts = createServerFn({ method: "GET" }).handler(async (): Promise<ConfiguredAccountResult[]> => {
  const configs = [
    { venue: "binance" as const, key: process.env.VETO_BINANCE_API_KEY, secret: process.env.VETO_BINANCE_API_SECRET },
    { venue: "bybit" as const, key: process.env.VETO_BYBIT_API_KEY, secret: process.env.VETO_BYBIT_API_SECRET },
    { venue: "okx" as const, key: process.env.VETO_OKX_API_KEY, secret: process.env.VETO_OKX_API_SECRET, passphrase: process.env.VETO_OKX_PASSPHRASE },
  ];
  return Promise.all(configs.map(async (config): Promise<ConfiguredAccountResult> => {
    const configured = Boolean(config.key && config.secret && (config.venue !== "okx" || config.passphrase)); if (!configured) return { venue: config.venue, configured: false, ok: false };
    try {
      const snapshot = config.venue === "binance" ? await fetchBinanceAccount(config.key!, config.secret!) : config.venue === "bybit" ? await fetchBybitAccount(config.key!, config.secret!) : await fetchOkxAccount(config.key!, config.secret!, config.passphrase!);
      return { venue: config.venue, configured: true, ok: true, snapshot };
    } catch (error) { return { venue: config.venue, configured: true, ok: false, error: error instanceof Error ? error.message : "Connector error" }; }
  }));
});
