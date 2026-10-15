import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createVetoPublicReadBackpressure} from "../src/domain/veto-public-read-backpressure.ts";

test("upstream timeout gives short load shedding without live data simulation",async()=>{
  let now=100_000;
  const guard=createVetoPublicReadBackpressure(12_000,()=>now);
  let calls=0;
  await assert.rejects(guard.run(async()=>{calls++;throw Error("upstream 503")}),/upstream 503/);
  await assert.rejects(guard.run(async()=>{calls++;return {status:"CURRENT"}}),/PUBLIC_READ_MODEL_BACKOFF/);
  assert.equal(calls,1);
  now+=12_001;
  assert.deepEqual(await guard.run(async()=>{calls++;return {status:"CURRENT"}}),{status:"CURRENT"});
  assert.equal(calls,2);
});

test("success is never cached and every new read checks its actual source",async()=>{
 const guard=createVetoPublicReadBackpressure();
 let n=0;
 assert.deepEqual(await guard.run(async()=>({request:++n})),{request:1});
 assert.deepEqual(await guard.run(async()=>({request:++n})),{request:2});
});

test("invalid cooldown cannot accidentally suppress source forever",()=>{
 assert.throws(()=>createVetoPublicReadBackpressure(-1),/INVALID_READ_MODEL_BACKOFF/);
 assert.throws(()=>createVetoPublicReadBackpressure(65_000),/INVALID_READ_MODEL_BACKOFF/);
});

test("real public pipeline coalesces inflight reads; model blocks concurrent outage retries",()=>{
 const pipeline=readFileSync(new URL("../src/lib/veto-public-pipeline.server.ts",import.meta.url),"utf8");
 const model=readFileSync(new URL("../src/lib/veto-public-readout.server.ts",import.meta.url),"utf8");
 assert.match(pipeline,/let pending:Promise<unknown>\|null=null/);
 assert.match(pipeline,/if\(pending\)return pending/);
 assert.match(pipeline,/backpressure\.run\(async\(\)=>/);
 assert.match(pipeline,/return buildVetoPublicPipelineReadout|buildVetoPublicPipelineReadout\(rows,Date\.now\(\),symbol\)/);
 assert.match(model,/backpressure\.run\(async\(\)=>/);
 assert.doesNotMatch(pipeline,/cachedHealthy|lastKnownGood|staleAsLive/);
 assert.doesNotMatch(model,/cachedHealthy|lastKnownGood|staleAsLive/);
});
