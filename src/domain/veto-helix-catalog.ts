/**
 * HELIX venue integration contract — intentionally fail-closed.
 * Existing account observer is Hyperliquid public-address READ ONLY.
 * Binance / Bybit / OKX connections are NOT implemented or authorized here.
 * Actual server-side credential vault, order placement, reconciliation,
 * per-venue subaccounts and kill-switch require separate review.
 */
export type HelixVenueId = "BINANCE_USDM" | "BYBIT_LINEAR" | "OKX_SWAP" | "HYPERLIQUID_PERP";
export type HelixVenueStage = "READ_ONLY_OBSERVER" | "PLANNED_CONNECTOR";
export type HelixVenue = {
  id: HelixVenueId;
  name: string;
  market: string;
  stage: HelixVenueStage;
  publicReadOnly: boolean;
  paperExecutionVerified: false;
  liveExecutionVerified: false;
};
export const HELIX_VENUES: readonly HelixVenue[] = Object.freeze([
  Object.freeze({id:"BINANCE_USDM",name:"Binance",market:"USDⓈ-M Futures",
    stage:"PLANNED_CONNECTOR",publicReadOnly:false,
    paperExecutionVerified:false,liveExecutionVerified:false}),
  Object.freeze({id:"BYBIT_LINEAR",name:"Bybit",market:"USDT Perpetual",
    stage:"PLANNED_CONNECTOR",publicReadOnly:false,
    paperExecutionVerified:false,liveExecutionVerified:false}),
  Object.freeze({id:"OKX_SWAP",name:"OKX",market:"USDT Swap",
    stage:"PLANNED_CONNECTOR",publicReadOnly:false,
    paperExecutionVerified:false,liveExecutionVerified:false}),
  Object.freeze({id:"HYPERLIQUID_PERP",name:"Hyperliquid",market:"Perpetual",
    stage:"READ_ONLY_OBSERVER",publicReadOnly:true,
    paperExecutionVerified:false,liveExecutionVerified:false}),
]);
export type HelixVenuePreflight = {
  venue:HelixVenueId; mode:"PAPER"|"LIVE";
  status:"BLOCKED";
  reason:"CONNECTOR_NOT_VERIFIED"|"PAPER_LEDGER_NOT_BOUND"|"LIVE_TRADING_DISABLED";
  ordersAllowed:false;
  apiKeysAcceptedInBrowser:false;
};
/**
 * Future verified venue integrations MUST go via authenticated server policy,
 * not by modifying this client-facing descriptor or browser feature flags.
 */
export function helixVenuePreflight(venue:HelixVenueId,mode:"PAPER"|"LIVE"):HelixVenuePreflight {
  const match=HELIX_VENUES.find(v=>v.id===venue);
  return {venue,mode,status:"BLOCKED",ordersAllowed:false,apiKeysAcceptedInBrowser:false,
    reason:mode==="LIVE"?"LIVE_TRADING_DISABLED":
      match?.stage==="READ_ONLY_OBSERVER"?"PAPER_LEDGER_NOT_BOUND":"CONNECTOR_NOT_VERIFIED"};
}

export type HelixBotId = "VELOCITY" | "RANGE_BREAK" | "MEAN_RETURN" | "GUARDED_FUSION" | "HELIX";
export type HelixBot = {
  id:HelixBotId; label:string; subtitle:string;
  protocol:string; category:"STANDARD_PAPER"|"HELIX_PRIVATE";
  activeAsHelix:false; verifiedAlpha:false;
};
export const HELIX_BOT_CATALOG:readonly HelixBot[]=Object.freeze([
  Object.freeze({id:"VELOCITY",label:"Velocity",subtitle:"Trend momentum",
    protocol:"MOMENTUM",category:"STANDARD_PAPER",activeAsHelix:false,verifiedAlpha:false}),
  Object.freeze({id:"RANGE_BREAK",label:"Range Break",subtitle:"Breakout confirmation",
    protocol:"BREAKOUT",category:"STANDARD_PAPER",activeAsHelix:false,verifiedAlpha:false}),
  Object.freeze({id:"MEAN_RETURN",label:"Mean Return",subtitle:"Range reversion",
    protocol:"MEAN_REVERSION",category:"STANDARD_PAPER",activeAsHelix:false,verifiedAlpha:false}),
  Object.freeze({id:"GUARDED_FUSION",label:"Guarded Fusion",subtitle:"L2 evidence-gated paper",
    protocol:"VETO_GUARDED",category:"STANDARD_PAPER",activeAsHelix:false,verifiedAlpha:false}),
  Object.freeze({id:"HELIX",label:"HELIX Private",subtitle:"Adaptive research and risk command",
    protocol:"HELIX_RESEARCH_V1",category:"HELIX_PRIVATE",activeAsHelix:false,verifiedAlpha:false}),
]);
export const HELIX_MEMBERSHIP_PROPOSAL = Object.freeze({
  tier:"HELIX_PRIVATE",
  monthlyUsd:149,
  foundingMonthlyUsd:129,
  foundingSeats:100,
  uniqueFirstYearMemberCap:500,
  checkoutEnabled:false,
  paymentProviderIntegrated:false,
  realTradingEnabled:false,
  independentAlphaValidated:false,
  status:"PREVIEW_ONLY",
} as const);
