import test from "node:test";
import assert from "node:assert/strict";
import {probeEyeSources} from "../scripts/veto-eye-live-source-probe.mjs";
const now=Date.parse("2026-11-24T18:00:00Z"),clock=()=>now;
test("live source gate rejects a non-local target before network access",async()=>{
  let called=false;
  await assert.rejects(probeEyeSources("https://vetointelligence.com",{clock,fetcher:async()=>{called=true;return Response.json({});}}),/LOCAL_BUILD_REQUIRED/);
  assert.equal(called,false);
});
test("HTTP 200 with empty payload never passes, licensed calls opt-in only",async()=>{
  const paths=[];
  const result=await probeEyeSources("http://127.0.0.1:44981",{clock,fetcher:async url=>{paths.push(url.pathname+url.search);return Response.json({ok:true});}});
  assert.equal(result.passed,false);assert.equal(result.equityGate,"NOT_REQUESTED");
  assert.equal(paths.length,8);assert.ok(paths.every(p=>!p.includes("SPY")&&!p.includes("QQQ")));
  assert.ok(result.results.every(r=>r.status!=="OBSERVED"));
});
test("required equity coverage checks both ETFs; errors never pass",async()=>{
  const paths=[];
  const result=await probeEyeSources("http://127.0.0.1:44981",{clock,requireEquities:true,fetcher:async url=>{paths.push(url.search);return new Response("",{status:503});}});
  assert.equal(result.passed,false);assert.equal(result.equityGate,"REQUIRED");
  assert.equal(paths.length,10);assert.ok(paths.some(p=>p.includes("SPY")));assert.ok(paths.some(p=>p.includes("QQQ")));
});
