/** Educational, browser-tab-local cash-only paper simulator.
 *
 * Completely separate from VETO execution authority, server Paper/Forward
 * ledgers and any exchange account. Uses the actually observed public
 * Hyperliquid indicative mark, never an invented price or VETO trade signal.
 */
import { marketEvidenceFresh } from "./evidence-freshness.ts";
import type { MarketSnapshot } from "./trading.ts";
import { isProductionDecisionSymbol, type ProductionDecisionSymbol } from "./instrument-identity.ts";

export const PAPER_STARTING_CASH = [100, 1000, 10_000, 100_000, 1_000_000] as const;
export const PAPER_FEE_BPS = 10;
export const PAPER_SLIPPAGE_BPS = 5;
export const PAPER_MAX_EXPOSURE_FRACTION = 0.25;
export const PAPER_MAX_EVENTS = 100;
export type PaperAction = "BUY" | "CLOSE";
export type PaperFill = {
  action: PaperAction;
  at: string;
  quoteObservedAt: string;
  symbol: ProductionDecisionSymbol;
  provider: "HYPERLIQUID";
  quotePrice: number;
  modeledFillPrice: number;
  quantity: number;
  grossNotionalUsd: number;
  feeUsd: number;
  cashAfterUsd: number;
  quantityAfter: number;
  equityAtFillUsd: number;
  realizedNetPnlUsd: number;
};
export type PaperSession = {
  schema: 1;
  id: string;
  symbol: ProductionDecisionSymbol;
  startedAt: string;
  initialCashUsd: number;
  cashUsd: number;
  quantity: number;
  costBasisUsd: number;
  totalFeesUsd: number;
  realizedNetPnlUsd: number;
  fills: PaperFill[];
};
type Rejection = { ok: false; reason: string };
type Acceptance = { ok: true; session: PaperSession };
export type PaperResult = Rejection | Acceptance;

function finiteNonNegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}
export function beginPaperSession(symbol: string, balance: number, now: number): PaperSession {
  if (!isProductionDecisionSymbol(symbol) || !PAPER_STARTING_CASH.some(value => value === balance) ||
    !Number.isFinite(now) || now < 1) throw new Error("INVALID_PAPER_SESSION");
  return {
    schema: 1, id: String(now) + ":" + symbol, symbol: symbol as ProductionDecisionSymbol,
    startedAt: new Date(now).toISOString(), initialCashUsd: balance, cashUsd: balance,
    quantity: 0, costBasisUsd: 0, totalFeesUsd: 0, realizedNetPnlUsd: 0, fills: [],
  };
}

/** Browser storage is a convenience, never immutable or server-verified proof. */
export function readPaperSession(value: unknown, symbol: string): PaperSession | null {
  if (typeof value !== "object" || !value || Array.isArray(value)) return null;
  const s = value as Record<string, unknown>;
  if (s["schema"] !== 1 || s["symbol"] !== symbol || !isProductionDecisionSymbol(symbol) ||
    typeof s["id"] !== "string" || s["id"].length > 90 ||
    typeof s["startedAt"] !== "string" || !Number.isFinite(Date.parse(s["startedAt"])) ||
    !PAPER_STARTING_CASH.some(v => v === s["initialCashUsd"]) ||
    ![s["cashUsd"], s["quantity"], s["costBasisUsd"], s["totalFeesUsd"]].every(finiteNonNegative) ||
    typeof s["realizedNetPnlUsd"] !== "number" || !Number.isFinite(s["realizedNetPnlUsd"]) ||
    !Array.isArray(s["fills"]) || s["fills"].length > PAPER_MAX_EVENTS) return null;
  let previous = Date.parse(s["startedAt"]);
  for (const fill of s["fills"] as unknown[]) {
    if (typeof fill !== "object" || !fill || Array.isArray(fill)) return null;
    const f = fill as Record<string, unknown>;
    if (!["BUY", "CLOSE"].includes(String(f["action"])) || f["symbol"] !== symbol ||
      f["provider"] !== "HYPERLIQUID" || typeof f["at"] !== "string" ||
      typeof f["quoteObservedAt"] !== "string" || !Number.isFinite(Date.parse(f["at"])) ||
      !Number.isFinite(Date.parse(f["quoteObservedAt"])) || Date.parse(f["at"]) <= previous ||
      !["quotePrice", "modeledFillPrice", "quantity", "grossNotionalUsd", "feeUsd", "cashAfterUsd",
        "quantityAfter", "equityAtFillUsd"].every(k => finiteNonNegative(f[k])) ||
      typeof f["realizedNetPnlUsd"] !== "number" || !Number.isFinite(f["realizedNetPnlUsd"])) return null;
    previous = Date.parse(f["at"]);
  }
  return s as PaperSession;
}

export function paperQuoteTrusted(market: MarketSnapshot | undefined, connection: string, now: number, symbol: string) {
  return Boolean(market && market.symbol === symbol && marketEvidenceFresh(market, connection, now));
}
export function paperMarkedEquity(session: PaperSession, mark: MarketSnapshot | undefined, connection: string, now: number) {
  if (session.quantity === 0) return session.cashUsd;
  return paperQuoteTrusted(mark, connection, now, session.symbol)
    ? session.cashUsd + session.quantity * mark!.price
    : null;
}

/** Cash-funded synthetic long on an indicative mark, no deliverable spot, short, leverage or order API. */
export function executePaperFill(
  session: PaperSession, action: PaperAction, notionalUsd: number | null,
  quote: MarketSnapshot | undefined, connection: string, now: number,
): PaperResult {
  if (!paperQuoteTrusted(quote, connection, now, session.symbol))
    return { ok: false, reason: "MARKET_QUOTE_NOT_FRESH" };
  if (!Number.isFinite(now) || now <= Date.parse(session.startedAt) ||
    (session.fills.length > 0 && now <= Date.parse(session.fills.at(-1)!.at)))
    return { ok: false, reason: "INVALID_EVENT_ORDER" };
  if (session.fills.length >= PAPER_MAX_EVENTS) return { ok: false, reason: "SESSION_LIMIT_REACHED" };
  if (action !== "BUY" && action !== "CLOSE") return { ok: false, reason: "INVALID_ACTION" };
  if (action === "BUY" && (!Number.isFinite(notionalUsd) || notionalUsd === null || notionalUsd < 1))
    return { ok: false, reason: "INVALID_NOTIONAL" };
  if (action === "CLOSE" && session.quantity <= 0)
    return { ok: false, reason: "NO_OPEN_PAPER_POSITION" };

  const price = quote!.price;
  const feeRate = PAPER_FEE_BPS / 10_000;
  const slipRate = PAPER_SLIPPAGE_BPS / 10_000;
  const fillPrice = price * (action === "BUY" ? 1 + slipRate : 1 - slipRate);
  const currentEquity = session.cashUsd + session.quantity * price;
  let nextCash = session.cashUsd, nextQty = session.quantity, nextBasis = session.costBasisUsd;
  let nextRealized = session.realizedNetPnlUsd;
  let qty: number, notional: number;
  if (action === "BUY") {
    notional = notionalUsd!;
    qty = notional / fillPrice;
    const fee = notional * feeRate;
    const currentExposure = session.quantity * price;
    if (currentExposure + notional > currentEquity * PAPER_MAX_EXPOSURE_FRACTION + 1e-7)
      return { ok: false, reason: "PAPER_EXPOSURE_LIMIT" };
    if (notional + fee > session.cashUsd + 1e-7)
      return { ok: false, reason: "INSUFFICIENT_PAPER_CASH" };
    nextCash = session.cashUsd - notional - fee;
    nextQty = session.quantity + qty;
    nextBasis = session.costBasisUsd + notional + fee;
  } else {
    qty = session.quantity;
    notional = qty * fillPrice;
    const fee = notional * feeRate;
    nextCash = session.cashUsd + notional - fee;
    nextQty = 0;
    nextBasis = 0;
    nextRealized += notional - fee - session.costBasisUsd;
  }
  const fee = notional * feeRate;
  if (![fillPrice, qty, notional, nextCash, nextQty, nextBasis, nextRealized].every(Number.isFinite) ||
      nextCash < -1e-7) return { ok: false, reason: "INVALID_PAPER_CALCULATION" };
  const fill: PaperFill = {
    action, at: new Date(now).toISOString(),
    quoteObservedAt: new Date(quote!.provenance!.priceObservedAt!).toISOString(),
    symbol: session.symbol, provider: "HYPERLIQUID", quotePrice: price,
    modeledFillPrice: fillPrice, quantity: qty, grossNotionalUsd: notional,
    feeUsd: fee, cashAfterUsd: Math.max(0, nextCash), quantityAfter: nextQty,
    equityAtFillUsd: Math.max(0, nextCash) + nextQty * price,
    realizedNetPnlUsd: nextRealized,
  };
  return { ok: true, session: {
    ...session, cashUsd: Math.max(0, nextCash), quantity: nextQty,
    costBasisUsd: nextBasis, totalFeesUsd: session.totalFeesUsd + fee,
    realizedNetPnlUsd: nextRealized, fills: [...session.fills, fill],
  }};
}
