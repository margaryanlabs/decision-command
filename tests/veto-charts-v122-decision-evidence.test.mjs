import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decodeV122OwnerEvidence} from "../src/domain/veto-charts-v122-evidence-passport.ts";

const ID="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const HASH="b".repeat(64);
const receipt=(outcomes=null)=>({
 kind:"VETO_CHART_OWNER_EVIDENCE_V1",
 scope:"OWNER_CHART_PROSPECTIVE_ONLY",
 receiptId:ID,symbol:"BTC",interval:"5m",
 recordedAt:"2026-11-10T12:00:10Z",
 observedCloseAt:"2026-11-10T12:00:00Z",
 observedPrice:101,
 source:"Hyperliquid/candleSnapshot",methodology:"veto-market-memory/1.0",
 horizonBars:12,receiptSha256:HASH,sourceSha256:"a".repeat(64),
 receiptIntegrityVerified:true,
 outcomeState:outcomes?"OBSERVED":"PENDING",
 hypotheses:[
  {direction:"bullish",trigger:104,invalidation:98,lower:98,upper:104,
   evidenceIds:["BTC:5m:resistance:1"],
   outcome:outcomes?{result:"TRIGGERED",at:"2026-11-10T13:00:00Z",
     observationSha256:"c".repeat(64)}:null},
  {direction:"neutral",trigger:null,invalidation:null,lower:98,upper:104,
   evidenceIds:["BTC:5m:support:1","BTC:5m:resistance:1"],
   outcome:outcomes?{result:"RANGE_BROKEN",at:"2026-11-10T13:00:00Z",
     observationSha256:"c".repeat(64)}:null},
 ],
 institutionalLink:{state:"NOT_CONNECTED",decisionId:null},
 independentlyAttested:false,tradingReturnsMeasured:false,authorizesTrade:false,
});
const file=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("V122 contract is owner-bound, limited and omits all server-only secrets",()=>{
 const p=decodeV122OwnerEvidence({...receipt(),ownerId:"SECRET_OWNER",apiKey:"PRIVATE_KEY"},ID);
 assert.ok(p);
 assert.equal(p.kind,"VETO_CHART_OWNER_EVIDENCE_V1");
 assert.equal(p.scope,"OWNER_CHART_PROSPECTIVE_ONLY");
 assert.equal(p.outcomeState,"PENDING");
 assert.equal(p.independentlyAttested,false);
 assert.equal(p.tradingReturnsMeasured,false);
 assert.equal(p.authorizesTrade,false);
 assert.deepEqual(p.institutionalLink,{state:"NOT_CONNECTED",decisionId:null});
 assert.doesNotMatch(JSON.stringify(p),/SECRET_OWNER|PRIVATE_KEY/);
});
test("V122 observed pair is validated as full receipt, not win rate",()=>{
 const p=decodeV122OwnerEvidence(receipt(true),ID);
 assert.equal(p?.outcomeState,"OBSERVED");
 assert.equal(p?.hypotheses.length,2);
 assert.equal(p?.hypotheses[0].outcome?.result,"TRIGGERED");
 assert.equal(p?.authorizesTrade,false);
 assert.equal(Object.hasOwn(p,"winRate"),false);
});
test("V122 refuses a foreign id, fake independent certification and malformed hashes",()=>{
 const p=receipt();
 const bad=[
  {...p,receiptId:"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"},
  {...p,authorizesTrade:true},
  {...p,independentlyAttested:true},
  {...p,institutionalLink:{state:"CONNECTED",decisionId:"fake"}},
  {...p,receiptIntegrityVerified:false},
  {...p,receiptSha256:"ab"},
  {...p,sourceSha256:"zero"},
  {...p,source:"https://example.com/data"},
  {...p,symbol:"../BTC"},
  {...p,interval:"__proto__"},
  {...p,hypotheses:[]},
 ];
 for(const item of bad)assert.equal(decodeV122OwnerEvidence(item,ID),null);
});
test("V122 prohibits partial, inconsistent and cross-time outcome sets",()=>{
 const original=receipt(true);
 const bad=[
  {...original,outcomeState:"PENDING"},
  {...original,hypotheses:original.hypotheses.map((h,i)=>
    i?{...h,outcome:null}:h)},
  {...original,hypotheses:original.hypotheses.map((h,i)=>
    i?{...h,direction:"bullish"}:h)},
  {...original,hypotheses:original.hypotheses.map((h,i)=>
    i?{...h,outcome:{...h.outcome,result:"TRIGGERED"}}:h)},
  {...original,hypotheses:original.hypotheses.map((h,i)=>
    i?{...h,outcome:{...h.outcome,at:"2026-11-10T12:01:00Z"}}:h)},
  {...original,hypotheses:original.hypotheses.map((h,i)=>
    i?{...h,outcome:{...h.outcome,observationSha256:"invalid"}}:h)},
 ];
 for(const item of bad)assert.equal(decodeV122OwnerEvidence(item,ID),null);
});
test("V122 server route enforces auth, strict UUID, owner-filter and no data writes",()=>{
 const route=file("src/routes/api.charts-decision-evidence.ts");
 const server=file("src/lib/chart-prospective-memory.server.ts");
 assert.match(route,/verifyVetoChartsUser\(request\)/);
 assert.match(route,/AUTH_REQUIRED/);
 assert.match(route,/Vary":"Authorization"/);
 assert.match(route,/cache/i);
 assert.match(route,/url\.searchParams\.getAll\("receiptId"\)\.length!==1/);
 assert.match(route,/readOwnedChartDecisionEvidence\(user\.id,receiptId\)/);
 assert.match(route,/status==="NOT_FOUND"\)return reply\(\{ok:false,code:"NOT_FOUND"\},404\)/);
 assert.match(server,/owner_id:"eq\."\+ownerId,receipt_id:"eq\."\+receiptId/);
 assert.match(server,/if\(!row\)return \{status:"NOT_FOUND"/);
 assert.match(server,/reconstructStoredSnapshot\(row\)/);
 assert.match(server,/verifyRecordedReceipt/);
 assert.match(server,/shaRecordSource\(rows as ProspectiveSnapshot/);
 assert.match(server,/assessProspectiveHypothesis\(\{snapshot,hypothesis/);
 assert.match(server,/commonFutureSha!==recomputedSha/);
 assert.match(server,/snapshot\.sourceBars\.at\(-1\)!\.openTime\+\(i\+1\)\*step/);
 assert.match(server,/institutionalLink:\{state:"NOT_CONNECTED"/);
 assert.match(route,/GET:async/);
 assert.doesNotMatch(route,/POST:|PUT:|DELETE:/);
});
test("V122 browser UI requests passport only after an explicit click and clears on auth change",()=>{
 const ui=file("src/components/charts/veto-charts-prospective-memory.tsx");
 const passport=file("src/components/charts/veto-charts-v122-evidence-passport.tsx");
 assert.match(ui,/data-v122-open-passport/);
 assert.match(ui,/selectedPassport===r\.receipt_id/);
 assert.match(ui,/revision\.current\+\+/);
 assert.match(ui,/onAuthStateChange/);
 assert.match(passport,/fetch\("\/api\/charts-decision-evidence\?receiptId="/);
 assert.match(passport,/Authorization:"Bearer "\+token/);
 assert.match(passport,/decodeV122OwnerEvidence/);
 assert.match(passport,/event==="INITIAL_SESSION"\)return/);
 assert.match(passport,/controller\.abort\(\)/);
 assert.doesNotMatch(passport,/SUPABASE_SERVICE_ROLE_KEY|DATABASE_URL|createOrder|sendOrder/);
});
