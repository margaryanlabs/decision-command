/** NVIDIA end-market revenue from the matched quarterly financial statement. */
export const NVIDIA_SEC_ARCHIVE = "https://www.sec.gov/Archives/edgar/data/1045810/";
const ACCESSION = /^\d{10}-\d{2}-\d{6}$/;
const SHA256 = /^[a-f0-9]{64}$/;
const DAY = 86_400_000;
export const NVIDIA_10Q_MAX_AGE_MS = 3_600_000;
export const NVIDIA_10Q_MAX_BYTES = 3_000_000;

export type NvidiaQuarter = { accession: string; end: string; filed: string; revenueUsd: number };
type EndMarketPeriod = {
  end: string;
  dataCenterRevenueUsd: number;
  computeRevenueUsd: number;
  networkingRevenueUsd: number;
  consolidatedRevenueUsd: number;
};
type EndMarkets = { current: EndMarketPeriod; prior: EndMarketPeriod };
export type NvidiaEndMarketEvidence = EndMarkets & {
  accession: string;
  filed: string;
  sourceUrl: string;
  acceptedMs: number;
  captureMs: number;
  receiptId: string;
  rawSha256: string;
};

const object = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
const stamp = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 1e12 && value <= 4102444800000;
const date = (value: unknown): value is string => typeof value === "string"
  && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
  && new Date(value).toISOString().slice(0, 10) === value;

function precedingYear(end: string, prior: string) {
  const days = (Date.parse(end) - Date.parse(prior)) / DAY;
  return days >= 350 && days <= 380;
}

function filingUrl(quarter: NvidiaQuarter) {
  const directory = quarter.accession.replaceAll("-", "");
  const document = "nvda-" + quarter.end.replaceAll("-", "") + ".htm";
  return NVIDIA_SEC_ARCHIVE + directory + "/" + document;
}

export function readNvidiaRecentSubmissions(submissions: unknown) {
  const issuer = object(submissions);
  if (!issuer || !["0001045810", "1045810"].includes(String(issuer["cik"]))) return null;
  const recent = object(object(issuer["filings"])?.["recent"]);
  if (!recent) return null;
  const { accessionNumber: acc, form, reportDate, filingDate, acceptanceDateTime, primaryDocument } = recent;
  if (!Array.isArray(acc) || acc.length > 1_500
    || !Array.isArray(form) || !Array.isArray(reportDate) || !Array.isArray(filingDate)
    || !Array.isArray(acceptanceDateTime) || !Array.isArray(primaryDocument)
    || [form, reportDate, filingDate, acceptanceDateTime, primaryDocument].some(a => a.length !== acc.length)) return null;
  return { acc, form, reportDate, filingDate, acceptanceDateTime, primaryDocument, items: recent["items"] };
}

export function edgarAcceptedMs(accepted: unknown, now: number): number | null {
  if (typeof accepted !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(accepted)) return null;
  const ms = Date.parse(accepted);
  // The EDGAR acceptance clock is distinct from first public dissemination.
  return stamp(ms) && stamp(now) && ms <= now
    && new Date(ms).toISOString().slice(0, 19) === accepted.slice(0, 19) ? ms : null;
}

export function selectNvidia10Q(submissions: unknown, quarter: NvidiaQuarter, now: number) {
  if (!ACCESSION.test(quarter.accession) || !date(quarter.end) || !date(quarter.filed)
    || quarter.end > quarter.filed || !stamp(now)) return null;
  const recent = readNvidiaRecentSubmissions(submissions);
  if (!recent) return null;
  const { acc, form, reportDate, filingDate, acceptanceDateTime, primaryDocument } = recent;
  const indexes = acc.flatMap((value, i) => value === quarter.accession ? [i] : []);
  if (indexes.length !== 1) return null;
  const i = indexes[0]!;
  if (form[i] !== "10-Q" || reportDate[i] !== quarter.end || filingDate[i] !== quarter.filed
    || primaryDocument[i] !== "nvda-" + quarter.end.replaceAll("-", "") + ".htm") return null;
  if (form.some((value, j) => value === "10-Q/A" && reportDate[j] === quarter.end && date(filingDate[j])
    && filingDate[j] <= new Date(now).toISOString().slice(0, 10))) return null;
  const acceptedMs = edgarAcceptedMs(acceptanceDateTime[i], now);
  if (acceptedMs === null || acceptedMs < Date.parse(quarter.end)) return null;
  return { sourceUrl: filingUrl(quarter), acceptedMs };
}

export const secCellText = (html: string) => html
  .replace(/<br\s*\/?>/gi, " ").replace(/<[^<>]*>/g, "")
  .replace(/&nbsp;|&#0*160;|&#x0*a0;/gi, " ").replace(/&amp;/gi, "&")
  .replace(/\s+/g, " ").trim();

const headerDate = /\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.? \d{1,2},? \d{4}\b/gi;
export const secHeaderIsoDate = (value: string) => {
  const ms = Date.parse(value.replace(".", "") + " UTC");
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms).toISOString().slice(0, 10);
  return Number(d.slice(-2)) === Number(value.match(/\b\d{1,2}\b/)?.[0]) ? d : null;
};

function valuesFor(rows: string[][], label: string, columns: number) {
  const matches = rows.filter(([key]) => key?.toLowerCase() === label);
  if (matches.length !== 1) return null;
  const cells = matches[0]!.slice(1).filter(value => value !== "$");
  if (cells.length !== columns) return null;
  const amounts = cells.map(value => value.replace(/^\$\s*/, ""));
  if (!amounts.every(value => /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value))) return null;
  const usd = amounts.map(value => Number(value.replaceAll(",", "")) * 1_000_000);
  return usd.every(value => Number.isSafeInteger(value) && value > 0) ? usd : null;
}

function readTable(table: string, quarter: NvidiaQuarter): EndMarkets | null {
  const rows = secTableRows(table);
  const start = rows.findIndex(([label]) => /^revenue by end market:?$/i.test(label ?? ""));
  if (start < 0) return null;
  const header = rows.slice(0, start + 1).flat().join(" ");
  const dates = [...header.matchAll(headerDate)].map(match => secHeaderIsoDate(match[0]));
  if (!/three months ended/i.test(header) || !/\((?:\$\s*)?in millions\)/i.test(header)
    || (dates.length !== 2 && dates.length !== 4)) return null;
  const [end, priorEnd] = dates;
  if (end !== quarter.end || !priorEnd || !precedingYear(end, priorEnd)
    || (dates.length === 4 && (dates[2] !== end || dates[3] !== priorEnd))) return null;
  const body = rows.slice(start + 1);
  const dc = valuesFor(body, "data center", dates.length);
  const compute = valuesFor(body, "compute", dates.length);
  const networking = valuesFor(body, "networking", dates.length);
  const total = valuesFor(body, "total revenue", dates.length);
  if (!dc || !compute || !networking || !total || total[0] !== quarter.revenueUsd) return null;
  if (dc.some((value, i) => value !== compute[i]! + networking[i]! || value > total[i]!)) return null;
  const period = (i: number, end: string): EndMarketPeriod => ({
    end, dataCenterRevenueUsd: dc[i]!, computeRevenueUsd: compute[i]!,
    networkingRevenueUsd: networking[i]!, consolidatedRevenueUsd: total[i]!,
  });
  return { current: period(0, end), prior: period(1, priorEnd) };
}

export function secTableRows(table: string): string[][] {
  return [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi)].map(match =>
    [...match[1]!.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]\s*>/gi)]
      .map(cell => secCellText(cell[1]!)).filter(Boolean));
}

export function* secHtmlTables(html: string) {
  if (!html.length || html.length > NVIDIA_10Q_MAX_BYTES) return;
  let depth = 0, begin = 0, nested = false;
  for (const tag of html.matchAll(/<(\/?)table\b[^<>]*>/gi)) {
    if (!tag[1]) {
      if (depth === 0) {
        begin = tag.index + tag[0].length;
        nested = false;
      } else nested = true;
      depth++;
      continue;
    }
    if (depth === 0) continue;
    depth--;
    if (depth > 0 || nested || tag.index - begin > 100_000) continue;
    yield html.slice(begin, tag.index);
  }
}

export function parseNvidiaEndMarkets(html: string, quarter: NvidiaQuarter): EndMarkets | null {
  let found: EndMarkets | null = null;
  for (const table of secHtmlTables(html)) {
    if (!/revenue by end market/i.test(secCellText(table))) continue;
    const data = readTable(table, quarter);
    if (!data) continue;
    if (found) return null;
    found = data;
  }
  return found;
}

export function validNvidiaEndMarketEvidence(
  value: unknown,
  quarter: NvidiaQuarter,
  now: number,
): value is NvidiaEndMarketEvidence {
  const r = object(value), current = object(r?.["current"]), prior = object(r?.["prior"]);
  if (!r || !current || !prior || !ACCESSION.test(quarter.accession) || !date(quarter.end)
    || r["accession"] !== quarter.accession || r["filed"] !== quarter.filed || r["sourceUrl"] !== filingUrl(quarter)
    || current["end"] !== quarter.end || current["consolidatedRevenueUsd"] !== quarter.revenueUsd
    || !date(prior["end"]) || !precedingYear(quarter.end, prior["end"])) return false;
  const { acceptedMs, captureMs, rawSha256, receiptId } = r;
  if (!stamp(acceptedMs) || !stamp(captureMs) || !stamp(now) || acceptedMs < Date.parse(quarter.end)
    || acceptedMs > captureMs || now < captureMs || now - captureMs > NVIDIA_10Q_MAX_AGE_MS
    || typeof rawSha256 !== "string" || !SHA256.test(rawSha256)
    || typeof receiptId !== "string" || !SHA256.test(receiptId)) return false;
  return [current, prior].every(({ dataCenterRevenueUsd: dc, computeRevenueUsd: compute,
    networkingRevenueUsd: networking, consolidatedRevenueUsd: total }) =>
    typeof dc === "number" && typeof compute === "number" && typeof networking === "number" && typeof total === "number"
    && [dc, compute, networking, total].every(n => Number.isSafeInteger(n) && n > 0 && n % 1_000_000 === 0)
    && dc === compute + networking && dc <= total);
}
