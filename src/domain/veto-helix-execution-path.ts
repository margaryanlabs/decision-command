/**
 * Advisory ONLY: market path inventory, not a user entitlement or order grant.
 * Mirrors the existing managed-bot server boundary as of 2026-11-23:
 * - Binance Spot / Binance USD-M BTCUSDT ETHUSDT SOLUSDT have managed
 *   execution code paths, still requiring membership, owner credential,
 *   exchange permissions, risk, exact release, host flags & consent.
 * - COIN-M and the other venue markets are read-only discovery for HELIX.
 * NEVER use this mapping to authorize orders or infer a connected account.
 */
import type { HelixInstrument,HelixSegment,HelixVenue } from "./veto-helix-market-universe.ts";

export type HelixExecutionPath = {
  status:"CONDITIONAL_SERVER_PATH"|"RESEARCH_DISCOVERY";
  requiresOwnerVerification:true;
  authorizedForLive:false;
  serverMarket:"spot"|"futures"|null;
  reason:"MANAGED_BINANCE_SPOT"|"MANAGED_BINANCE_USDM"|"MARKET_NOT_IN_MANAGED_BOT";
};
const allowedSpot=new Set(["BTCUSDT","ETHUSDT","SOLUSDT"]);
const allowedUsdM=new Set(["BTCUSDT","ETHUSDT","SOLUSDT"]);

export function helixExecutionPath(item:HelixInstrument):HelixExecutionPath {
  if(item.venue==="binance"&&item.segment==="spot"&&item.contractType==="SPOT"&&
    allowedSpot.has(item.symbol)&&item.base+"USDT"===item.symbol&&
    item.quote==="USDT"&&item.settlement===null)
    return {
      status:"CONDITIONAL_SERVER_PATH",requiresOwnerVerification:true,
      authorizedForLive:false,serverMarket:"spot",reason:"MANAGED_BINANCE_SPOT",
    };
  if(item.venue==="binance"&&item.segment==="usd_m"&&
    item.contractType==="PERPETUAL"&&allowedUsdM.has(item.symbol)&&
    item.base+"USDT"===item.symbol&&
    item.settlement==="USDT"&&item.quote==="USDT")
    return {
      status:"CONDITIONAL_SERVER_PATH",requiresOwnerVerification:true,
      authorizedForLive:false,serverMarket:"futures",reason:"MANAGED_BINANCE_USDM",
    };
  return {
    status:"RESEARCH_DISCOVERY",requiresOwnerVerification:true,
    authorizedForLive:false,serverMarket:null,reason:"MARKET_NOT_IN_MANAGED_BOT",
  };
}

/** Clear matrix for design/QA; never a summary of per-account LIVE permissions. */
export function helixExecutionPathMatrix():ReadonlyArray<{
  venue:HelixVenue;segment:HelixSegment;
  path:"CONDITIONAL"|"DISCOVERY";
}> {
  return [
    {venue:"binance",segment:"spot",path:"CONDITIONAL"},
    {venue:"binance",segment:"usd_m",path:"CONDITIONAL"},
    {venue:"binance",segment:"coin_m",path:"DISCOVERY"},
    {venue:"bybit",segment:"spot",path:"DISCOVERY"},
    {venue:"bybit",segment:"usd_m",path:"DISCOVERY"},
    {venue:"bybit",segment:"coin_m",path:"DISCOVERY"},
    {venue:"okx",segment:"spot",path:"DISCOVERY"},
    {venue:"okx",segment:"usd_m",path:"DISCOVERY"},
    {venue:"okx",segment:"coin_m",path:"DISCOVERY"},
  ];
}
