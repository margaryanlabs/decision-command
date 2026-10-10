import assert from "node:assert/strict";
import test from "node:test";
import { atlasScore, projectEvidenceAtlas, projectEvidenceEvents, availableAtlasScores } from "../src/domain/evidence-atlas.ts";

const now = Date.parse("2026-10-10T14:00:00Z");
const time = (delta) => new Date(now + delta).toISOString();
const snapshot = (extra = {}) => ({
  symbol: "BTC", state: "WAIT", isLive: true, hydrating: false, evidencePhase: "LIVE",
  updatedAt: now - 2_000, evidenceCoverage: 82, dataIntegrity: 94,
  integrity: {feed: 70, time: null, venues: 56},
  decision: {source: "MARKET_SAFETY"}, ...extra,
});

test("atlas has strict 0-100 bounds; invalid and unknown never become zero", () => {
  for (const value of [null,undefined,NaN,Infinity,-1,101,"80"]) assert.equal(atlasScore(value),null);
  assert.equal(atlasScore(0),0);
  assert.equal(atlasScore(100),100);
});

test("current decision preserves observed quality but distinguishes missing time integrity", () => {
  const [point]=projectEvidenceAtlas([snapshot()],now);
  assert.equal(point.current,true);
  assert.equal(point.decision,"WAIT");
  assert.equal(point.source,"MARKET_SAFETY");
  assert.equal(point.coverage,82);
  assert.equal(point.integrity,94);
  assert.equal(point.time,null);
  assert.deepEqual(availableAtlasScores(point).map(r=>r.key),["coverage","integrity","feed","venues"]);
});

test("cached / connecting snapshots never resurrect old scores or verdict", () => {
  const [point]=projectEvidenceAtlas([snapshot({isLive:false,hydrating:true,evidencePhase:"CONNECTING",state:"ENTER_LONG"})],now);
  assert.equal(point.current,false);
  assert.equal(point.decision,"UNAVAILABLE");
  assert.equal(point.source,"NONE");
  for(const score of availableAtlasScores(point)) assert.fail("Unexpected cached score "+score.key);
  assert.equal(point.observedAt,now-2_000); // historical timestamp permitted, never current
});

test("future observations and non-finite percent measurements fail closed", () => {
  const [future,invalid]=projectEvidenceAtlas([
    snapshot({updatedAt:now+90_000}),
    snapshot({symbol:"ETH",dataIntegrity:Infinity,evidenceCoverage:-2,integrity:{feed:101,time:NaN,venues:0}}),
  ],now);
  assert.equal(future.current,false);
  assert.equal(future.coverage,null);
  assert.equal(future.observedAt,null);
  assert.equal(invalid.integrity,null);
  assert.equal(invalid.coverage,null);
  assert.equal(invalid.feed,null);
  assert.equal(invalid.time,null);
  assert.equal(invalid.venues,0);
});

const event=(id,minute,state="WAIT",other={})=>({
  id,symbol:"BTC",observedAt:time(minute*60_000),state,
  source:"ADMISSION",summaryCode:"OBSERVED",confidence:null,...other,
});
test("chronology uses true relative timestamps and does not interpolate missing events", () => {
  const observations=[
    event("last",-1,"VETO"),event("first",-11,"WAIT"),event("middle",-6,"ENTER_LONG"),
    event("bad symbol",-3,"WAIT",{symbol:"ETH"}),
    event("future",20,"WAIT"),event("duplicate",-11,"WAIT",{id:"first"}),
    event("unavailable",-4,"UNAVAILABLE"),event("bogus",-3,"WAIT",{source:"NONE"}),
  ];
  const dots=projectEvidenceEvents(observations,"BTC",now);
  assert.deepEqual(dots.map(d=>d.id),["first","middle","last"]);
  assert.deepEqual(dots.map(d=>d.x),[0,50,100]);
  assert.deepEqual(dots.map(d=>d.y),[38,14,62]);
});

test("a single event is one observed point, not a fabricated line or percentage", () => {
  const dots=projectEvidenceEvents([event("single",-3,"ENTER_SHORT")],"BTC",now);
  assert.equal(dots.length,1);
  assert.equal(dots[0].x,50);
  assert.equal(dots[0].y,86);
});
