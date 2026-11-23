/** Featured stable issuers; not a coverage limit. Other symbols resolve from SEC's official ticker/CIK directory. */
export const SEC_COMPANIES = [
  { symbol: "AAPL", cik: 320193, name: "Apple Inc." },
  { symbol: "MSFT", cik: 789019, name: "Microsoft Corporation" },
  { symbol: "NVDA", cik: 1045810, name: "NVIDIA Corporation" },
] as const;

type JsonRecord = Record<string, unknown>;
type Fact = { start?: string; end: string; value: number; accession: string; filed: string };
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
} as const;

type Metric = keyof typeof ANNUAL_METRICS;
export type AnnualStatement = {
  start: string;
  end: string;
  filed: string;
  accession: string;
  filingUrl: string;
  values: Record<Metric, number | null>;
  freeCashFlow: number | null;
};

const record = (value: unknown): JsonRecord | null =>
  value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : null;

function isoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function factsFor(facts: JsonRecord, metric: Metric, asOf: string): Fact[] {
  const spec = ANNUAL_METRICS[metric];
  return spec.tags.flatMap(tag => {
    const units = record(record(facts[tag])?.["units"]);
    const entries = units?.[spec.unit];
    if (!Array.isArray(entries) || entries.length > 25_000) return [];
    return entries.flatMap(value => {
      const row = record(value);
      if (!row) return [];
      const { start, end, val, accn, filed, form } = row;
      if ((form !== "10-K" && form !== "10-K/A") || !isoDate(end) || !isoDate(filed)
        || end > filed || filed > asOf || typeof accn !== "string" || !/^\d{10}-\d{2}-\d{6}$/.test(accn)
        || typeof val !== "number" || !Number.isFinite(val)) return [];
      if (!spec.duration) return start === undefined ? [{ end, filed, value: val, accession: accn }] : [];
      if (!isoDate(start)) return [];
      const days = (Date.parse(end) - Date.parse(start)) / DAY_MS + 1;
      return days >= YEAR_MIN && days <= YEAR_MAX
        ? [{ start, end, filed, value: val, accession: accn }]
        : [];
    });
  });
}

export function annualStatements(payload: unknown, cik: number, asOf: string): AnnualStatement[] {
  const company = record(payload);
  if (company?.["cik"] !== cik || !isoDate(asOf)) throw new Error("FILING_IDENTITY_UNVERIFIED");
  const gaap = record(record(company["facts"])?.["us-gaap"]);
  if (!gaap) return [];

  const keys = Object.keys(ANNUAL_METRICS) as Metric[];
  const metrics = Object.fromEntries(keys.map(metric => [metric, factsFor(gaap, metric, asOf)])) as Record<Metric, Fact[]>;
  // Anchor each fiscal end to a single accession. Later comparative filings can
  // restate earlier periods, so the selected accession and filing date are visible.
  const anchors = new Map<string, Fact>();
  for (const candidate of metrics.revenue) {
    if (!candidate.start || candidate.value <= 0) continue;
    const current = anchors.get(candidate.end);
    if (!current || candidate.filed > current.filed
      || (candidate.filed === current.filed && candidate.accession > current.accession)) {
      anchors.set(candidate.end, candidate);
    }
  }
  return [...anchors.values()].sort((a, b) => b.end.localeCompare(a.end)).slice(0, 5).map(anchor => {
    const values = Object.fromEntries(keys.map(metric => {
      const matching = metrics[metric].filter(fact => fact.accession === anchor.accession
        && fact.filed === anchor.filed && fact.end === anchor.end
        && (!ANNUAL_METRICS[metric].duration || fact.start === anchor.start));
      const unique = [...new Set(matching.map(fact => fact.value))];
      return [metric, unique.length === 1 ? unique[0]! : null];
    })) as Record<Metric, number | null>;
    const { operatingCashFlow, capex } = values;
    return {
      start: anchor.start!,
      end: anchor.end,
      filed: anchor.filed,
      accession: anchor.accession,
      filingUrl: `https://www.sec.gov/Archives/edgar/data/${cik}/${anchor.accession.replace(/-/g, "")}/${anchor.accession}-index.htm`,
      values,
      freeCashFlow: operatingCashFlow !== null && capex !== null && capex >= 0 ? operatingCashFlow - capex : null,
    };
  });
}
