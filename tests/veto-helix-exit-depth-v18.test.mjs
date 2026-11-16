import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=path=>readFileSync(path,"utf8");

test("HELIX never reports a complete modeled close without sufficient book-side notional",()=>{
  const sim=src("src/domain/veto-helix-paper-simulator.ts");
  assert.match(sim,/const closeSideDepthUsd=p\.side==="LONG"\?q\.bidDepthUsd:q\.askDepthUsd/);
  assert.match(sim,/const requiredExitNotionalUsd=\(p\.side==="LONG"\?q\.bid:q\.ask\)\*p\.quantity/);
  assert.match(sim,/closeSideDepthUsd<requiredExitNotionalUsd/);
  assert.match(sim,/return returnResult\(run,"BLOCKED","RISK_HALT",\s*"PROTECTIVE_EXIT_UNFILLABLE_DEPTH",run,null,equity\)/);
  assert.match(sim,/const badQuote=quoteOk\(q,run,activeRisk\)/);
  assert.match(sim,/if\(run\.open\)return null/);
  assert.match(sim,/q\.at-q\.sourceAt>HELIX_PAPER_POLICY\.maxTickAgeMs/);
});
test("HELIX operator must persist a risk halt if the protective position cannot be filled",()=>{
  const worker=src("supabase/functions/veto-helix-paper-worker/index.ts");
  assert.match(worker,/transition\.reason==="PROTECTIVE_EXIT_UNFILLABLE_DEPTH"/);
  assert.match(worker,/p_reason:"HELIX_QA_PROTECTIVE_EXIT_UNFILLABLE_DEPTH"/);
  assert.match(worker,/vc_helix_paper_qa_operator_halt/);
  assert.match(worker,/haltedOnUnfillableDepth/);
  assert.match(worker,/HELIX_FUNDING_LEDGER_VERIFIED=false as const/);
  assert.match(worker,/Deno\.env\.get\("HELIX_PAPER_ENABLED"\)!=="true"/);
  assert.doesNotMatch(worker,/placeOrder|fapi\/v1\/order|secretKey/);
});
test("HELIX deterministic QA proves both sides, a missing fill, and later recovery",()=>{
  const suite=src("review/helix/qa-runtime-selftest/index.ts");
  const names=[...suite.matchAll(/^\s+\["([a-z0-9-]+)",(?:async\s*)?\(\)=>/gm)]
    .map(m=>m[1]);
  assert.equal(names.length,27);
  assert.equal(new Set(names).size,27);
  for(const name of [
    "no-new-entry-on-thin-wide-book",
    "protective-exit-refuses-unfillable-book",
    "protective-close-on-wide-spread-with-covered-book",
    "long-exit-requires-bid-side-depth-not-ask",
    "short-exit-requires-ask-side-depth-not-bid",
    "halted-position-closes-when-book-side-depth-recovers",
    "stale-book-blocks-protective-close",
  ])assert.ok(names.includes(name),name);
  assert.match(suite,/eq\(x\.fill,null,"no phantom long fill"\)/);
  assert.match(suite,/eq\(x\.fill,null,"no phantom short fill"\)/);
});
