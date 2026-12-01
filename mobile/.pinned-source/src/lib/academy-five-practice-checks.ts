/**
 * Source-grounded, deterministic Academy exercises for five educational labs.
 * These produce understanding checks, never recommendations, trading signals,
 * evidence of skill or credentials.
 */
export type BinaryChoice = "yes" | "no";
export type ThreeWayChoice = "first" | "second" | "equal";

export function bankBReserveIncrease(reserves:number):BinaryChoice|null {
  return Number.isFinite(reserves)?reserves>0?"yes":"no":null;
}

export function whichIsHigher(first:number,second:number):ThreeWayChoice|null {
  if(!Number.isFinite(first)||!Number.isFinite(second))return null;
  const delta=first-second;
  if(Math.abs(delta)<1e-9)return "equal";
  return delta>0?"first":"second";
}

export function lowerTailBelowInitial(p10Equity:number,initialEquity=100):BinaryChoice|null {
  if(!Number.isFinite(p10Equity)||!Number.isFinite(initialEquity)||initialEquity<=0||p10Equity<0)return null;
  return p10Equity<initialEquity?"yes":"no";
}

/** Matches the pedagogical Bitcoin UTXO example's arithmetic, not chain policy. */
export function bitcoinInputsCoverPayment(inputs:number,recipient:number,fee:number):BinaryChoice|null {
  if(![inputs,recipient,fee].every(Number.isFinite)||inputs<0||recipient<0||fee<0)return null;
  return inputs>0&&recipient>0&&inputs>=recipient+fee?"yes":"no";
}
