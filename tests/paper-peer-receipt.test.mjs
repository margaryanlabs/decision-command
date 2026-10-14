import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {
  createPaperPeerReceipt,parsePaperPeerReceipt,comparePaperPeerReceipts,
} from "../src/domain/paper-peer-receipt.ts";

const ts=Date.parse("2026-10-14T11:00:00.000Z");
const fixture=(overrides={})=>({
  runId:"private-owner-run-id",strategy:"MOMENTUM",symbol:"BTC",status:"RUNNING",
  stats:{count:6,sumUsd:-3.5,meanReturnPct:-.21,medianReturnPct:-.15,
    winRatePct:33.333333333,profitFactor:null,maxClosedDrawdownUsd:3.5,
    bestPct:.5,worstPct:-.8},
  quality:{sourceFills:12,matched:6,rejected:0,truncated:false,
    openPositions:0,earliest:ts,latest:ts+6*60*60_000},
  ...overrides,
});
const owner=createPaperPeerReceipt(fixture());
test("owner receipt is a minimal, explicit aggregate — no account/run IDs, money or raw fills",()=>{
  assert.ok(owner);
  const serialized=JSON.stringify(owner);
  assert.equal(serialized.includes("private-owner-run-id"),false);
  assert.equal(serialized.includes("sumUsd"),false);
  assert.equal(serialized.includes("user_id"),false);
  assert.equal(serialized.includes("fills"),false);
  assert.equal(owner.closedTrades,6);
  assert.equal(owner.winRatePct,33.333333333);
  assert.deepEqual(parsePaperPeerReceipt(serialized),owner);
});
test("import rejects injected private fields, forged bounds and incompatible sample gates",()=>{
  assert.equal(parsePaperPeerReceipt(JSON.stringify({...owner,owner_user_id:"SECRET"})),null);
  assert.equal(parsePaperPeerReceipt(JSON.stringify({...owner,closedTrades:51})),null);
  assert.equal(parsePaperPeerReceipt(JSON.stringify({...owner,retainedFills:2})),null);
  assert.equal(parsePaperPeerReceipt(JSON.stringify({...owner,firstCloseUtc:"never"})),null);
  assert.equal(parsePaperPeerReceipt(JSON.stringify({...owner,winRatePct:101})),null);
  assert.equal(parsePaperPeerReceipt(JSON.stringify({...owner,closedTrades:2,winRatePct:50})),null);
  assert.equal(parsePaperPeerReceipt(JSON.stringify({...owner,closedTrades:6,profitFactor:2})),null);
  assert.equal(parsePaperPeerReceipt("x".repeat(2501)),null);
  assert.equal(parsePaperPeerReceipt("{broken"),null);
});
test("a friend's receipt is only descriptively comparable on matching asset, strategy and overlapping close windows",()=>{
  const peer={...owner,firstCloseUtc:new Date(ts+60_000).toISOString(),
    lastCloseUtc:new Date(ts+5*60*60_000).toISOString()};
  assert.equal(comparePaperPeerReceipts(owner,peer).reason,"DESCRIPTIVE_ONLY_NOT_AUTHENTICATED");
  assert.equal(comparePaperPeerReceipts(owner,{...peer,symbol:"ETH"}).reason,"DIFFERENT_ASSETS");
  assert.equal(comparePaperPeerReceipts(owner,{...peer,strategy:"BREAKOUT"}).reason,"DIFFERENT_STRATEGIES");
  assert.equal(comparePaperPeerReceipts(owner,{...peer,firstCloseUtc:new Date(ts+12*60*60_000).toISOString(),
    lastCloseUtc:new Date(ts+14*60*60_000).toISOString()}).reason,"NON_OVERLAPPING_CLOSE_WINDOWS");
  assert.equal(comparePaperPeerReceipts(owner,{...peer,closedTrades:3,retainedFills:6,winRatePct:null}).reason,"TOO_FEW_CLOSES");
});
test("all shareable claims remain explicitly unverified; peer paste is local and owner-state scoped",()=>{
  const panel=readFileSync(new URL("../src/components/agent/paper-peer-comparison.tsx",import.meta.url),"utf8");
  const lab=readFileSync(new URL("../src/components/agent/server-paper-lab.tsx",import.meta.url),"utf8");
  const research=readFileSync(new URL("../src/components/agent/paper-research-lab.tsx",import.meta.url),"utf8");
  assert.match(panel,/not independently authenticated/);
  assert.doesNotMatch(panel,/\.insert\(|\.upsert\(|\.rpc\(|fetch\(/);
  assert.match(lab,/supabase\.auth\.onAuthStateChange/);
  assert.match(lab,/supabase\.auth\.getUser/);
  assert.match(lab,/requestVersionRef\.current/);
  assert.match(lab,/setRuns\(\[\]\)/);
  assert.match(lab,/PaperResearchLab key=\{ownerEpoch\}/);
  assert.match(research,/PaperPeerComparison cohort=\{main\}/);
});
