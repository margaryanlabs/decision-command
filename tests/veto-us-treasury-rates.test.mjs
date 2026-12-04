import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  TREASURY_TENORS,parseTreasuryCsv,summarizeTreasuryRates,
} from "../src/domain/veto-us-treasury-rates.ts";

const header="Date,1 Mo,3 Mo,6 Mo,1 Yr,2 Yr,3 Yr,5 Yr,7 Yr,10 Yr,20 Yr,30 Yr";
const makeRow=(day,vals={})=>[
  "11/"+String(day).padStart(2,"0")+"/2026",
  ...["1 Mo","3 Mo","6 Mo","1 Yr","2 Yr","3 Yr","5 Yr","7 Yr","10 Yr","20 Yr","30 Yr"]
    .map(key=>Object.hasOwn(vals,key)?vals[key]:
      key==="2 Yr"?"4.00":key==="10 Yr"?"4.50":key==="3 Mo"?"3.80":"4.25"),
].join(",");
const sample=[header,...[16,17,18,19,20,21].map(day=>makeRow(day))].join("\r\n");
const now=Date.UTC(2026,10,23,12);
test("Treasury daily curve uses official tenor identities, not crypto/perp symbols",()=>{
  assert.equal(TREASURY_TENORS.length,11);
  assert.deepEqual(TREASURY_TENORS.map(x=>x.label),
    ["1M","3M","6M","1Y","2Y","3Y","5Y","7Y","10Y","20Y","30Y"]);
});
test("Treasury source annual CSV is parsed into day-aligned series, never fabricated weekends",()=>{
  const parsed=parseTreasuryCsv(sample,2026,now);
  assert.equal(parsed.length,6);
  assert.equal(parsed[0].date,"2026-11-16");
  assert.equal(parsed[5].date,"2026-11-21");
  assert.equal(parsed[0].yields["2Y"],4);
  assert.equal(parsed[0].yields["10Y"],4.5);
  const result=summarizeTreasuryRates(sample,2026,now);
  assert.equal(result.latest.date,"2026-11-21");
  assert.equal(result.spread2s10sBps,50);
  assert.equal(result.spread3m10yBps,70);
  assert.equal(result.source,"US_TREASURY_PAR");
  assert.match(result.sourceUrl,/home\.treasury\.gov/);
});
test("Sparse rates remain absent, not interpolated",()=>{
  const csv=[header,...[16,17,18,19,20,21].map(day=>
    makeRow(day,{"20 Yr":"N/A","30 Yr":"","2 Yr":day===21?"4.00":"3.90"}),
  )].join("\n");
  const result=summarizeTreasuryRates(csv,2026,now);
  assert.equal(result.latest.yields["20Y"],undefined);
  assert.equal(result.latest.yields["30Y"],undefined);
  assert.equal(result.spread2s10sBps,50);
});
test("Unvalidated dates, duplicate source dates, bad rates, and schema drift fail",()=>{
  const fixture=day=>[header,...[16,17,18,19,20].map(makeRow),makeRow(day)].join("\n");
  assert.throws(()=>parseTreasuryCsv(fixture(20),2026,now),/TREASURY_DUPLICATE_DATE/);
  assert.throws(()=>parseTreasuryCsv(fixture(32),2026,now),/TREASURY_INVALID_DATE/);
  assert.throws(()=>parseTreasuryCsv(fixture(21).replace("4.50","Infinity"),2026,now),/TREASURY_INVALID_RATE/);
  assert.throws(()=>parseTreasuryCsv(fixture(21).replace("10 Yr","10-Year"),2026,now),/TREASURY_SCHEMA_MISMATCH/);
  assert.throws(()=>parseTreasuryCsv(sample,2025,now),/TREASURY_INVALID_DATE/);
});
test("Treasury integration creates an independent read-only context route, no trading mutation",()=>{
  const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const api=read("src/routes/api.charts-us-treasury-rates.ts");
  const server=read("src/lib/veto-us-treasury-rates.server.ts");
  const route=read("src/routes/_shell.treasury-rates.tsx");
  assert.match(api,/GET:/);
  assert.doesNotMatch(api,/POST:|sendOrder|privateKey|apiKey|executeTrade/);
  assert.match(server,/daily-treasury-rates\.csv/);
  assert.match(route,/\/api\/charts-us-treasury-rates/);
  assert.match(route,/\/world-macro/);
  assert.match(route,/daily par yield curve/);
});
