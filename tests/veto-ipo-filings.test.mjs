import assert from "node:assert/strict";
import test from "node:test";
import { parseSecRegistrationIndex, recentSecWeekdays, secIndexUrl } from "../src/domain/veto-ipo-filings.ts";

const header="Description: Filing index\nCIK|Company Name|Form Type|Date Filed|File Name\n---------\n";
const date="2026-11-20";
const row="1019034|Issuer|S-1/A|20261120|edgar/data/1019034/0001437749-26-037921.txt";

test("New York date determines weekdays and quarterly SEC index path", () => {
  assert.deepEqual(recentSecWeekdays(Date.parse("2026-11-23T02:00:00Z"), 2), ["2026-11-20","2026-11-19"]);
  assert.equal(secIndexUrl("2026-07-01"),"https://www.sec.gov/Archives/edgar/daily-index/2026/QTR3/master.20260701.idx");
  assert.throws(() => secIndexUrl("2026-09-31"));
});

test("exact registration forms preserve issuer, accession, form and source", () => {
  const results=parseSecRegistrationIndex(header+row+"\n"+row+"\n"+row.replace("S-1/A","10-Q"),date);
  assert.equal(results.length,1);
  assert.equal(results[0].form,"S-1/A");
  assert.equal(results[0].filed,date);
  assert.match(results[0].filingUrl,/\/1019034\/000143774926037921\/0001437749-26-037921-index\.htm$/);
});

test("unexpected schema, issuer mismatch, crossed dates and conflicting registrations fail closed", () => {
  assert.throws(() => parseSecRegistrationIndex("<html>Unavailable</html>",date));
  assert.throws(() => parseSecRegistrationIndex(header+row.replace("data/1019034","data/1019035"),date));
  assert.throws(() => parseSecRegistrationIndex(header+row.replace("20261120","20261121"),date));
  assert.throws(() => parseSecRegistrationIndex(header+row+"\n"+row.replace("S-1/A","S-1"),date));
});
