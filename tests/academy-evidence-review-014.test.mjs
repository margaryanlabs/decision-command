import assert from "node:assert/strict";
import test from "node:test";
import {createHash} from "node:crypto";
import {syntheticDemo} from "../src/domain/education/research-lab.ts";
import {createDiscoveryCapsule} from "../src/domain/education/discovery-capsule.ts";
import {freezeDiscoveryForReplication,evaluateReplication,REPLICATION_PROTOCOL} from "../src/domain/education/replication-gate.ts";
import {reviewEvidence014,REVIEW_PROTOCOL} from "../src/domain/education/evidence-review-014.ts";

const UTC="2026-10-10T12:00:00.000Z";
function future(original){
  let price=original.rows.at(-1).close;
  const period=original.rows[1].time-original.rows[0].time;
  const start=original.rows.at(-1).time+period;
  return {kind:"synthetic",label:"ARTIFICIAL FUTURE | NOT MARKET DATA",rows:Array.from({length:240},(_,i)=>{
    price*=1+.006*Math.sin(i*.6)+.009*Math.cos(i*.13);
    return {time:start+i*period,close:price};
  })};
}
async function packet(){
  const discovery=syntheticDemo(),later=future(discovery);
  const original=await createDiscoveryCapsule(discovery,UTC);
  const plan=freezeDiscoveryForReplication(discovery);
  const result=evaluateReplication(plan,later,7);
  const report={
    warning:"RESEARCH ONLY / NO INDEPENDENT ATTESTATION. Conditional sign-test assumptions unverified. NOT TRADABLE.",
    protocol:REPLICATION_PROTOCOL.id,createdAt:UTC,
    sourceClaim:{original:discovery.label,confirmation:later.label,authenticity:"NOT_VERIFIED"},
    confirmationRows:later.rows.map(r=>[r.time,r.close]),
    plan,outcome:{...result,pairs:undefined},
    localReuseDetected:false,localHistoryAvailable:true,
    note:"Local JSON can be edited or forged; this export has no external timestamp or authoritative signature.",
  };
  return {capsule:original,report,discovery,later};
}
const hashed=o=>JSON.stringify({...o,sha256:createHash("sha256").update(JSON.stringify(o.payload)).digest("hex")});
test("review of both genuine export formats reproduces math but NEVER attests independent science",async()=>{
  const {capsule,report}=await packet();
  const evidence=await reviewEvidence014(JSON.stringify(capsule),JSON.stringify(report),UTC);
  assert.equal(evidence.protocol,REVIEW_PROTOCOL);
  assert.equal(evidence.status,"MATHEMATICALLY_REPRODUCED_UNVERIFIED");
  assert.equal(evidence.sourceType,"SYNTHETIC");
  assert.equal(evidence.countedAttemptsClaim,7);
  assert.equal(evidence.passingMathChecks,7);
  assert.equal(evidence.omittedExternalClaims,4);
  assert.equal(evidence.sourceAuthenticated,false);
  assert.equal(evidence.blindHoldoutAuthenticated,false);
  assert.equal(evidence.statisticalValidation,false);
  assert.equal(evidence.independentReviewerVerified,false);
  assert.equal(evidence.tradingAuthorized,false);
  assert.equal(evidence.automaticPromotion,false);
  assert.equal(evidence.decision,"MANUAL_RESEARCH_REVIEW_ONLY");
  assert.match(evidence.receiptHash,/^[a-f0-9]{64}$/);
  assert.ok(evidence.checks.some(x=>x.id==="COMPLETE_ATTEMPT_HISTORY"&&x.status==="NOT_ATTESTED"));
  assert.deepEqual(evidence,await reviewEvidence014(JSON.stringify(capsule),JSON.stringify(report),UTC));
});
test("reject edited model, train MAE, original last bar or source category",async()=>{
  const {capsule,report}=await packet();
  const wrong=structuredClone(report);
  wrong.plan.frozenModel=wrong.plan.frozenModel==="EWMA_FAST_035"?"EWMA_SLOW_008":"EWMA_FAST_035";
  await assert.rejects(()=>reviewEvidence014(JSON.stringify(capsule),JSON.stringify(wrong),UTC),/frozen model/);
  const x=structuredClone(report);x.plan.selectionTrainMae+=1;
  await assert.rejects(()=>reviewEvidence014(JSON.stringify(capsule),JSON.stringify(x),UTC),/frozen model/);
  const y=structuredClone(report);y.plan.sourceLastUtc-=86400000;
  await assert.rejects(()=>reviewEvidence014(JSON.stringify(capsule),JSON.stringify(y),UTC),/frozen model/);
  const z=structuredClone(report);z.plan.sourceKind="venue";
  await assert.rejects(()=>reviewEvidence014(JSON.stringify(capsule),JSON.stringify(z),UTC),/source category/);
});
test("deny forged numerical results even if both checksums and protocol names appear valid",async()=>{
  const {capsule,report}=await packet();
  const forged=structuredClone(report);forged.outcome.improvementMAE=999;
  await assert.rejects(()=>reviewEvidence014(JSON.stringify(capsule),JSON.stringify(forged),UTC),/did not reproduce/);
  const family=structuredClone(report);family.outcome.testsCounted=140;
  await assert.rejects(()=>reviewEvidence014(JSON.stringify(capsule),JSON.stringify(family),UTC),/did not reproduce/);
  const p=structuredClone(report);p.outcome.tradingAuthorized=true;
  await assert.rejects(()=>reviewEvidence014(JSON.stringify(capsule),JSON.stringify(p),UTC),/governance|certified/);
  const plan=structuredClone(report);plan.plan.approval="TRADE";
  await assert.rejects(()=>reviewEvidence014(JSON.stringify(capsule),JSON.stringify(plan),UTC),/governance/);
  const alias=structuredClone(report);alias.outcome.plan.frozenModel=report.plan.frozenModel==="SMA30_ABS_RETURN"?"EWMA_FAST_035":"SMA30_ABS_RETURN";
  await assert.rejects(()=>reviewEvidence014(JSON.stringify(capsule),JSON.stringify(alias),UTC),/frozen model|did not reproduce/);
});
test("reject altered prices even with maliciously recomputed file checksum unless both stages match",async()=>{
 const {capsule,report}=await packet();
 const modified=structuredClone(capsule);
 modified.payload.data[20][1]*=1.09;
 await assert.rejects(()=>reviewEvidence014(JSON.stringify(modified),JSON.stringify(report),UTC),/SHA-256 mismatch/);
 await assert.rejects(()=>reviewEvidence014(hashed(modified),JSON.stringify(report),UTC),/Research results cannot be reproduced/);
 const r=structuredClone(report);r.confirmationRows[90][1]*=1.18;
 await assert.rejects(()=>reviewEvidence014(JSON.stringify(capsule),JSON.stringify(r),UTC),/did not reproduce/);
});
test("strictly later timestamp, equal UTC bar cadence and source label checks are binding",async()=>{
 const {capsule,report}=await packet();
 const source=structuredClone(report);source.sourceClaim.original="Different source file";
 await assert.rejects(()=>reviewEvidence014(JSON.stringify(capsule),JSON.stringify(source),UTC),/different source labels/);
 const overlap=structuredClone(report);
 const start=capsule.payload.data.at(-1)[0]-86400000;
 overlap.confirmationRows=overlap.confirmationRows.map(([t,c],i)=>[start+i*86400000,c]);
 await assert.rejects(()=>reviewEvidence014(JSON.stringify(capsule),JSON.stringify(overlap),UTC),/overlaps or precedes/);
 const gap=structuredClone(report);gap.confirmationRows[40][0]+=10000;
 await assert.rejects(()=>reviewEvidence014(JSON.stringify(capsule),JSON.stringify(gap),UTC),/irregular/);
 const small=structuredClone(report);small.confirmationRows=small.confirmationRows.slice(0,150);
 await assert.rejects(()=>reviewEvidence014(JSON.stringify(capsule),JSON.stringify(small),UTC),/200–5000/);
});
test("malformed, oversized and unsupported version are fail-closed",async()=>{
 const {capsule,report}=await packet();
 await assert.rejects(()=>reviewEvidence014("{",JSON.stringify(report),UTC),/not valid JSON/);
 await assert.rejects(()=>reviewEvidence014(JSON.stringify(capsule),"x".repeat(900001),UTC),/exceeds limit/);
 const spoof=structuredClone(report);spoof.protocol="UNKNOWN";
 await assert.rejects(()=>reviewEvidence014(JSON.stringify(capsule),JSON.stringify(spoof),UTC),/protocol/);
 const falselyTrusted=structuredClone(report);falselyTrusted.sourceClaim.authenticity="SIGNED";
 await assert.rejects(()=>reviewEvidence014(JSON.stringify(capsule),JSON.stringify(falselyTrusted),UTC),/trusted source/);
 const pair=structuredClone(report);pair.outcome.pairs=[{improvement:999}];
 await assert.rejects(()=>reviewEvidence014(JSON.stringify(capsule),JSON.stringify(pair),UTC),/unexplained pair/);
});
