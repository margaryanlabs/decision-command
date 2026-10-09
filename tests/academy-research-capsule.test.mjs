import assert from "node:assert/strict";
import test from "node:test";
import {syntheticDemo,runWalkForwardResearch} from "../src/domain/education/research-lab.ts";
import {createResearchCapsule,validateResearchCapsule,researchSourceStatement} from "../src/domain/education/research-capsule.ts";
import {normalizePublicVenueCandles,EDUCATION_HOUR_MS as H} from "../src/domain/education/market-history-normalization.ts";

test("portable capsule is deterministic for identical data + creation time and SHA256",async()=>{
  const s=syntheticDemo();
  const a=await createResearchCapsule(s,10,"2026-10-09T00:00:00.000Z");
  const b=await createResearchCapsule(s,10,"2026-10-09T00:00:00.000Z");
  assert.deepEqual(a,b);
  assert.match(a.sha256,/^[0-9a-f]{64}$/);
  assert.equal(a.payload.settings.trainBars,90);
  assert.equal(a.payload.research.verdict,"NOT_STATISTICALLY_VALIDATED");
});
test("capsule replay reproduces same folds but never upgrades provenance to a venue",async()=>{
  const s=syntheticDemo();
  const doc=await createResearchCapsule(s,15,"2026-10-09T00:00:00.000Z");
  const imported=await validateResearchCapsule(JSON.stringify(doc));
  assert.equal(imported.feeBps,15);
  assert.equal(imported.hash,doc.sha256);
  assert.equal(imported.series.kind,"uploaded");
  assert.match(imported.series.label,/UNVERIFIED SOURCE/);
  assert.deepEqual(imported.series.rows,s.rows);
  const a=runWalkForwardResearch(s,15),b=runWalkForwardResearch(imported.series,15);
  assert.deepEqual(a.folds,b.folds);
});
test("import rejects tampering with dataset and arithmetic",async()=>{
  const doc=await createResearchCapsule(syntheticDemo(),20);
  const bad=structuredClone(doc);
  bad.payload.rows[0][1]+=123;
  await assert.rejects(()=>validateResearchCapsule(JSON.stringify(bad)),/SHA-256 mismatch/);
  const noDigest=structuredClone(doc);noDigest.sha256="abc";
  await assert.rejects(()=>validateResearchCapsule(JSON.stringify(noDigest)),/schema/);
});
test("even a genuine venue capsule replays as explicitly unverified local data",async()=>{
  const base=Date.UTC(2026,9,1),now=base+150*H+30_000;
  const candles=Array.from({length:150},(_,i)=>({
    openTime:base+i*H,closeTime:base+(i+1)*H-1,
    open:100+i,high:102+i,low:99+i,close:101+i,volume:100,trades:10
  }));
  const series=normalizePublicVenueCandles(candles,"ETH",now,"Binance USDⓈ-M");
  assert.equal(researchSourceStatement(series).venue,"Binance USDⓈ-M");
  const doc=await createResearchCapsule(series,10);
  assert.equal(doc.payload.source.independentlyAuthenticated,false);
  const replay=await validateResearchCapsule(JSON.stringify(doc));
  assert.equal(replay.series.kind,"uploaded");
  assert.match(replay.series.label,/UNVERIFIED/);
});
test("capsule import has a strict size cap and malformed input cannot be accepted",async()=>{
  await assert.rejects(()=>validateResearchCapsule("not json"),/JSON/);
  await assert.rejects(()=>validateResearchCapsule("x".repeat(550_001)),/larger/);
});
