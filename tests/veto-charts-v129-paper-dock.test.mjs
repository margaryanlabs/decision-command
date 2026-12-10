import test from "node:test";
import assert from "node:assert/strict";
import {
 parsePaperDockOwnerRuns,parseVerifiedPrivatePaperPulse,choosePaperDockRun,isFreshPaperDockHeartbeat,
 paperDockOwnerRunLink,paperDockRunStatus,
} from "../src/domain/veto-charts-v129-paper-dock.ts";
const base=(partial={})=>({
 id:"qa-owner",public_observer:false,symbol:"BTC",
 strategy:"MOMENTUM",status:"RUNNING",
 initial:1000,equity:999,last_observed_at:"2026-11-11T14:00:00Z",
 last_decision:"WAIT",last_reason:"EVIDENCE_GAP",...partial,
});
test("V129 owner-only decoder rejects unknown, duplicate or corrupted runs",()=>{
 assert.deepEqual(parsePaperDockOwnerRuns({runs:[base(),
   base({id:"public",public_observer:true,equity:20000})]}),[base()]);
 for(const broken of [
  {runs:[base(),base()]},null,{runs:"bad"}, {runs:[{id:"spoofed"}]},
  {runs:[base({public_observer:null})]},
  {runs:[base({equity:"999"})]},
  {runs:[base({last_observed_at:"yesterday"})]},
  {runs:[base({id:"../../other"})]},
  {runs:[base({status:"RUNNING/PAUSED"})]},
 ])assert.throws(()=>parsePaperDockOwnerRuns(broken));
});
test("V129 expires heartbeat without depending on inbound server events",()=>{
 const now=Date.parse("2026-11-11T14:01:00Z");
 assert.equal(isFreshPaperDockHeartbeat(base().last_observed_at,now),true);
 assert.equal(isFreshPaperDockHeartbeat(base().last_observed_at,now+160000),false);
 assert.equal(isFreshPaperDockHeartbeat("2099-01-01T00:00:00Z",now),false);
 assert.equal(isFreshPaperDockHeartbeat(null,now),false);
 assert.equal(paperDockRunStatus(base(),now),"LIVE");
 assert.equal(paperDockRunStatus(base(),now+160000),"STALE");
 assert.equal(paperDockRunStatus(base({status:"PAUSED"}),now),"PAUSED");
 assert.equal(paperDockRunStatus(base({status:"RISK_HALTED"}),now),"RISK_HALTED");
});
test("V129 keeps exact market identity and never sums different bots",()=>{
 const owner=base(),eth=base({id:"eth",symbol:"ETH",equity:10});
 assert.deepEqual(choosePaperDockRun([eth,owner],"BTC"),owner);
 assert.equal(choosePaperDockRun([eth],"BTC"),null);
 assert.equal(paperDockOwnerRunLink("qa-owner"),"/account/?view=bots&run=qa-owner");
 assert.equal(paperDockOwnerRunLink("../bad"),null);
 assert.equal(paperDockOwnerRunLink("X".repeat(129)),null);
});

test("V131 two same-market owner runs remain distinct; public observers excluded",()=>{
 const alpha=base(), beta=base({id:"qa-breakout",strategy:"BREAKOUT",
   equity:900,status:"PAUSED",last_reason:"EXPLICIT_WAIT"});
 const observer=base({id:"qa-public",public_observer:true,equity:123456});
 const parsed=parsePaperDockOwnerRuns({runs:[alpha,beta,observer]});
 assert.equal(parsed.length,2);
 assert.deepEqual(parsed.map(r=>r.id),["qa-owner","qa-breakout"]);
 assert.deepEqual(choosePaperDockRun(parsed,"BTC"),alpha);
 assert.equal(parsed.find(r=>r.id==="qa-breakout")?.last_reason,"EXPLICIT_WAIT");
});

test("V129 accepts truthful pre-observation null markers but never fabricated objects",()=>{
 const run=base({last_decision:null,last_reason:null});
 assert.deepEqual(parsePaperDockOwnerRuns({runs:[run]}),[run]);
 for(const malformed of [
  base({last_decision:{"reported":"WAIT"}}),
  base({last_reason:["NOT_AN_OBSERVATION"]}),
  base({last_decision:undefined}),
  base({last_reason:undefined}),
  base({last_reason:"x".repeat(3001)}),
 ])assert.throws(()=>parsePaperDockOwnerRuns({runs:[malformed]}));
});

test("V129 chart Paper Dock requires the same verified private transport as account Pulse",()=>{
 const full=base({created_at:"2026-11-10T14:00:00Z",risk_mode:"balanced",
   cash:"999",qty:0,realized:-1,fees:1,high_water:1000,last_price:100,
   initial:"1000",equity:"999",ticks:[],fills:[]});
 const alt={...full,id:"qa-breakout",strategy:"BREAKOUT",status:"PAUSED",equity:"975"};
 const envelope=runs=>({mode:"FORWARD_PAPER",runs});
 const accepted=parseVerifiedPrivatePaperPulse(envelope([full,alt]));
 assert.deepEqual(accepted.map(x=>[x.id,x.equity]),[["qa-owner",999],["qa-breakout",975]]);
 assert.equal(choosePaperDockRun(accepted,"BTC")?.id,"qa-owner");
 assert.deepEqual(parseVerifiedPrivatePaperPulse(envelope([])),[]);
 for(const invalid of [
   {runs:[full]}, {mode:"PUBLIC",runs:[full]}, envelope([full,{...alt,public_observer:true}]),
   envelope([full,{...alt,id:full.id}]), envelope([{...full,ticks:[{slot:"broken"}]}]),
   envelope([{...full,public_observer:null}]), envelope([{...full,equity:"NaN"}]),
   envelope([{...full,fills:[{id:"broken"}]}]), envelope([{...full,risk_mode:"__proto__"}])
 ]) assert.throws(()=>parseVerifiedPrivatePaperPulse(invalid),/PAPER_UNVERIFIED_DASHBOARD/);
});
