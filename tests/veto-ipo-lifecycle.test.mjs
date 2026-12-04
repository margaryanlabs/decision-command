import assert from "node:assert/strict";
import test from "node:test";
import { filingIdentity, parseOfferingTimeline } from "../src/domain/veto-ipo-lifecycle.ts";

const registration = "0000000042-25-000001";
const different = "0000000042-25-000005";
const firstFile = "333-286001";
const secondFile = "333-286002";
const entries = [
  ["0000000042-25-000006","2025-03-17","424B4",secondFile],
  ["0000000042-25-000005","2025-02-17","F-1",secondFile],
  ["0000000042-25-000004","2025-02-13","424B4",firstFile],
  ["9999999995-25-000003","2025-02-12","EFFECT",firstFile],
  ["0000000042-25-000002","2025-02-07","S-1/A",firstFile],
  [registration,"2025-02-01","S-1",firstFile],
  ["0000000042-25-000007","2025-02-09","8-A12B",firstFile],
];
function fixture(records = entries) {
  const [accessionNumber, filingDate, form, fileNumber] = [0,1,2,3].map(i => records.map(row => row[i]));
  return {cik:"0000000042",name:"Issuer",filings:{files:[{name:"archive.json"}],recent:{accessionNumber,filingDate,form,fileNumber}}};
}
const company = filingIdentity("0000000042", registration);

test("normalizes valid CIKs and preserves accession independently of filer prefix", () => {
  assert.deepEqual(company,{cik:"42",accession:registration});
  assert.equal(filingIdentity("0",registration),undefined);
  assert.equal(filingIdentity("42","0000000042-25-001"),undefined);
  assert.equal(filingIdentity("42/../../../",registration),undefined);
});

test("groups only documents for the exact selected SEC registration number", () => {
  const result = parseOfferingTimeline(fixture(),company);
  assert.equal(result.registrationNumber,firstFile);
  assert.equal(result.archiveFiles,1);
  assert.deepEqual(result.events.map(e=>e.form),["S-1","S-1/A","EFFECT","424B4"]);
  assert.match(result.events[2].url,/\/42\/999999999525000003\/9999999995-25-000003-index.htm$/);
  assert.deepEqual(parseOfferingTimeline(fixture(),filingIdentity("42",different)).events.map(e=>e.form),["F-1","424B4"]);
});

test("retains withdrawn-registration evidence without turning other forms into listing events", () => {
  const records = [...entries,["0000000042-25-000008","2025-04-01","RW",firstFile]];
  assert.equal(parseOfferingTimeline(fixture(records),company).events.at(-1).form,"RW");
});

test("missed or ineligible registration evidence fails explicitly", () => {
  assert.throws(()=>parseOfferingTimeline(fixture(),filingIdentity("43",registration)),/SEC_ISSUER_MISMATCH/);
  assert.throws(()=>parseOfferingTimeline(fixture(),filingIdentity("42",entries[2][0])),/SEC_REGISTRATION_NOT_IN_RECENT/);
  const payload = fixture();
  payload.filings.recent.fileNumber[5] = "";
  assert.throws(()=>parseOfferingTimeline(payload,company),/SEC_REGISTRATION_NUMBER_UNAVAILABLE/);
});

test("rejects crossed array schemas, duplicate anchors and malformed linked filing dates", () => {
  const wrong = fixture();
  wrong.filings.recent.form.pop();
  assert.throws(()=>parseOfferingTimeline(wrong,company),/SEC_SUBMISSIONS_SCHEMA_INVALID/);
  assert.throws(()=>parseOfferingTimeline(fixture([...entries,[registration,"2025-05-01","S-1",secondFile]]),company),/SEC_SUBMISSIONS_SCHEMA_INVALID/);
  const malformed = fixture();
  malformed.filings.recent.filingDate[2] = "2025-02-31";
  assert.throws(()=>parseOfferingTimeline(malformed,company),/SEC_OFFERING_MILESTONE_INVALID/);
});
