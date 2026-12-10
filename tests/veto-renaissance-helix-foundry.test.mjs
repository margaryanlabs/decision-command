import test from "node:test";
import assert from "node:assert/strict";
import {createFoundryRevision,appendFoundryRevision,HELIX_DRAFT_LIMIT} from "../src/domain/veto-helix-foundry.ts";
import {HELIX_PROTOCOL} from "../src/domain/veto-helix-research.ts";
const now=Date.UTC(2026,11,8),id="11111111-1111-4111-8111-111111111111";
const input={symbol:"BTC",hypothesis:"Research only",datasetRef:"candidate-2025-v1",trainStart:"2025-01-01",trainEnd:"2025-09-01",testEnd:"2025-12-01",feeBps:7,slippageBps:3,fundingBps:2};
test("passport binds baseline parameters without granting execution or verified evidence",()=>{
 const d=createFoundryRevision(input,id,1,now);
 assert.ok(d);
 assert.equal(d.protocol,"HELIX_RESEARCH_V1");
 assert.deepEqual(d.parameters,HELIX_PROTOCOL);
 assert.equal(d.datasetVerified,false);
 assert.equal(d.backtest,"NOT_RUN");
 assert.equal(d.validation,"NOT_RUN");
 assert.equal(d.paperAuthorized,false);
 assert.equal(d.liveAuthorized,false);
 assert.ok(Object.isFrozen(d)&&Object.isFrozen(d.parameters));
});
test("reject invalid dates, short or overlapping windows and unsupported input",()=>{
 for(const patch of [{symbol:"DOGE"},{trainStart:"2025-02-30"},{trainEnd:"2025-03-01"},{testEnd:"2025-08-01"},{testEnd:"2027-01-01"},{feeBps:-1},{slippageBps:Infinity},{fundingBps:9},{hypothesis:" "},{datasetRef:"x".repeat(161)}]){
  assert.equal(createFoundryRevision({...input,...patch},id,1,now),null);
 }
 assert.equal(createFoundryRevision(input,"foreign",1,now),null);
 assert.equal(createFoundryRevision(input,id,0,now),null);
});
test("append immutable revisions without rewriting prior hypotheses",()=>{
 const a=appendFoundryRevision([],input,id,now);
 const b=appendFoundryRevision(a,{...input,hypothesis:"Revised",symbol:"ETH"},id,now+1);
 assert.equal(a.length,1);assert.equal(b.length,2);
 assert.equal(b[0],a[0]);assert.equal(b[0].hypothesis,input.hypothesis);
 assert.equal(b[1].revision,2);assert.equal(b[1].symbol,"ETH");
 assert.ok(Object.isFrozen(b));
 assert.equal(appendFoundryRevision(b,input,id,now+1),null);
 assert.equal(appendFoundryRevision(b,input,"22222222-2222-4222-8222-222222222222",now+2),null);
});
test("bounded history never silently evicts an old version",()=>{
 let h=[];
 for(let i=0;i<HELIX_DRAFT_LIMIT;i++)h=appendFoundryRevision(h,input,id,now+i);
 assert.equal(h.length,HELIX_DRAFT_LIMIT);
 assert.equal(appendFoundryRevision(h,input,id,now+HELIX_DRAFT_LIMIT),null);
 assert.equal(h[0].revision,1);
});
