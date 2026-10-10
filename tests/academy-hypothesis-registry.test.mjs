import assert from "node:assert/strict";
import test from "node:test";
import {createHash} from "node:crypto";
import {syntheticDemo} from "../src/domain/education/research-lab.ts";
import {runDiscoveryBench} from "../src/domain/education/discovery-bench.ts";
import {
  emptyDiscoveryRegistry,addDiscoveryRegistration,addDiscoveryEvaluation,datasetDigest,
  validateDiscoveryRegistry,summarizeRegistry,REGISTRY_CAP,
} from "../src/lib/academy-hypothesis-registry.ts";

const ID="H-test-registry-00000001";
const time="2026-10-10T09:00:00.000Z";
const registration=(series=syntheticDemo(),postHoc=false)=>({
  id:ID,title:"Past volatility can improve magnitude MAE",nullHypothesis:"No improvement versus SMA10",
  falsification:"OOS candidate MAE >= SMA10 MAE",series,postHoc,createdAt:time,
});
async function started(series=syntheticDemo(),postHoc=false){
  return addDiscoveryRegistration(emptyDiscoveryRegistry(),registration(series,postHoc));
}
test("locally registered hypothesis stays clearly UNVERIFIED even on first evaluation",async()=>{
  const s=syntheticDemo(),r=runDiscoveryBench(s);
  const doc=await started(s);
  const full=await addDiscoveryEvaluation(doc,{series:s,result:r,registrationId:ID,reviewedAt:time,examinedBefore:false});
  assert.equal(full.version,1);
  assert.equal(full.events.length,2);
  const state=summarizeRegistry(full);
  assert.equal(state.registrations.length,1);
  assert.equal(state.evaluations.length,1);
  assert.equal(state.evaluations[0].status,"LOCAL_PREREGISTERED_UNVERIFIED");
  assert.equal(state.evaluations[0].findings.canTrade,false);
  assert.equal(state.evaluations[0].findings.validation,"NOT_STATISTICALLY_VALIDATED");
  assert.deepEqual(await validateDiscoveryRegistry(JSON.parse(JSON.stringify(full))),full);
});
test("second evaluation on same prices is always exploratory even with different hypothesis",async()=>{
  const s=syntheticDemo(),r=runDiscoveryBench(s);
  let doc=await started(s);
  doc=await addDiscoveryEvaluation(doc,{series:s,result:r,registrationId:ID,reviewedAt:time,examinedBefore:false});
  doc=await addDiscoveryEvaluation(doc,{series:s,result:r,registrationId:ID,reviewedAt:time,examinedBefore:false});
  const state=summarizeRegistry(doc);
  assert.equal(state.evaluations[1].status,"EXPLORATORY_REUSE_OR_POSTHOC");
  assert.equal(state.negative+state.positive<=state.evaluations.length,true);
});
test("registration after seeing the holdout remains post-hoc even if first log evaluation",async()=>{
  const s=syntheticDemo(),r=runDiscoveryBench(s);
  const doc=await started(s,true);
  const done=await addDiscoveryEvaluation(doc,{series:s,result:r,registrationId:ID,reviewedAt:time,examinedBefore:false});
  assert.equal(summarizeRegistry(done).evaluations[0].status,"EXPLORATORY_REUSE_OR_POSTHOC");
});
test("dataset switch invalidates registration binding, source label rename doesn't fool reuse detector",async()=>{
  const s=syntheticDemo(),r=runDiscoveryBench(s);
  let doc=await started(s);
  const changed={...s,rows:s.rows.map((row,i)=>i===80?{...row,close:row.close+10}:row)};
  assert.notEqual(await datasetDigest(s),await datasetDigest(changed));
  const mismatched=await addDiscoveryEvaluation(doc,{
    series:changed,result:runDiscoveryBench(changed),
    registrationId:ID,reviewedAt:time,examinedBefore:false});
  assert.equal(summarizeRegistry(mismatched).evaluations[0].status,"DATASET_MISMATCH");
  doc=await addDiscoveryEvaluation(doc,{series:s,result:r,registrationId:null,reviewedAt:time,examinedBefore:false});
  assert.equal(summarizeRegistry(doc).evaluations[0].status,"UNREGISTERED");
  assert.equal(await datasetDigest(s),await datasetDigest({...s,label:"A different invented provenance"}));
});
test("event chain rejects edited text, removed/reordered events and broken governance",async()=>{
  const s=syntheticDemo();
  let doc=await started(s);
  doc=await addDiscoveryEvaluation(doc,{series:s,result:runDiscoveryBench(s),registrationId:ID,reviewedAt:time,examinedBefore:false});
  const edit=structuredClone(doc);
  edit.events[0].value.title="Fake preregistration";
  await assert.rejects(()=>validateDiscoveryRegistry(edit),/SHA-256 mismatch/);
  const drop=structuredClone(doc);
  drop.events.shift();
  await assert.rejects(()=>validateDiscoveryRegistry(drop),/Broken registry/);
  const gov=structuredClone(doc);
  gov.events[1].value.findings.canTrade=true;
  await assert.rejects(()=>validateDiscoveryRegistry(gov),/evaluation or governance/);
  const redo=structuredClone(doc);
  redo.events[1].value.findings.improvementMAE=500000;
  const item=redo.events[1];
  item.sha256=createHash("sha256").update(JSON.stringify({seq:item.seq,kind:item.kind,previousHash:item.previousHash,value:item.value})).digest("hex");
  // Any browser owner can edit all hashes. This is illustrative proof that
  // a chain checksum cannot authenticate the underlying dataset/results.
  assert.equal((await validateDiscoveryRegistry(redo)).events[1].value.findings.improvementMAE,500000);
});
test("prior OOS examination survives page reload and forces post-hoc registration",async()=>{
  const s=syntheticDemo(),r=runDiscoveryBench(s);
  const first=await addDiscoveryEvaluation(emptyDiscoveryRegistry(),{
    series:s,result:r,registrationId:null,reviewedAt:time,examinedBefore:false,
  });
  const after=await addDiscoveryRegistration(first,{...registration({...s,label:"renamed CSV"}),postHoc:false});
  const entry=summarizeRegistry(after).registrations[0];
  assert.equal(entry.postHoc,true);
  const examined=await addDiscoveryEvaluation(after,{
    series:s,result:r,registrationId:ID,reviewedAt:time,examinedBefore:false,
  });
  assert.equal(summarizeRegistry(examined).evaluations[1].status,"EXPLORATORY_REUSE_OR_POSTHOC");
});

test("duplicate ids, unregistered references and invalid identifiers fail closed",async()=>{
  const s=syntheticDemo(),one=await started(s);
  await assert.rejects(()=>addDiscoveryRegistration(one,registration(s)),/Duplicate/);
  await assert.rejects(()=>addDiscoveryRegistration(emptyDiscoveryRegistry(),{...registration(s),id:"xx"}),/Invalid hypothesis/);
  await assert.rejects(()=>addDiscoveryRegistration(emptyDiscoveryRegistry(),{...registration(s),title:"  "}),/Invalid hypothesis/);
  await assert.rejects(()=>addDiscoveryEvaluation(emptyDiscoveryRegistry(),{
    series:s,result:runDiscoveryBench(s),registrationId:ID,reviewedAt:time,examinedBefore:false,
  }),/Unknown hypothesis/);
  assert.equal(REGISTRY_CAP,150);
});
