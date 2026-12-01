/**
 * VETO Charts V75 — account input and exchange-verified watchlist gates.
 * This is validation on the consumer UI. Supabase RLS remains authoritative
 * for protecting each member's rows and subscription privileges.
 */
import {chartLinkForSavedMarket,verifyRequestedChartMarket} from "./veto-charts-v74-market-links.ts";
import type {VetoMarket} from "./veto-market-catalog.ts";

export const VETO_EMAIL_OTP_RETRY_MS=60_000;
// Supabase email templates may contain six- or eight-digit OTP codes.
// The Auth server, not frontend length checks, determines correctness.
export const VETO_EMAIL_OTP_LENGTH=8;
export const VETO_EMAIL_OTP_MIN_LENGTH=6;
export function normalizeVetoEmailOtp(value:string):string {
  return value.replace(/\D/g,"").slice(0,VETO_EMAIL_OTP_LENGTH);
}
export function isValidVetoEmailOtp(value:string):boolean {
  return (value.length===VETO_EMAIL_OTP_MIN_LENGTH||
    value.length===VETO_EMAIL_OTP_LENGTH)&&/^\d+$/.test(value);
}
export const VETO_MEMBER_WATCHLIST_LIMIT=30;

export function normalizeVetoMemberEmail(value:string):string|null {
  if(typeof value!=="string")return null;
  const email=value.trim().toLowerCase();
  if(email.length>254||email.length<6||/\s/.test(email))return null;
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))return null;
  const [local,domain]=email.split("@");
  if(!local||!domain||local.length>64||domain.length>253||domain.includes(".."))return null;
  return email;
}

export function otpRetrySeconds(deadline:number,now:number):number {
  if(!Number.isFinite(deadline)||!Number.isFinite(now))return 0;
  return Math.max(0,Math.ceil((deadline-now)/1_000));
}

export type WatchlistPrecheck="READY"|"ALREADY_SAVED"|"LIMIT_REACHED"|"UNSUPPORTED_SYMBOL";
export function watchlistPrecheck(symbol:string,favorites:readonly string[]):WatchlistPrecheck {
  if(!chartLinkForSavedMarket(symbol))return "UNSUPPORTED_SYMBOL";
  if(favorites.includes(symbol))return "ALREADY_SAVED";
  if(favorites.length>=VETO_MEMBER_WATCHLIST_LIMIT)return "LIMIT_REACHED";
  return "READY";
}

/**
 * Match the same market identity and source-verification rules as the chart
 * deep link. Never treat an entered ticker as proof of a live instrument.
 */
export function isVerifiedWatchlistMarket(symbol:string,markets:readonly VetoMarket[],
  perpOk:boolean,spotOk:boolean):boolean {
  return verifyRequestedChartMarket(symbol,markets,perpOk,spotOk)===symbol;
}
