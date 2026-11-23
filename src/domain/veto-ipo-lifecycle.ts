import { REGISTRATION_FORMS, type RegistrationForm } from "./veto-ipo-filings.ts";

const ACCESSION = /^\d{10}-\d{2}-\d{6}$/;
const REGISTRATION_NUMBER = /^333-\d{1,8}(?:-\d{1,3})?$/;
const MILESTONE_FORMS = [...REGISTRATION_FORMS, "EFFECT", "424B4", "RW"] as const;
export type OfferingForm = (typeof MILESTONE_FORMS)[number];
export type FilingIdentity = { cik: string; accession: string };
export type OfferingEvidence = {
  accession: string;
  date: string;
  form: OfferingForm;
  url: string;
};
export type OfferingTimeline = {
  cik: string;
  issuer: string;
  registrationNumber: string;
  events: OfferingEvidence[];
  archiveFiles: number;
};

const object = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;

function canonicalCik(value: unknown): string | undefined {
  const text = typeof value === "number" ? String(value) : value;
  return typeof text === "string" && /^\d{1,10}$/.test(text) && Number(text) > 0
    ? String(Number(text)) : undefined;
}

export function filingIdentity(cik: unknown, accession: unknown): FilingIdentity | undefined {
  const identifier = canonicalCik(cik);
  return identifier && typeof accession === "string" && ACCESSION.test(accession)
    ? { cik: identifier, accession } : undefined;
}

const validDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
};

export function parseOfferingTimeline(payload: unknown, selected: FilingIdentity): OfferingTimeline {
  const root = object(payload);
  const issuer = root?.["name"];
  if (canonicalCik(root?.["cik"]) !== selected.cik ||
    typeof issuer !== "string" || !issuer.trim() || issuer.length > 240) throw Error("SEC_ISSUER_MISMATCH");

  const filings = object(root?.["filings"]);
  const recent = object(filings?.["recent"]);
  const archived = filings?.["files"];
  const accessions = recent?.["accessionNumber"];
  const dates = recent?.["filingDate"];
  const numbers = recent?.["fileNumber"];
  const forms = recent?.["form"];
  if (!Array.isArray(archived) || !Array.isArray(accessions) || !Array.isArray(dates) ||
    !Array.isArray(numbers) || !Array.isArray(forms) || accessions.length > 10_000 ||
    [dates, numbers, forms].some(column => column.length !== accessions.length))
    throw Error("SEC_SUBMISSIONS_SCHEMA_INVALID");

  const index = accessions.indexOf(selected.accession);
  if (index < 0 ||
    !REGISTRATION_FORMS.includes(forms[index] as RegistrationForm))
    throw Error("SEC_REGISTRATION_NOT_IN_RECENT");
  if (accessions.lastIndexOf(selected.accession) !== index)
    throw Error("SEC_SUBMISSIONS_SCHEMA_INVALID");
  const registrationNumber: unknown = numbers[index];
  if (typeof registrationNumber !== "string" || !REGISTRATION_NUMBER.test(registrationNumber))
    throw Error("SEC_REGISTRATION_NUMBER_UNAVAILABLE");

  const records = new Map<string, OfferingEvidence>();
  for (const [offset, number] of numbers.entries()) {
    const form = forms[offset] as OfferingForm;
    if (number !== registrationNumber || !MILESTONE_FORMS.includes(form)) continue;
    const accession: unknown = accessions[offset];
    const date: unknown = dates[offset];
    if (typeof accession !== "string" || !ACCESSION.test(accession) || !validDate(date))
      throw Error("SEC_OFFERING_MILESTONE_INVALID");
    const previous = records.get(accession);
    if (previous && (previous.date !== date || previous.form !== form))
      throw Error("SEC_OFFERING_MILESTONE_INVALID");
    records.set(accession, {
      accession,
      date,
      form,
      url: `https://www.sec.gov/Archives/edgar/data/${selected.cik}/${accession.replace(/-/g, "")}/${accession}-index.htm`,
    });
  }
  if (!records.has(selected.accession)) throw Error("SEC_OFFERING_MILESTONE_INVALID");
  return {
    cik: selected.cik,
    issuer: issuer.trim(),
    registrationNumber,
    events: [...records.values()].sort((a, b) => a.date.localeCompare(b.date) || a.accession.localeCompare(b.accession)),
    archiveFiles: archived.length,
  };
}
