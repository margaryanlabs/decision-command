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
 assert.equal(v.hasRecordedMark,true);
 assert.equal(v.openVirtualPosition,true);
 assert.equal(v.ageMs,60_000);
});
test("a running server with stopped updates is stale at exact threshold",()=>{
 const v=assessVetoPaperValuation(run({
  last_observed_at:new Date(now-VETO_PAPER_FRESH_MS).toISOString(),
 }),now);
 assert.equal(v.state,"STALE_RUNNING");
 assert.equal(v.isCurrent,false);
 assert.equal(v.hasRecordedMark,true);
});
test("risk-halted bot with open position cannot claim current mark or protected exit",()=>{
 const v=assessVetoPaperValuation(run({
  status:"RISK_HALTED",
  last_observed_at:new Date(now-12*3600_000).toISOString(),
 }),now);
 assert.equal(v.state,"RISK_HALTED_OPEN");
 assert.equal(v.isCurrent,false);
 assert.equal(v.openVirtualPosition,true);
 assert.equal(v.hasRecordedMark,true);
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
 .hasRecordedMark,false);
});
test("bad equity/negative position/invalid last mark cannot be shown as valid",()=>{
 assert.equal(assessVetoPaperValuation(run({equity:NaN}),now)
 .hasRecordedMark,false);
 assert.equal(assessVetoPaperValuation(run({qty:-1}),now)
 .hasRecordedMark,false);
 assert.equal(assessVetoPaperValuation(run({last_price:null}),now)
 .hasRecordedMark,false);
});
test("running at less than threshold is fresh, then must expire without poll",()=>{
 const at=new Date(now-10).toISOString();
 assert.equal(assessVetoPaperValuation(run({last_observed_at:at}),now)
 .isCurrent,true);
 assert.equal(assessVetoPaperValuation(run({last_observed_at:at}),
 now+VETO_PAPER_FRESH_MS).isCurrent,false);
});


test("numeric SQL strings retain honest Paper freshness only with a recorded mark",()=>{
 const snapshot=run({
  initial:"1000.00",equity:"952.2",qty:"0.0032",last_price:"65100.00"
 });
 const valued=assessVetoPaperValuation(snapshot,now);
 assert.equal(valued.state,"FRESH_RUNNING");
 assert.equal(valued.isCurrent,true);
 assert.equal(valued.hasRecordedMark,true);
 assert.equal(valued.openVirtualPosition,true);
 assert.equal(assessVetoPaperValuation({
  ...snapshot,status:"PAUSED"
 },now).state,"PAUSED_OPEN");
 const flat=assessVetoPaperValuation(run({
  initial:"1000",equity:"1000",qty:"0",last_price:null
 }),now);
 assert.equal(flat.state,"FRESH_RUNNING");
 assert.equal(flat.openVirtualPosition,false);
});
test("missing and malformed SQL numerics never become fabricated Paper values",()=>{
 for(const bad of [null,undefined,"","  ","NaN","Infinity","-Infinity",
   {},[],true,false]){
  for(const field of ["initial","equity","qty"]){
   const verdict=assessVetoPaperValuation(run({[field]:bad}),now);
   assert.equal(verdict.hasRecordedMark,false,field+" "+String(bad));
   assert.equal(verdict.isCurrent,false);
  }
 }
 for(const bad of ["",null,"NaN","Infinity","-10",{},true]){
  const verdict=assessVetoPaperValuation(run({last_price:bad}),now);
  assert.equal(verdict.hasRecordedMark,false,"invalid open-position last_price");
  assert.equal(verdict.openVirtualPosition,true);
 }
 assert.equal(assessVetoPaperValuation(run({equity:"-1"}),now)
  .state,"UNVERIFIED_SNAPSHOT");
 // A fresh heartbeat cannot make an impossible account or invalid SQL
 // price a valid mark. Flat no-mark snapshots remain legitimate.
 for(const initial of [0,"0","0.0"]){
  assert.equal(assessVetoPaperValuation(run({initial}),now)
   .state,"UNVERIFIED_SNAPSHOT");
 }
 for(const last_price of ["-1","0","  ",undefined,"NaN","Infinity",{}]){
  assert.equal(assessVetoPaperValuation(run({qty:"0",last_price}),now)
   .hasRecordedMark,false,"bad flat last mark");
 }
 assert.equal(assessVetoPaperValuation(run({qty:"0",last_price:null}),now)
  .hasRecordedMark,true,"flat bot may await its first recorded market mark");
});
