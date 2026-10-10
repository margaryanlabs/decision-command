import assert from "node:assert/strict";
import test from "node:test";
import {createHash} from "node:crypto";
import {syntheticDemo} from "../src/domain/education/research-lab.ts";
import {createFrontierEvidencePacket,inspectFrontierEvidencePacket} from "../src/domain/education/frontier-evidence-packet.ts";
import {normalizePublicVenueCandles,EDUCATION_HOUR_MS as H} from "../src/domain/education/market-history-normalization.ts";

function resign(doc){
  const copy=structuredClone(doc);
  copy.sha256=createHash("sha256").update(JSON.stringify(copy.payload)).digest("hex");
  return JSON.stringify(copy);
}
test("research handoff is reproducible and always quarantined",async()=>{
  const series=syntheticDemo(),created="2026-10-10T00:00:00.000Z";
  const a=await createFrontierEvidencePacket(series,20,created);
  const b=await createFrontierEvidencePacket(series,20,created);
  assert.deepEqual(a,b);
  assert.match(a.sha256,/^[a-f0-9]{64}$/);
  assert.equal(a.payload.reviewPolicy.canTrade,false);
  assert.equal(a.payload.reviewPolicy.autoPromotion,false);
  assert.equal(a.payload.reviewPolicy.reviewRequired,true);
  assert.equal(a.payload.source.sourceAuthenticated,false);
  const imported=await inspectFrontierEvidencePacket(JSON.stringify(a));
  assert.equal(imported.status,"QUARANTINED_RESEARCH_ONLY");
  assert.equal(imported.independentlyValidated,false);
  assert.equal(imported.canTrade,false);
  assert.equal(imported.sourceAuthenticated,false);
  assert.equal(imported.series.kind,"uploaded");
  assert.deepEqual(imported.series.rows,series.rows);
  assert.equal(imported.result.validation,"NOT_STATISTICALLY_VALIDATED");
  assert.equal(imported.lookback,20);
});
test("packet retains venue metadata as unverified CLAIM rather than laundering it",async()=>{
  const base=Date.UTC(2026,9,1),now=base+240*H+10_000;
  const raw=Array.from({length:240},(_,i)=>{
    const x=100+i*0.04+Math.sin(i*.9);
    return {openTime:base+i*H,closeTime:base+(i+1)*H-1,
      open:x,close:x+.1,high:x+.8,low:x-.8,volume:12,trades:15};
  });
  const venue=normalizePublicVenueCandles(raw,"BTC",now,"Binance USDⓈ-M");
  const packet=await createFrontierEvidencePacket(venue,10);
  assert.equal(packet.payload.source.sourceCategory,"venue");
  assert.equal(packet.payload.source.claimedVenue,"Binance USDⓈ-M");
  const received=await inspectFrontierEvidencePacket(JSON.stringify(packet));
  assert.equal(received.claimedSourceCategory,"venue");
  assert.equal(received.claimedVenue,"Binance USDⓈ-M");
  assert.equal(received.series.kind,"uploaded");
  assert.match(received.series.label,/UNVERIFIED LOCAL SOURCE/);
  assert.equal(received.autoPromotion,false);
});
test("tampering fails checksum and re-signing a false result fails recomputation",async()=>{
  const packet=await createFrontierEvidencePacket(syntheticDemo(),40);
  const broken=structuredClone(packet);broken.payload.rows[0][1]+=10;
  await assert.rejects(()=>inspectFrontierEvidencePacket(JSON.stringify(broken)),/SHA-256 mismatch/);
  const forged=structuredClone(packet);
  forged.payload.result.meanDifferencePercentPoints=499;
  await assert.rejects(()=>inspectFrontierEvidencePacket(resign(forged)),/does not reproduce/);
});
test("import never enables trading even with re-signed governance edits",async()=>{
  const packet=await createFrontierEvidencePacket(syntheticDemo(),20);
  const fake=structuredClone(packet);
  fake.payload.reviewPolicy.canTrade=true;
  await assert.rejects(()=>inspectFrontierEvidencePacket(resign(fake)),/governance flags/);
  const fake2=structuredClone(packet);
  fake2.payload.source.sourceAuthenticated=true;
  await assert.rejects(()=>inspectFrontierEvidencePacket(resign(fake2)),/governance flags/);
});
test("rejects oversize, malformed, missing fields and irregular prices",async()=>{
  await assert.rejects(()=>inspectFrontierEvidencePacket("junk"),/JSON/);
  await assert.rejects(()=>inspectFrontierEvidencePacket("x".repeat(600001)),/600 KB/);
  const packet=await createFrontierEvidencePacket(syntheticDemo(),20);
  const irregular=structuredClone(packet);irregular.payload.rows[55][0]+=60_000;
  await assert.rejects(()=>inspectFrontierEvidencePacket(resign(irregular)),/Irregular or missing bars/);
  const invalid=structuredClone(packet);invalid.payload.rows[5][1]=-1;
  await assert.rejects(()=>inspectFrontierEvidencePacket(resign(invalid)),/Invalid row/);
  const protocol=structuredClone(packet);protocol.payload.lookback=100;
  await assert.rejects(()=>inspectFrontierEvidencePacket(resign(protocol)),/Unsupported research packet protocol/);
});
