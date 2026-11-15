import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
const probe=read("../review/helix/qa-public-binance-source-smoke/index.ts");

test("HELIX QA public venue diagnostic is denied without explicit operator Bearer token",()=>{
 assert.match(probe,/HELIX_QA_SOURCE_SMOKE_TOKEN/);
 assert.match(probe,/configured\.length<32/);
 assert.match(probe,/header\.startsWith\("Bearer "\)/);
 assert.match(probe,/if\(!await authorized\(request\)\)/);
 assert.match(probe,/QA_OPERATOR_TOKEN_NOT_CONFIGURED/);
 assert.match(probe,/new Response\("UNAUTHORIZED"/);
 assert.match(probe,/WWW-Authenticate/);
});

test("HELIX QA guard compares token digests before ANY venue request",()=>{
 const check=probe.indexOf("if(!await authorized(request))");
 const start=probe.indexOf("const [book,funding]=await Promise.allSettled");
 assert.ok(check>0&&start>check,"Authorization must precede provider requests");
 assert.match(probe,/crypto\.subtle\.digest\("SHA-256"/);
 assert.match(probe,/mismatch\|=/);
 assert.doesNotMatch(probe,/header===configured|presented===configured/);
 assert.match(probe,/SUPABASE_URL/);
 assert.match(probe,/QA_ENVIRONMENT_MISMATCH/);
 assert.doesNotMatch(probe,/\.rpc\(|\.upsert\(|\/fapi\/v1\/order|cron\.schedule/);
});

test("HELIX QA endpoint remains safe when operator token is unconfigured",()=>{
 const guard=probe.indexOf("QA_OPERATOR_TOKEN_NOT_CONFIGURED");
 const reach=probe.indexOf("captureBinanceHelixSnapshot(\"BTC\"");
 assert.ok(guard>0&&reach>guard);
 assert.match(probe,/method!=="GET"/);
 assert.match(probe,/proofScope:"PUBLIC_GET_ONLY_NO_ORDER_NO_ACCOUNT_NO_FUNDING_CASH"/);
});
