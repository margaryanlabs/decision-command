import test from "node:test";
import assert from "node:assert/strict";
import { acquirePublicReadPermit, notePublicReadOverload, publicReadCircuitBlocked } from "../src/lib/read-model-pressure.ts";

test("public read gate limits simultaneous readers, and abort removes queued work", async()=>{
  const controllers=Array.from({length:5},()=>new AbortController());
  const releases=await Promise.all(controllers.slice(0,3).map(c=>acquirePublicReadPermit(c.signal)));
  let granted=false;
  const fourth=acquirePublicReadPermit(controllers[3].signal).then(release=>{granted=true;return release});
  const abandoned=acquirePublicReadPermit(controllers[4].signal);
  controllers[4].abort();
  await assert.rejects(abandoned,/READ_MODEL_ABORTED/);
  await Promise.resolve();assert.equal(granted,false);
  releases[0]();
  const release=await fourth;assert.equal(granted,true);
  release();releases[1]();releases[2]();
  releases[2]();
});
test("overload opens bounded fail-closed circuit", async()=>{
  notePublicReadOverload(Date.now());
  assert.equal(publicReadCircuitBlocked(),true);
  await assert.rejects(acquirePublicReadPermit(new AbortController().signal),/READ_MODEL_BACKPRESSURE/);
});
