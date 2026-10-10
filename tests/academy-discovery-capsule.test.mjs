import assert from "node:assert/strict";
import test from "node:test";
import {createHash} from "node:crypto";
import {syntheticDemo} from "../src/domain/education/research-lab.ts";
import {createDiscoveryCapsule,replayDiscoveryCapsule} from "../src/domain/education/discovery-capsule.ts";
function resign(x){const c=structuredClone(x);c.sha256=createHash("sha256").update(JSON.stringify(c.payload)).digest("hex");return JSON.stringify(c);}
test("capsule round trip recalculates all results and revokes original source trust",async()=>{
 const demo=syntheticDemo(),at="2026-10-10T10:00:00.000Z";
 const a=await createDiscoveryCapsule(demo,at),b=await createDiscoveryCapsule(demo,at);
 assert.deepEqual(a,b);
 assert.equal(a.payload.governance.tradingEnabled,false);
 assert.equal(a.payload.governance.automaticPromotion,false);
 assert.equal(a.payload.source.independentlyAuthenticated,false);
 const loaded=await replayDiscoveryCapsule(JSON.stringify(a));
 assert.equal(loaded.series.kind,"uploaded");
 assert.match(loaded.series.label,/UNVERIFIED LOCAL SOURCE/);
 assert.deepEqual(loaded.series.rows,demo.rows);
 assert.equal(loaded.result.validation,"NOT_STATISTICALLY_VALIDATED");
 assert.equal(loaded.promotionAllowed,false);
 assert.equal(loaded.canTrade,false);
});
test("mutated data and changed result rejected even if malicious party re-signs",async()=>{
 const packet=await createDiscoveryCapsule(syntheticDemo());
 const edited=structuredClone(packet);edited.payload.data[55][1]+=12;
 await assert.rejects(()=>replayDiscoveryCapsule(JSON.stringify(edited)),/SHA-256 mismatch/);
 const falsified=structuredClone(packet);falsified.payload.report.improvementMAE=1000;
 await assert.rejects(()=>replayDiscoveryCapsule(resign(falsified)),/cannot be reproduced/);
 const authority=structuredClone(packet);authority.payload.governance.tradingEnabled=true;
 await assert.rejects(()=>replayDiscoveryCapsule(resign(authority)),/isolation/);
 const source=structuredClone(packet);source.payload.source.independentlyAuthenticated=true;
 await assert.rejects(()=>replayDiscoveryCapsule(resign(source)),/isolation/);
});
test("import rejects malformed data, invalid cadence and excessive payload",async()=>{
 const doc=await createDiscoveryCapsule(syntheticDemo());
 await assert.rejects(()=>replayDiscoveryCapsule("not JSON"),/JSON/);
 await assert.rejects(()=>replayDiscoveryCapsule("x".repeat(700001)),/700 KB/);
 const malformed=structuredClone(doc);malformed.payload.data[5][0]+=3000;
 await assert.rejects(()=>replayDiscoveryCapsule(resign(malformed)),/Missing, duplicated/);
});
