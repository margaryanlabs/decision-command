import {
  edgarAcceptedMs, NVIDIA_10Q_MAX_AGE_MS, NVIDIA_SEC_ARCHIVE, readNvidiaRecentSubmissions,
  secCellText, secHeaderIsoDate, secHtmlTables, secTableRows, type NvidiaQuarter,
} from "./veto-nvidia-end-market.ts";

const ACCESSION = /^\d{10}-\d{2}-\d{6}$/;
const EXHIBIT = /^q[1-4]fy\d{2,4}cfocommentary\.html?$/;
const HASH = /^[a-f0-9]{64}$/;
const DAY_MS = 86_400_000;

export type NvidiaMarginQuarter = NvidiaQuarter & { grossProfitUsd: number | null };
type H20Bridge = {
  chargeUsd: number;
  grossProfitExH20Usd: number;
  grossMarginExH20TenthsPct: number;
};
type MarginBridge = {
  grossProfitGaapUsd: number;
  grossProfitNonGaapUsd: number;
  grossMarginNonGaapTenthsPct: number;
  h20: H20Bridge | null;
};
export type NvidiaMarginEvidence = MarginBridge & {
  accession: string;
  quarterAccession: string;
  end: string;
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
const date = (value: unknown): value is string => typeof value === "string"
  && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
  && new Date(value).toISOString().slice(0, 10) === value;
const stamp = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 1e12 && value <= 4102444800000;
const usd = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value % 1_000_000 === 0;
const tenthsPct = (profit: number, revenue: number) => Math.round(1_000 * profit / revenue);
const archive = (accession: string) => NVIDIA_SEC_ARCHIVE + accession.replaceAll("-", "") + "/";

export function selectNvidiaEarnings8K(submissions: unknown, quarter: NvidiaQuarter, now: number) {
  const recent = readNvidiaRecentSubmissions(submissions);
  if (!recent || !date(quarter.end) || !date(quarter.filed) || !stamp(now)) return null;
  const { acc, form, filingDate, reportDate, items, primaryDocument, acceptanceDateTime } = recent;
  if (!Array.isArray(items) || items.length !== acc.length) return null;
  const candidates = acc.flatMap((accession, i) => {
    const filed: unknown = filingDate[i], event: unknown = reportDate[i], item: unknown = items[i];
    const acceptedMs = edgarAcceptedMs(acceptanceDateTime[i], now);
    if (typeof accession !== "string" || !ACCESSION.test(accession) || form[i] !== "8-K"
      || !date(filed) || !date(event) || event < quarter.end || event > filed || filed > quarter.filed
      || Date.parse(quarter.filed) - Date.parse(filed) > 3 * DAY_MS
      || typeof item !== "string" || !item.split(",").some(value => value.trim() === "2.02")
      || primaryDocument[i] !== "nvda-" + event.replaceAll("-", "") + ".htm"
      || acceptedMs === null || acceptedMs < Date.parse(event)) return [];
    return [{ accession, event, filed, acceptedMs }];
  });
  if (candidates.length !== 1) return null;
  const selected = candidates[0]!;
  const today = new Date(now).toISOString().slice(0, 10);
  if (form.some((value, i) => value === "8-K/A" && reportDate[i] === selected.event
    && date(filingDate[i]) && filingDate[i] <= today)) return null;
  return { accession: selected.accession, filed: selected.filed, acceptedMs: selected.acceptedMs,
    indexUrl: archive(selected.accession) + selected.accession + "-index.htm" };
}

export function nvidiaCfoExhibitUrl(index: string, accession: string): string | null {
  if (!ACCESSION.test(accession)) return null;
  const base = archive(accession);
  let found: string | null = null;
  for (const table of secHtmlTables(index)) {
    for (const match of table.matchAll(/<tr\b[^<>]*>([\s\S]*?)<\/tr\s*>/gi)) {
      const row = match[1]!;
      const cells = [...row.matchAll(/<td\b[^<>]*>([\s\S]*?)<\/td\s*>/gi)];
      if (secCellText(cells[3]?.[1] ?? "") !== "EX-99.2") continue;
      const links = [...(cells[2]?.[1] ?? "").matchAll(/<a\b[^<>]*\bhref\s*=\s*["']([^"'<>]+)["']/gi)];
      const href = links[0]?.[1];
      if (found || links.length !== 1 || !href) return null;
      const leaf = href.slice(href.lastIndexOf("/") + 1);
      if (!EXHIBIT.test(leaf) || ![leaf, base + leaf, new URL(base + leaf).pathname].includes(href)) return null;
      found = base + leaf;
    }
  }
  return found;
}

function rowCells(rows: string[][], label: string, columns: number) {
  const matches = rows.filter(([name]) => name?.toLowerCase().replace(/\*+$/, "").trim() === label);
  if (matches.length !== 1) return null;
  const cells = matches[0]!.slice(1).filter(cell => cell !== "$" && cell !== "%");
  return cells.length === columns ? cells : null;
}

function amount(rows: string[][], label: string, columns: number) {
  const value = rowCells(rows, label, columns)?.[0]?.replace(/^\$\s*/, "");
  if (!value || !/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value)) return null;
  const dollars = Number(value.replaceAll(",", "")) * 1_000_000;
  return usd(dollars) ? dollars : null;
}

function margin(rows: string[][], label: string, columns: number) {
  const value = rowCells(rows, label, columns)?.[0]?.replace(/\s*%$/, "");
  if (!value || !/^\d{1,3}(?:\.\d)?$/.test(value)) return null;
  const n = Math.round(Number(value) * 10);
  return n <= 1_000 ? n : null;
}

function quarterColumns(rows: string[][], end: string) {
  const groups = rows.findIndex(cells => cells[0]?.toLowerCase() === "three months ended");
  if (groups < 0) return null;
  const dates = rows[groups + 1]?.filter(Boolean);
  if (!dates?.length || dates.length > 5) return null;
  const years = rows[groups + 2];
  const complete = dates.every(cell => /\d{4}$/.test(cell)) ? dates
    : years?.length === dates.length && years.every(year => /^\d{4}$/.test(year))
      ? dates.map((cell, i) => cell + " " + years[i])
      : [];
  // The primary current-quarter column must be first even if YTD dates repeat.
  return complete.length && secHeaderIsoDate(complete[0]!) === end
    && complete.every(cell => secHeaderIsoDate(cell) !== null) ? complete.length : null;
}

export function parseNvidiaMarginReconciliation(html: string, quarter: NvidiaMarginQuarter): MarginBridge | null {
  if (!usd(quarter.grossProfitUsd) || !usd(quarter.revenueUsd) || quarter.grossProfitUsd >= quarter.revenueUsd) return null;
  const gaap = quarter.grossProfitUsd, revenue = quarter.revenueUsd;
  let core: Omit<MarginBridge, "h20"> | null = null;
  const h20Rows: string[][][] = [];
  for (const table of secHtmlTables(html)) {
    if (!/GAAP gross profit/i.test(secCellText(table))) continue;
    const rows = secTableRows(table);
    const columns = quarterColumns(rows, quarter.end);
    if (!columns) continue;
    if (rows.some(([label]) => label?.toLowerCase() === "h20 excess inventory and purchase obligation charges")) {
      if (columns === 1) h20Rows.push(rows);
      continue;
    }
    if (!rows.some(([label]) => label?.toLowerCase() === "non-gaap cost of revenue")) continue;
    const scale = secCellText(table).match(/\(\$?\s*in (thousands|millions|billions)/i)?.[1];
    if (scale && scale.toLowerCase() !== "millions") return null;
    const gross = amount(rows, "non-gaap gross profit", columns);
    const grossMargin = margin(rows, "non-gaap gross margin", columns);
    if (core || gross === null || grossMargin === null || gross > revenue
      || amount(rows, "gaap gross profit", columns) !== gaap
      || amount(rows, "gaap cost of revenue", columns) !== revenue - gaap
      || amount(rows, "non-gaap cost of revenue", columns) !== revenue - gross
      || margin(rows, "gaap gross margin", columns) !== tenthsPct(gaap, revenue)
      || grossMargin !== tenthsPct(gross, revenue)) return null;
    core = { grossProfitGaapUsd: gaap, grossProfitNonGaapUsd: gross, grossMarginNonGaapTenthsPct: grossMargin };
  }
  if (!core) return null;
  const rows = h20Rows.length === 1 ? h20Rows[0]! : null;
  let h20: H20Bridge | null = null;
  if (rows) {
    const charge = amount(rows, "h20 excess inventory and purchase obligation charges", 1);
    const other = amount(rows, "stock-based compensation expense, acquisition-related costs, and other costs", 1);
    const gross = amount(rows,
      "non-gaap gross profit (as adjusted to exclude h20 excess inventory and purchase obligation charges)", 1);
    const ratio = margin(rows,
      "non-gaap gross margin (as adjusted to exclude h20 excess inventory and purchase obligation charges)", 1);
    if (charge !== null && other !== null && gross !== null && ratio !== null
      && amount(rows, "gaap gross profit", 1) === gaap && margin(rows, "gaap gross margin", 1) === tenthsPct(gaap, revenue)
      && gaap + other === core.grossProfitNonGaapUsd && core.grossProfitNonGaapUsd + charge === gross
      && gross <= revenue && ratio === tenthsPct(gross, revenue)) {
      h20 = { chargeUsd: charge, grossProfitExH20Usd: gross, grossMarginExH20TenthsPct: ratio };
    }
  }
  return { ...core, h20 };
}

export function validNvidiaMarginEvidence(
  value: unknown, quarter: NvidiaMarginQuarter, now: number,
): value is NvidiaMarginEvidence {
  const receipt = object(value);
  if (!receipt || !usd(quarter.grossProfitUsd) || !usd(quarter.revenueUsd)
    || !date(quarter.end) || !date(quarter.filed)) return false;
  const { accession, quarterAccession, end, filed, sourceUrl, acceptedMs, captureMs, receiptId, rawSha256,
    grossProfitNonGaapUsd: gross, grossMarginNonGaapTenthsPct: ratio } = receipt;
  if (typeof accession !== "string" || !ACCESSION.test(accession) || accession === quarter.accession
    || quarterAccession !== quarter.accession || end !== quarter.end || !date(filed)
    || filed < end || filed > quarter.filed || Date.parse(quarter.filed) - Date.parse(filed) > 3 * DAY_MS
    || typeof sourceUrl !== "string"
    || !sourceUrl.startsWith(archive(accession)) || !EXHIBIT.test(sourceUrl.slice(archive(accession).length))
    || !stamp(acceptedMs) || !stamp(captureMs) || !stamp(now) || acceptedMs < Date.parse(end)
    || acceptedMs > captureMs || captureMs > now || now - captureMs > NVIDIA_10Q_MAX_AGE_MS
    || typeof receiptId !== "string" || !HASH.test(receiptId) || typeof rawSha256 !== "string" || !HASH.test(rawSha256)
    || receipt["grossProfitGaapUsd"] !== quarter.grossProfitUsd || quarter.grossProfitUsd >= quarter.revenueUsd
    || !usd(gross) || gross > quarter.revenueUsd || ratio !== tenthsPct(gross, quarter.revenueUsd)) return false;
  const h20 = object(receipt["h20"]);
  if (!h20) return receipt["h20"] === null;
  const { chargeUsd, grossProfitExH20Usd, grossMarginExH20TenthsPct } = h20;
  return usd(chargeUsd) && usd(grossProfitExH20Usd) && grossProfitExH20Usd === gross + chargeUsd
    && grossProfitExH20Usd <= quarter.revenueUsd
    && grossMarginExH20TenthsPct === tenthsPct(grossProfitExH20Usd, quarter.revenueUsd);
}
