import test from "node:test";
import assert from "node:assert/strict";
import {decideChartsCapability,resolveChartsOwnerTier} from "../src/domain/veto-charts-tier-access.ts";

const ownerId="00000000-0000-4000-8000-000000000001";
const other="00000000-0000-4000-8000-000000000002";
const nowMs=Date.parse("2026-12-05T00:00:00Z");
const iso=ms=>new Date(ms).toISOString();
const membership={user_id:ownerId,plan_code:"PRO",status:"active",active_from:iso(nowMs-1000),active_until:iso(nowMs+1000)};
const legacy={user_id:ownerId,tier:"PRO",active_until:iso(nowMs+2000)};
const decide=changes=>decideChartsCapability({ownerId,membership,legacy,capability:"SERVER_RESEARCH",nowMs,...changes});

test("expiry is exclusive even when a legacy PRO grant remains",()=>{
 assert.equal(decide({nowMs:nowMs+999}).decision,"ALLOW");
 assert.equal(decide({nowMs:nowMs+1000}).decision,"PLAN_REQUIRED");
});
test("revocation and downgrade override prior legacy grants",()=>{
 for(const status of ["revoked","expired","pending"])assert.equal(decide({membership:{...membership,status}}).effectivePlan,"FREE");
 assert.equal(decide({membership:{...membership,plan_code:"PLUS"}}).decision,"PLAN_REQUIRED");
 assert.equal(decide({membership:{...membership,status:"cancel_at_period_end"}}).decision,"ALLOW");
});
test("legacy fallback only when current membership is absent",()=>{
 assert.equal(decide({membership:null}).decision,"ALLOW");
 for(const bad of [{...membership,user_id:other},{},[],"invalid"])assert.equal(decide({membership:bad}).decision,"PLAN_REQUIRED");
});
test("unknown or inherited capability keys are unavailable",()=>{
 for(const capability of ["UNKNOWN","constructor","toString","__proto__","RESEARCH_API_FUTURE"])
  assert.deepEqual(decide({capability}),{decision:"PLAN_UNAVAILABLE",requiredPlan:"RESEARCH",effectivePlan:"FREE"});
});
test("invalid owner or clock cannot grant PRO",()=>{
 assert.equal(resolveChartsOwnerTier(other,membership,legacy,nowMs),"FREE");
 assert.equal(resolveChartsOwnerTier(ownerId,membership,legacy,NaN),"FREE");
 assert.equal(resolveChartsOwnerTier(ownerId,membership,legacy,0),"FREE");
});
