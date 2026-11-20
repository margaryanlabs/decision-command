/**
 * VETO Charts: server-side Real Trading admission policy (spot only).
 * The Paper Bot is NOT a live order authority.
 * No promise of profitability; all conditions fail closed.
 */
// Shared domain policy is typechecked both in SSR and the browser-only Charts
// project. Its process.env reads are only executed by the server-side engine.
// This ambient type declaration emits no runtime code and exposes no secrets.
declare const process: {readonly env: Readonly<Record<string,string|undefined>>};

export type LiveVenue = "binance" | "bybit" | "okx";
export type LiveMode = "testnet" | "live";
export type SpotSide = "BUY" | "SELL";
export type SpotIntent = {
  venue: LiveVenue; mode: LiveMode; symbol: string; side: SpotSide;
  quantity: string; limitPrice: string; clientOrderId: string;
  decisionId: string;
};
export type SpotQuote = { bid: number; ask: number; observedAt: number; symbol: string };
export type LiveRiskCaps = {
  maxOrderUsdt: number; maxDailyUsdt: number; maxQuoteAgeMs: number;
  maxLimitDeviationBps: number;
};
export type SpotAdmission =
  | {ok:true; intent:SpotIntent; notionalUsdt:number; notionalDecimal:string; quote:SpotQuote}
  | {ok:false; code:string};

export const SUPPORTED_SPOT_MARKETS = ["BTCUSDT","ETHUSDT","SOLUSDT"] as const;
const SYMBOLS = new Set<string>(SUPPORTED_SPOT_MARKETS);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CLIENT_ID = /^veto_[A-Za-z0-9_-]{8,24}$/;
const POSITIVE_DECIMAL = /^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,8})?$/;

/** This is a cap, not trade sizing advice. Smaller deployment settings always win. */
export const DEFAULT_LIVE_RISK_CAPS: LiveRiskCaps = Object.freeze({
  maxOrderUsdt: 25, maxDailyUsdt: 100, maxQuoteAgeMs: 3000,
  maxLimitDeviationBps: 30,
});

export function parseStrictPositiveDecimal(raw:unknown):number|null {
  if(typeof raw!=="string"||!POSITIVE_DECIMAL.test(raw))return null;
  const number=Number(raw);
  return Number.isFinite(number)&&number>0?number:null;
}
const SPOT_DECIMAL_SCALE = 100_000_000n;
const NOTIONAL_DECIMAL_SCALE = SPOT_DECIMAL_SCALE * SPOT_DECIMAL_SCALE;

function spotDecimalUnits(raw:string):bigint {
  const [whole,fraction=""]=raw.split(".");
  return BigInt(whole+fraction.padEnd(8,"0"));
}

export function admitSpotLimitOrder(
  raw: unknown, quote:SpotQuote, now:number, caps:LiveRiskCaps=DEFAULT_LIVE_RISK_CAPS,
):SpotAdmission {
  if(!raw||typeof raw!=="object"||Array.isArray(raw))
    return {ok:false,code:"INVALID_INTENT"};
  const data=raw as Record<string,unknown>;
  const keys=Object.keys(data).sort();
  if(keys.join(",")!==["clientOrderId","decisionId","limitPrice","mode","quantity","side","symbol","venue"].join(","))
    return {ok:false,code:"INVALID_FIELDS"};
  const {venue,mode,symbol,side,quantity,limitPrice,clientOrderId,decisionId}=data;
  if(venue!=="binance"&&venue!=="bybit"&&venue!=="okx")
    return {ok:false,code:"VENUE_NOT_SUPPORTED"};
  if(mode!=="testnet"&&mode!=="live")
    return {ok:false,code:"MODE_NOT_SUPPORTED"};
  if(typeof symbol!=="string"||!SYMBOLS.has(symbol))
    return {ok:false,code:"SPOT_SYMBOL_NOT_ALLOWED"};
  if(side!=="BUY"&&side!=="SELL")return {ok:false,code:"SIDE_NOT_ALLOWED"};
  if(typeof clientOrderId!=="string"||!CLIENT_ID.test(clientOrderId))
    return {ok:false,code:"INVALID_CLIENT_ORDER_ID"};
  if(typeof decisionId!=="string"||!UUID.test(decisionId))
    return {ok:false,code:"INVALID_DECISION_ID"};
  const qty=parseStrictPositiveDecimal(quantity);
  const price=parseStrictPositiveDecimal(limitPrice);
  if(qty===null||price===null)return {ok:false,code:"INVALID_QUANTITY_OR_PRICE"};
  const maxOrder=String(caps.maxOrderUsdt);
  if(parseStrictPositiveDecimal(maxOrder)===null||
     !Number.isFinite(caps.maxDailyUsdt)||caps.maxDailyUsdt<=0||
     !Number.isSafeInteger(caps.maxQuoteAgeMs)||caps.maxQuoteAgeMs<=0||
     !Number.isFinite(caps.maxLimitDeviationBps)||caps.maxLimitDeviationBps<=0)
    return {ok:false,code:"RISK_LIMITS_NOT_CONFIGURED"};
  if(!Number.isSafeInteger(now)||!Number.isSafeInteger(quote.observedAt)||
     quote.observedAt>now||now-quote.observedAt>caps.maxQuoteAgeMs||
     quote.symbol!==symbol||!Number.isFinite(quote.bid)||!Number.isFinite(quote.ask)||
     quote.bid<=0||quote.ask<=quote.bid)
    return {ok:false,code:"QUOTE_STALE_OR_INVALID"};
  // Compare the exact 16-decimal product. The floating-point projection
  // below is for the order preview only. The ledger receives the decimal.
  const notional=spotDecimalUnits(quantity as string)*spotDecimalUnits(limitPrice as string);
  if(notional<5n*NOTIONAL_DECIMAL_SCALE||notional>spotDecimalUnits(maxOrder)*SPOT_DECIMAL_SCALE)
    return {ok:false,code:"ORDER_NOTIONAL_OUTSIDE_LIMIT"};
  const fraction=String(notional%NOTIONAL_DECIMAL_SCALE).padStart(16,"0").replace(/0+$/,"");
  const notionalDecimal=String(notional/NOTIONAL_DECIMAL_SCALE)+(fraction?"."+fraction:"");
  const reference=side==="BUY"?quote.ask:quote.bid;
  if(Math.abs(price-reference)/reference*10_000>caps.maxLimitDeviationBps)
    return {ok:false,code:"PRICE_OUTSIDE_GUARD"};
  return {ok:true,intent:{
    venue,mode,symbol,side,quantity:quantity as string,limitPrice:limitPrice as string,
    clientOrderId,decisionId,
  },notionalUsdt:Number(notionalDecimal),notionalDecimal,quote};
}
/**
 * Source-controlled release certification is intentionally FALSE in this draft.
 * Environment flags alone cannot authorize REAL-MONEY orders, especially
 * while autonomous decision provenance / position safety is unverified.
 */
export const VETO_CHARTS_LIVE_EXECUTION_CERTIFIED=false;
export function liveTradingHostEnabled(mode:LiveMode):boolean{
  if(mode==="testnet")return process.env["VETO_CHARTS_EXCHANGE_TESTNET_ENABLED"]==="true";
  return VETO_CHARTS_LIVE_EXECUTION_CERTIFIED &&
         process.env["VETO_CHARTS_REAL_TRADING_ENABLED"]==="true" &&
         process.env["VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED"]==="true";
}

/** Runtime permission to reach the managed dispatch gate. Database
 * certification, client consent and risk checks still decide each order. */
export function managedLiveTradingHostEnabled(market:"spot"|"futures"):boolean{
 return process.env["VETO_CHARTS_REAL_TRADING_ENABLED"]==="true"&&
  process.env["VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED"]==="true"&&
  process.env[market==="spot"?"VETO_CHARTS_BINANCE_SPOT_AUTOMATION_ENABLED":
   "VETO_CHARTS_FUTURES_AUTOMATION_ENABLED"]==="true";
}
export function liveSpotAutomationHostEnabled():boolean{
 return managedLiveTradingHostEnabled("spot");
}
