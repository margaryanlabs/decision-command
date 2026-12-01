import type { AnnualStatement } from "./veto-invest-filings.ts";

const valid = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const nonnegative = (n: unknown): n is number => valid(n) && n >= 0;
const finite = (n: number): number | null => Number.isFinite(n) ? n : null;
function ratio(n: unknown,d: unknown): number | null {
  return valid(n) && valid(d) && d > 0 ? finite(n/d) : null;
}
function average(a: unknown,b: unknown): number | null {
  return valid(a) && valid(b) && a > 0 && b > 0 ? finite(a/2+b/2) : null;
}
/** Returns use the reported period, never an annualized quarterly estimate. */
export function capitalReturns(report: AnnualStatement) {
  const v=report.values, opening=report.openingBalance;
  const start=Date.parse(report.start+"T00:00:00Z"), end=Date.parse(report.end+"T00:00:00Z");
  const openingDate=opening ? Date.parse(opening.date+"T00:00:00Z") : NaN;
  const aligned=Number.isFinite(start)&&Number.isFinite(end)&&end>=start&&openingDate===start-86400000;
  const avgAssets=aligned?average(opening?.assets,v.assets):null;
  const avgEquity=aligned?average(opening?.equity,v.equity):null;
  const longTermDebt=nonnegative(v.longTermDebtCurrent)&&nonnegative(v.longTermDebtNoncurrent)
    ?finite(v.longTermDebtCurrent+v.longTermDebtNoncurrent):null;
  const operatingEbitdaProxy=valid(v.operatingIncome)&&nonnegative(v.depreciationAmortization)
    ?finite(v.operatingIncome+v.depreciationAmortization):null;
  const days=(end-start)/86400000+1;
  const fullYear=Number.isFinite(days)&&days>=350&&days<=380;
  return {
    roa:ratio(v.netIncome,avgAssets),
    roe:ratio(v.netIncome,avgEquity),
    longTermDebt,
    longTermDebtToEquity:ratio(longTermDebt,v.equity),
    operatingEbitdaProxy,
    longTermDebtToOperatingEbitda:fullYear?ratio(longTermDebt,operatingEbitdaProxy):null,
  };
}
