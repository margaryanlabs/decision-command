import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {calculateEyeMacroSurprise} from "../src/domain/eye-macro-surprise-gate.ts";

const releaseAt=Date.parse("2026-11-23T13:30:00Z");
const now=releaseAt+4*3600000;
const first={
  eventId:"BLS:CPI:2026-10",metric:"CPI_YOY_NSA",referencePeriod:"2026-10",
  releasedAt:releaseAt,capturedAt:releaseAt+30000,value:3.2,
  unit:"PERCENTAGE_POINTS",sourceUrl:"https://www.bls.gov/news.release/cpi.nr0.htm",
  originalVintage:"BLS_FIRST_PUBLICATION_ARCHIVE"
};
const consensus={
  eventId:first.eventId,metric:first.metric,referencePeriod:first.referencePeriod,
  provider:"TEST_APPROVED_VENDOR",capturedAt:releaseAt-3600000,
  expected:3.1,unit:"PERCENTAGE_POINTS",
  sourceUrl:"https://research.vendor.example/consensus/2026-cpi",
  vintage:"LICENSED_PRERELEASE_CONSENSUS_CAPTURE"
};

test("No approved consensus provider means surprise unavailable by default",()=>{
  assert.equal(calculateEyeMacroSurprise(first,consensus,[],now),null);
  assert.equal(calculateEyeMacroSurprise(first,consensus,["OTHER_VENDOR"],now),null);
  assert.equal(calculateEyeMacroSurprise(first,null,["TEST_APPROVED_VENDOR"],now),null);
  assert.equal(calculateEyeMacroSurprise(null,consensus,["TEST_APPROVED_VENDOR"],now),null);
});

test("A verified prerelease captured survey and archived first release can yield descriptive surprise",()=>{
  const out=calculateEyeMacroSurprise(first,consensus,["TEST_APPROVED_VENDOR"],now);
  assert.ok(out);
  assert.ok(Math.abs(out.difference-.1)<1e-9);
  assert.equal(out.unit,"PERCENTAGE_POINTS");
  assert.equal(out.classification,"OBSERVED_SURPRISE_NOT_CAUSAL_EFFECT");
  assert.equal(out.firstRelease,3.2);
  assert.equal(out.expected,3.1);
});

test("BLS current-revision API series cannot masquerade as first-publication evidence",()=>{
  const changed={...first,originalVintage:"CURRENT_RETRIEVAL_NOT_FIRST_RELEASE"};
  assert.equal(calculateEyeMacroSurprise(changed,consensus,["TEST_APPROVED_VENDOR"],now),null);
  assert.equal(calculateEyeMacroSurprise({...first,sourceUrl:"https://bls-fake.example/cpi"},
    consensus,["TEST_APPROVED_VENDOR"],now),null);
});

test("Post-release forecast / wrong period / mismatched unit / late archive are rejected",()=>{
  const allowed=["TEST_APPROVED_VENDOR"];
  assert.equal(calculateEyeMacroSurprise(first,
    {...consensus,capturedAt:releaseAt+1},allowed,now),null);
  assert.equal(calculateEyeMacroSurprise(first,
    {...consensus,referencePeriod:"2026-09"},allowed,now),null);
  assert.equal(calculateEyeMacroSurprise(first,
    {...consensus,unit:"THOUSAND_PERSONS"},allowed,now),null);
  assert.equal(calculateEyeMacroSurprise({...first,capturedAt:releaseAt+25*3600000},
    consensus,allowed,now+25*3600000),null);
  assert.equal(calculateEyeMacroSurprise({...first,eventId:"OTHER"},
    {...consensus,eventId:"OTHER"},allowed,now),null);
});

test("Surprise is unavailable before actual official release time",()=>{
  assert.equal(calculateEyeMacroSurprise(first,consensus,["TEST_APPROVED_VENDOR"],
    releaseAt-1),null);
});

test("Macro surprise gate contains no causal forecasts, trading orders or fake model scores",()=>{
  const source=readFileSync(new URL("../src/domain/eye-macro-surprise-gate.ts",import.meta.url),"utf8");
  assert.match(source,/OBSERVED_SURPRISE_NOT_CAUSAL_EFFECT/);
  assert.match(source,/approvedProviders\.length/);
  assert.doesNotMatch(source,/placeOrder|sendOrder|predictPrice|Math\.random|approvalToTrade/);
});

test("Point-in-time surprise rejects an archive captured after the research clock",()=>{
  const allowed=["TEST_APPROVED_VENDOR"];
  assert.equal(calculateEyeMacroSurprise(first,consensus,allowed,releaseAt+1),null);
  assert.ok(calculateEyeMacroSurprise(first,consensus,allowed,first.capturedAt));
});
