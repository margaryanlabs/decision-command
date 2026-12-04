export const REGISTRATION_FORMS = ["S-1", "S-1/A", "F-1", "F-1/A"] as const;
export type RegistrationForm = (typeof REGISTRATION_FORMS)[number];

export interface RegistrationFiling {
  cik: string;
  company: string;
  form: RegistrationForm;
  filed: string;
  accession: string;
  filingUrl: string;
}

const DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/;
const HEADER = "CIK|Company Name|Form Type|Date Filed|File Name";

export function secIndexUrl(date: string): string {
  const month = Number(date.slice(5, 7));
  if (!DATE_FORMAT.test(date) || month < 1 || month > 12
    || new Date(date).toISOString().slice(0, 10) !== date) throw new Error("INVALID_SEC_INDEX_DATE");
  const quarter = Math.ceil(month / 3);
  return `https://www.sec.gov/Archives/edgar/daily-index/${date.slice(0, 4)}/QTR${quarter}/master.${date.replace(/-/g, "")}.idx`;
}

export function recentSecWeekdays(now = Date.now(), count = 5): string[] {
  if (!Number.isFinite(now) || !Number.isInteger(count) || count < 1 || count > 10) throw new Error("INVALID_SEC_INDEX_WINDOW");
  const nyDate = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
  const day = new Date(nyDate + "T00:00:00Z");
  const dates: string[] = [];
  while (dates.length < count) {
    if (day.getUTCDay() !== 0 && day.getUTCDay() !== 6) dates.push(day.toISOString().slice(0, 10));
    day.setUTCDate(day.getUTCDate() - 1);
  }
  return dates;
}

export function parseSecRegistrationIndex(input: string, date: string): RegistrationFiling[] {
  const rows = input.split(/\r?\n/);
  const header = rows.findIndex(line => line.trim() === HEADER);
  if (header < 0 || header > 12) throw new Error("SEC_INDEX_SCHEMA_INVALID");
  const unique = new Map<string, RegistrationFiling>();
  const expectedCompactDate = date.replace(/-/g, "");
  for (const row of rows.slice(header + 1)) {
    const parts = row.split("|");
    const [cik, rawName, form, filed, file] = parts;
    if (!form || !REGISTRATION_FORMS.includes(form as RegistrationForm)) continue;
    const path = /^edgar\/data\/(\d{1,10})\/(\d{10}-\d{2}-\d{6})\.txt$/.exec(file ?? "");
    const company = rawName?.trim();
    if (parts.length !== 5 || !cik || !company || company.length > 200 || !path || path[1] !== cik
      || (filed !== date && filed !== expectedCompactDate)) throw new Error("SEC_INDEX_REGISTRATION_ROW_INVALID");
    const accession = path[2]!;
    const key = cik + ":" + accession;
    const previous = unique.get(key);
    if (previous && (previous.form !== form || previous.company !== company)) throw new Error("SEC_INDEX_REGISTRATION_ROW_INVALID");
    unique.set(key, {
      cik, company, form: form as RegistrationForm, filed: date, accession,
      filingUrl: `https://www.sec.gov/Archives/edgar/data/${cik}/${accession.replace(/-/g, "")}/${accession}-index.htm`,
    });
  }
  return [...unique.values()].sort((a, b) => a.company.localeCompare(b.company, "en"));
}
