import {test} from "node:test";
import assert from "node:assert/strict";
import {assessVetoPaperValuation,VETO_PAPER_FRESH_MS}
 from "../src/domain/veto-charts-paper-valuation.ts";

const now=Date.parse("2026-11-14T18:00:00.000Z");
const run=(overrides={})=>({
 status:"RUNNING",initial:1000,equity:952.2,qty:0.0032,last_price:65100,
 last_observed_at:new Date(now-60_000).toISOString(),...overrides,
});
test("fresh running Paper quote may be labeled recent, not a real-money balance",()=>{
 const v=assessVetoPaperValuation(run(),now);
 assert.equal(v.state,"FRESH_RUNNING");
 assert.equal(v.isCurrent,true);
 assert.equal(v.hasVerifiedSnapshot,true);
 assert.equal(v.openVirtualPosition,true);
 assert.equal(v.ageMs,60_000);
});
test("a running server with stopped updates is stale at exact threshold",()=>{
 const v=assessVetoPaperValuation(run({
  last_observed_at:new Date(now-VETO_PAPER_FRESH_MS).toISOString(),
 }),now);
 assert.equal(v.state,"STALE_RUNNING");
 assert.equal(v.isCurrent,false);
 assert.equal(v.hasVerifiedSnapshot,true);
});
test("risk-halted bot with open position cannot claim current mark or protected exit",()=>{
 const v=assessVetoPaperValuation(run({
  status:"RISK_HALTED",
  last_observed_at:new Date(now-12*3600_000).toISOString(),
 }),now);
 assert.equal(v.state,"RISK_HALTED_OPEN");
 assert.equal(v.isCurrent,false);
 assert.equal(v.openVirtualPosition,true);
 assert.equal(v.hasVerifiedSnapshot,true);
});
test("risk-halted FLAT portfolio remains historical, not current",()=>{
 const v=assessVetoPaperValuation(run({status:"RISK_HALTED",qty:0,last_price:null}),now);
 assert.equal(v.state,"RISK_HALTED_FLAT");
 assert.equal(v.isCurrent,false);
 assert.equal(v.openVirtualPosition,false);
});
test("paused bot with an open virtual position is historical",()=>{
 const v=assessVetoPaperValuation(run({status:"PAUSED"}),now);
 assert.equal(v.state,"PAUSED_OPEN");
 assert.equal(v.isCurrent,false);
});
test("stopped/unknown statuses are historical, never live",()=>{
 const v=assessVetoPaperValuation(run({status:"STOPPED"}),now);
 assert.equal(v.state,"INACTIVE_HISTORICAL");
 assert.equal(v.isCurrent,false);
});
test("future and missing exchange observation clock fail closed",()=>{
 assert.equal(assessVetoPaperValuation(run({
  last_observed_at:new Date(now+1).toISOString(),
 }),now).state,"UNVERIFIED_SNAPSHOT");
 assert.equal(assessVetoPaperValuation(run({last_observed_at:null}),now)
 .hasVerifiedSnapshot,false);
});
test("bad equity/negative position/invalid last mark cannot be shown as valid",()=>{
 assert.equal(assessVetoPaperValuation(run({equity:NaN}),now)
 .hasVerifiedSnapshot,false);
 assert.equal(assessVetoPaperValuation(run({qty:-1}),now)
 .hasVerifiedSnapshot,false);
 assert.equal(assessVetoPaperValuation(run({last_price:null}),now)
 .hasVerifiedSnapshot,false);
});
test("running at less than threshold is fresh, then must expire without poll",()=>{
 const at=new Date(now-10).toISOString();
 assert.equal(assessVetoPaperValuation(run({last_observed_at:at}),now)
 .isCurrent,true);
 assert.equal(assessVetoPaperValuation(run({last_observed_at:at}),
 now+VETO_PAPER_FRESH_MS).isCurrent,false);
});
