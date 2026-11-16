import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");

test("HELIX real QA source status 451 has a separate fail-closed market audit",()=>{
  const w=read("supabase/functions/veto-helix-paper-worker/index.ts");
  assert.match(w,/import \{captureBinanceHelixSnapshot,HelixFeedError\}/);
  assert.match(w,/error instanceof HelixFeedError/);
  assert.match(w,/error\.code==="PUBLIC_SOURCE_HTTP_451"/);
  assert.match(w,/HELIX_QA_MARKET_SOURCE_RESTRICTED_451/);
  assert.match(w,/vc_helix_paper_qa_operator_halt/);
  assert.match(w,/sourceRestrictedSymbols/);
  assert.match(w,/fundingAccessRestrictedRuns/);
  assert.doesNotMatch(w,/\/fapi\/v1\/order|placeOrder|secretKey|PROXY_URL|proxyUrl/);
});
test("HELIX funding status 451 never becomes invented exchange cashflow",()=>{
  const w=read("supabase/functions/veto-helix-paper-worker/index.ts");
  assert.match(w,/HelixFundingFeedError/);
  assert.match(w,/error\.code==="PUBLIC_FUNDING_HTTP_451"/);
  assert.match(w,/HELIX_QA_FUNDING_SOURCE_RESTRICTED_451/);
  assert.match(w,/HELIX_FUNDING_LEDGER_VERIFIED=false as const/);
  assert.match(w,/FUNDING_LEDGER_NOT_READY/);
  assert.match(w,/fundingUnreconciled\.add/);
  assert.doesNotMatch(w,/fapi\/v1\/order|actualAccountCashflow:true/);
});
test("HELIX 22 deterministic QA TS runtime checks remain network-free",()=>{
  const h=read("review/helix/qa-runtime-selftest/index.ts");
  assert.match(h,/HELIX_QA_PURE_TS_SELFTEST_V2/);
  assert.match(h,/NO_DB_NO_MARKET_NO_ORDERS/);
  assert.match(h,/QA_ORIGIN="https:\/\/gwkuwnjwlquolcnwlxug\.supabase\.co"/);
  assert.match(h,/stageHelixPaperFunding/);
  assert.match(h,/captureBinanceHelixSnapshot/);
  assert.match(h,/captureHelixSettledFunding/);
  assert.match(h,/public-book-closed-candle-clock/);
  assert.match(h,/settled-funding-full-page-truncated/);
  assert.match(h,/protective-exit-refuses-unfillable-book/);
  assert.match(h,/stale-book-blocks-protective-close/);
  assert.doesNotMatch(h,/vc_helix_paper_commit|\.rpc\(|\/fapi\/v1\/order/);
});
test("HELIX 451 QA probe has no trading routes, account keys, DB writes or scheduler",()=>{
  const h=read("review/helix/qa-public-binance-source-smoke/index.ts");
  assert.match(h,/captureBinanceHelixSnapshot/);
  assert.match(h,/captureHelixSettledFunding/);
  assert.match(h,/PUBLIC_GET_ONLY_NO_ORDER_NO_ACCOUNT_NO_FUNDING_CASH/);
  assert.match(h,/QA="https:\/\/gwkuwnjwlquolcnwlxug\.supabase\.co"/);
  assert.doesNotMatch(h,/\.rpc\(|\.insert\(|\.upsert\(|cron\.schedule|fapi\/v1\/order|secretKey/);
});
