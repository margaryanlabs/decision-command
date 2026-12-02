import type { AnnualStatement } from "./veto-invest-filings.ts";

export type FinancialHistoryRow = {
  end: string;
  filed: string;
  filingUrl: string;
  revenue: number | null;
  netIncome: number | null;
  freeCashFlow: number | null;
  netMargin: number | null;
};
function date(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0,10) === value;
}
const finite = (value: number | null): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

export function financialHistory(statements: readonly AnnualStatement[]): FinancialHistoryRow[] {
  const counts = new Map<string, number>();
  for (const item of statements) counts.set(item.end, (counts.get(item.end) ?? 0) + 1);
  return statements.filter(item => {
    if (!date(item.start) || !date(item.end) || !date(item.filed) || item.filed < item.end ||
        counts.get(item.end) !== 1 || !/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/\d{18}\/\d{10}-\d{2}-\d{6}-index\.htm$/.test(item.filingUrl)) return false;
    const days = (Date.parse(item.end)-Date.parse(item.start))/86400000+1;
    return days >= 350 && days <= 380;
  }).sort((a,b)=>a.end.localeCompare(b.end)).slice(-5).map(item => {
    const revenue = finite(item.values.revenue);
    const netIncome = finite(item.values.netIncome);
    const margin = revenue !== null && revenue > 0 && netIncome !== null ? netIncome / revenue : null;
    return {end:item.end,filed:item.filed,filingUrl:item.filingUrl,revenue,netIncome,
      freeCashFlow:finite(item.freeCashFlow),netMargin:margin !== null && Number.isFinite(margin) ? margin : null};
  });
}
