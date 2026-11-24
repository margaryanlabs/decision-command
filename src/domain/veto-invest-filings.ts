/** Featured stable issuers; not a coverage limit. Other symbols resolve from SEC's official ticker/CIK directory. */
export const SEC_COMPANIES = [
  { symbol: "AAPL", cik: 320193, name: "Apple Inc." },
  { symbol: "MSFT", cik: 789019, name: "Microsoft Corporation" },
  { symbol: "NVDA", cik: 1045810, name: "NVIDIA Corporation" },
] as const;

type JsonRecord = Record<string, unknown>;
type Fact = { start?: string; end: string; value: number; accession: string; filed: string; tag: string };
type FormPeriod = "annual" | "interim";
const YEAR_MIN = 350;
const YEAR_MAX = 380;
const DAY_MS = 86_400_000;

export const ANNUAL_METRICS = {
  revenue: { tags: ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet"], unit: "USD", duration: true },
  operatingIncome: { tags: ["OperatingIncomeLoss"], unit: "USD", duration: true },
  netIncome: { tags: ["NetIncomeLoss"], unit: "USD", duration: true },
  operatingCashFlow: { tags: ["NetCashProvidedByUsedInOperatingActivities"], unit: "USD", duration: true },
  capex: { tags: ["PaymentsToAcquirePropertyPlantAndEquipment"], unit: "USD", duration: true },
  assets: { tags: ["Assets"], unit: "USD", duration: false },
  liabilities: { tags: ["Liabilities"], unit: "USD", duration: false },
  cash: { tags: ["CashAndCashEquivalentsAtCarryingValue"], unit: "USD", duration: false },
  dilutedEps: { tags: ["EarningsPerShareDiluted"], unit: "USD/shares", duration: true },
  grossProfit: { tags: ["GrossProfit"], unit: "USD", duration: true },
  equity: { tags: ["StockholdersEquity"], unit: "USD", duration: false },
  currentAssets: { tags: ["AssetsCurrent"], unit: "USD", duration: false },
  currentLiabilities: { tags: ["LiabilitiesCurrent"], unit: "USD", duration: false },
  dividendsPaid: { tags: ["PaymentsOfDividendsCommonStock"], unit: "USD", duration: true },
  repurchases: { tags: ["PaymentsForRepurchaseOfCommonStock"], unit: "USD", duration: true },
  depreciationAmortization: { tags: ["DepreciationDepletionAndAmortization"], unit: "USD", duration: true },
  longTermDebtCurrent: { tags: ["LongTermDebtCurrent"], unit: "USD", duration: false },
  longTermDebtNoncurrent: { tags: ["LongTermDebtNoncurrent"], unit: "USD", duration: false },
} as const;

type Metric = keyof typeof ANNUAL_METRICS;
type ExtendedMetric = "grossProfit" | "equity" | "currentAssets" | "currentLiabilities" | "dividendsPaid" | "repurchases" | "depreciationAmortization" | "longTermDebtCurrent" | "longTermDebtNoncurrent";
type FinancialMetrics = Record<Metric, Fact[]>;
export type AnnualStatement = {
  start: string;
  end: string;
  filed: string;
  accession: string;
  filingUrl: string;
  values: Record<Exclude<Metric, ExtendedMetric>, number | null> & Partial<Record<ExtendedMetric, number | null>>;
  freeCashFlow: number | null;
  comparableRevenue?: { end: string; change: number } | null;
  openingBalance?: { date: string; assets: number | null; equity: number | null };
};
export type TrailingStatement = AnnualStatement & {
  annual: { filed: string; filingUrl: string };
  method: "fiscal-year" | "annual-plus-comparative-ytd";
};

const record = (value: unknown): JsonRecord | null =>
  value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : null;

function isoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function lengthInDays(start: string, end: string) {
  return (Date.parse(end) - Date.parse(start)) / DAY_MS + 1;
}

function nextDay(day: string) {
  return new Date(Date.parse(day) + DAY_MS).toISOString().slice(0, 10);
}

function factsFor(facts: JsonRecord, metric: Metric, asOf: string, period: FormPeriod): Fact[] {
  const spec = ANNUAL_METRICS[metric];
  return spec.tags.flatMap(tag => {
    const units = record(record(facts[tag])?.["units"]);
    const entries = units?.[spec.unit];
    if (!Array.isArray(entries) || entries.length > 25_000) return [];
    return entries.flatMap(value => {
      const row = record(value);
      if (!row) return [];
      const { start, end, val, accn, filed, form } = row;
      const formCode = period === "annual" ? "10-K" : "10-Q";
      if ((form !== formCode && form !== formCode + "/A") || !isoDate(end) || !isoDate(filed)
        || end > filed || filed > asOf || typeof accn !== "string" || !/^\d{10}-\d{2}-\d{6}$/.test(accn)
        || typeof val !== "number" || !Number.isFinite(val)) return [];
      if (!spec.duration) return start === undefined ? [{ end, filed, value: val, accession: accn, tag }] : [];
      if (!isoDate(start)) return [];
      const days = lengthInDays(start, end);
      const covered = period === "annual" ? days >= YEAR_MIN && days <= YEAR_MAX : days >= 65 && days <= 315;
      return covered
        ? [{ start, end, filed, value: val, accession: accn, tag }]
        : [];
    });
  });
}

const metricKeys = Object.keys(ANNUAL_METRICS) as Metric[];
const isQuarter = (fact: Fact) => fact.start && lengthInDays(fact.start, fact.end) <= 115;
const uniqueValue = (values: number[]) => {
  const distinct = [...new Set(values)];
  return distinct.length === 1 ? distinct[0]! : null;
};

function filings(payload: unknown, cik: number, asOf: string): JsonRecord | null {
  const company = record(payload);
  if (company?.["cik"] !== cik || !isoDate(asOf)) throw new Error("FILING_IDENTITY_UNVERIFIED");
  return record(record(company["facts"])?.["us-gaap"]);
}

function collectMetrics(gaap: JsonRecord, asOf: string, period: FormPeriod): FinancialMetrics {
  return Object.fromEntries(metricKeys.map(metric => [metric, factsFor(gaap, metric, asOf, period)])) as FinancialMetrics;
}

function selectedAnchors(revenue: Fact[], limit: number) {
  // Anchor each fiscal end to a single accession. Later comparative filings can
  // restate earlier periods, so the selected accession and filing date are visible.
  const anchors = new Map<string, Fact>();
  for (const candidate of revenue) {
    if (!candidate.start || candidate.value <= 0) continue;
    const current = anchors.get(candidate.end);
    if (!current || candidate.filed > current.filed
      || (candidate.filed === current.filed && candidate.accession > current.accession)) {
      anchors.set(candidate.end, candidate);
    }
  }
  return [...anchors.values()].sort((a, b) => b.end.localeCompare(a.end)).slice(0, limit);
}

function matchingValue(metrics: FinancialMetrics, metric: Metric, anchor: Fact, tag?: string) {
  return uniqueValue(metrics[metric].filter(fact => fact.accession === anchor.accession
    && fact.filed === anchor.filed && fact.end === anchor.end
    && (!ANNUAL_METRICS[metric].duration || fact.start === anchor.start)
    && (tag === undefined || fact.tag === tag)).map(fact => fact.value));
}

function statement(cik: number, anchor: Fact, values: AnnualStatement["values"]): AnnualStatement {
  const { operatingCashFlow, capex } = values;
  return {
    start: anchor.start!, end: anchor.end, filed: anchor.filed, accession: anchor.accession,
    filingUrl: `https://www.sec.gov/Archives/edgar/data/${cik}/${anchor.accession.replace(/-/g, "")}/${anchor.accession}-index.htm`,
    values,
    comparableRevenue: null,
    freeCashFlow: operatingCashFlow !== null && capex !== null && capex >= 0 ? operatingCashFlow - capex : null,
  };
}

function reportedStatement(cik: number, anchor: Fact, metrics: FinancialMetrics): AnnualStatement {
  const values = Object.fromEntries(metricKeys.map(metric => [metric, matchingValue(metrics, metric, anchor)])) as AnnualStatement["values"];
  const reported = statement(cik, anchor, values);
  if (anchor.start) {
    const opening = { ...anchor, end: new Date(Date.parse(anchor.start) - DAY_MS).toISOString().slice(0, 10) };
    reported.openingBalance = { date: opening.end, assets: matchingValue(metrics, "assets", opening), equity: matchingValue(metrics, "equity", opening) };
  }
  if (values.revenue === null || values.revenue <= 0 || values.revenue !== anchor.value) return reported;
  const days = lengthInDays(anchor.start!, anchor.end);
  const comparative = metrics.revenue.filter(fact => fact.start && fact.accession === anchor.accession &&
    fact.filed === anchor.filed && fact.tag === anchor.tag && fact.value > 0 &&
    Math.abs(lengthInDays(fact.start, fact.end) - days) <= 7 &&
    lengthInDays(nextDay(fact.end), anchor.end) >= YEAR_MIN &&
    lengthInDays(nextDay(fact.end), anchor.end) <= YEAR_MAX);
  const windows = new Set(comparative.map(fact => fact.start + "/" + fact.end));
  const value = uniqueValue(comparative.map(fact => fact.value));
  if (windows.size !== 1 || value === null) return reported;
  const change = values.revenue / value - 1;
  return Number.isFinite(change) ? {...reported, comparableRevenue: {end: comparative[0]!.end, change}} : reported;
}

export function financialStatementRatios(report: AnnualStatement) {
  const ratio = (numerator: number | null, denominator: number | null) => {
    if (numerator === null || denominator === null || denominator <= 0) return null;
    const value = numerator / denominator;
    return Number.isFinite(value) ? value : null;
  };
  const { revenue, operatingIncome, netIncome, cash, assets, liabilities } = report.values;
  return {
    operatingMargin: ratio(operatingIncome, revenue),
    netMargin: ratio(netIncome, revenue),
    freeCashFlowMargin: ratio(report.freeCashFlow, revenue),
    cashToAssets: ratio(cash, assets),
    liabilitiesToAssets: ratio(liabilities, assets),
  };
}

/** Same-filing ratios; do not infer missing balance items or annualize quarterly flows. */
export function extendedFinancialRatios(report: AnnualStatement) {
  const ratio = (a: number | null | undefined, b: number | null | undefined) => {
    if (typeof a !== "number" || typeof b !== "number" || !Number.isFinite(a) || !Number.isFinite(b) || b <= 0) return null;
    const value = a / b;
    return Number.isFinite(value) ? value : null;
  };
  const {grossProfit, revenue, currentAssets, currentLiabilities, equity, assets} = report.values;
  return {
    grossMargin: ratio(grossProfit, revenue),
    currentRatio: typeof currentAssets === "number" && currentAssets >= 0 ? ratio(currentAssets, currentLiabilities) : null,
    equityToAssets: ratio(equity, assets),
  };
}
export function annualStatements(payload: unknown, cik: number, asOf: string): AnnualStatement[] {
  const gaap = filings(payload, cik, asOf);
  if (!gaap) return [];
  const metrics = collectMetrics(gaap, asOf, "annual");
  return selectedAnchors(metrics.revenue, 5).map(anchor => reportedStatement(cik, anchor, metrics));
}

function trailingStatement(
  cik: number, annual: AnnualStatement, annualAnchor: Fact, annualMetrics: FinancialMetrics,
  quarter: Fact | undefined, interim: FinancialMetrics,
): TrailingStatement | null {
  const baseline = { filed: annual.filed, filingUrl: annual.filingUrl };
  if (!quarter || quarter.end <= annual.end) return { ...annual, annual: baseline, method: "fiscal-year" };
  const currentStart = nextDay(annual.end);
  if (quarter.start! < currentStart) return null;
  const current = { ...quarter, start: currentStart };
  const duration = lengthInDays(currentStart, quarter.end);
  const priorEnds = [...new Set(interim.revenue.filter(fact => fact.accession === quarter.accession
    && fact.filed === quarter.filed && fact.start === annual.start && fact.end < annual.end
    && Math.abs(lengthInDays(annual.start, fact.end) - duration) <= 7
    && lengthInDays(nextDay(fact.end), quarter.end) >= YEAR_MIN
    && lengthInDays(nextDay(fact.end), quarter.end) <= YEAR_MAX).map(fact => fact.end))];
  if (priorEnds.length !== 1 || matchingValue(interim, "revenue", current) === null) return null;
  const prior = { ...quarter, start: annual.start, end: priorEnds[0]! };
  const values = Object.fromEntries(metricKeys.map(metric => {
    if (!ANNUAL_METRICS[metric].duration) return [metric, matchingValue(interim, metric, quarter)];
    if (metric === "dilutedEps") return [metric, null];
    const value = uniqueValue(ANNUAL_METRICS[metric].tags.flatMap(tag => {
      const fullYear = matchingValue(annualMetrics, metric, annualAnchor, tag);
      const currentYtd = matchingValue(interim, metric, current, tag);
      const priorYtd = matchingValue(interim, metric, prior, tag);
      if (fullYear === null || currentYtd === null || priorYtd === null) return [];
      const trailing = fullYear + currentYtd - priorYtd;
      return Number.isFinite(trailing) ? [trailing] : [];
    }));
    return [metric, value];
  })) as AnnualStatement["values"];
  if (values.revenue === null || values.revenue <= 0) return null;
  const period = statement(cik, { ...quarter, start: nextDay(prior.end) }, values);
  period.openingBalance = { date: prior.end, assets: matchingValue(interim, "assets", prior), equity: matchingValue(interim, "equity", prior) };
  return { ...period, annual: baseline, method: "annual-plus-comparative-ytd" };
}

export function financialResearch(payload: unknown, cik: number, asOf: string) {
  const gaap = filings(payload, cik, asOf);
  if (!gaap) return { statements: [], quarters: [], trailing: null };
  const annual = collectMetrics(gaap, asOf, "annual");
  const interim = collectMetrics(gaap, asOf, "interim");
  const annualAnchors = selectedAnchors(annual.revenue, 5);
  const quarterAnchors = selectedAnchors(interim.revenue.filter(isQuarter), 12);
  const statements = annualAnchors.map(anchor => reportedStatement(cik, anchor, annual));
  const quarters = quarterAnchors.map(anchor => reportedStatement(cik, anchor, interim));
  const trailing = statements[0] && annualAnchors[0]
    ? trailingStatement(cik, statements[0], annualAnchors[0], annual, quarterAnchors[0], interim) : null;
  return { statements, quarters, trailing };
}
