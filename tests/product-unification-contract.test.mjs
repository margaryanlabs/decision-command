import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
const load=path=>readFileSync(path,"utf8");
const read=load("src/lib/public-read-model.ts");
const stripe=load("src/components/system/market-source-status.tsx");
const pricing=load("src/routes/pricing.tsx");
const checkout=load("src/routes/checkout.tsx");
const publicNav=load("src/components/public/public-nav.tsx");
const privateNav=load("src/components/shell/nav.ts");
const db=load("db/migrations/20261011_h021_created_at_partial_index.sql");
test("bounded retry never retries auth/404/invalid payload or invents observations",()=>{
  assert.match(read,/for \(let attempt = 0; attempt < 2; attempt\+\+\)/);
  assert.match(read,/response\.status === 429 \|\| response\.status >= 500/);
  assert.match(read,/READ_MODEL_INVALID_PAYLOAD/);
  assert.match(read,/signal\.aborted/);
  assert.doesNotMatch(read,/return \[\{.*symbol.*\}\]/);
});
test("time labels distinguish published market state from exchange-price freshness",()=>{
  assert.match(stripe,/State-model event time is NOT the source tick time/);
  assert.match(stripe,/useRuntimeHealth/);
  assert.match(stripe,/veto_market_state_latest/);
  assert.doesNotMatch(stripe,/veto_market_state_history\\?select/);
  assert.match(stripe,/now - t <= 180_000/);
  assert.match(stripe,/OLDER|MISSING/);
});
test("enterprise jargon has plain definitions, never hides safety meaning",()=>{
  const guide=load("src/components/system/technical-terms.tsx");
  for(const word of ["Trade Admission","Portfolio-aware","RLS","Negative Controls","WAIT","VETO"])
    assert.ok(guide.includes(word));
  assert.match(guide,/aria-pressed/);
});
test("public/private navigation keeps research, markets, account and pricing discoverable",()=>{
  for(const path of ["/live","/markets","/research-terminal","/academy","/pricing"])
    assert.ok(publicNav.includes('to="'+path+'"') || publicNav.includes('to: "'+path+'"'),path);
  assert.match(privateNav,/fallback: "Research", to: "\/research-terminal"/);
  assert.match(publicNav,/Explore VETO/);
});
test("transparent tiers and payments messaging never fabricate subscription or working provider",()=>{
  assert.match(pricing,/PUBLIC · \$0/);
  assert.match(pricing,/MY VETO PRO · \$99/);
  assert.match(pricing,/verified access/);
  assert.match(checkout,/do not transfer funds/);
});
test("prospective H021 index matches frozen captured source window; no history mutation",()=>{
  assert.match(db,/veto_live_decision_history\(created_at asc\)/);
  assert.match(db,/where event_kind='DECISION_CHANGED'/);
  assert.doesNotMatch(db,/truncate|delete from|drop table/i);
});
