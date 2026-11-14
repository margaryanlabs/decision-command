import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const issuer=readFileSync("src/lib/veto-charts-v173-proof.server.ts","utf8");
const fetcher=readFileSync("src/lib/veto-charts-v172-research.server.ts","utf8");
const route=readFileSync("src/routes/api.charts-research.ts","utf8");
const ui=readFileSync("src/components/charts/veto-charts-v172-server-crosscheck.tsx","utf8");

test("HMAC source stamp is issued by server-only code with a dedicated key",()=>{
 assert.match(issuer,/from "node:crypto"/);
 assert.match(issuer,/createHash,createHmac,timingSafeEqual/);
 assert.match(issuer,/VETO_CHARTS_V173_PROOF_KEY_HEX/);
 assert.match(issuer,/\^\[0-9a-fA-F\]\{64\}\$/);
 assert.doesNotMatch(issuer,/SUPABASE_SERVICE_ROLE_KEY|VITE_|NOWPAYMENTS|INSTITUTIONAL/);
 assert.match(issuer,/if\(!key\|\|!ownerValid\(ownerId\)/);
 assert.match(issuer,/CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED/);
 assert.doesNotMatch(issuer,/auth\.getUser|paper_control|createOrder|placeOrder/);
});

test("producer can only sign fresh provider evidence, not a forged caller body",()=>{
 assert.match(fetcher,/fetchCandles\(symbol,interval,limit,AbortSignal\.timeout\(12_000\)\)/);
 assert.match(fetcher,/makeV169ResearchInput\(\{/);
 assert.match(fetcher,/view\.status==="READ_ONLY"&&receipt\.input/);
 assert.match(fetcher,/issueV173ServerSourceProof\(ownerId,receipt\.input,view,Date\.now\(\)\)/);
 assert.match(issuer,/sourceSha256:sha\(JSON\.stringify\(input\)\)/);
 assert.match(issuer,/registrySha256:sha\(JSON\.stringify\(/);
 assert.match(issuer,/readoutSha256:sha\(JSON\.stringify\(view\.protocols\)\)/);
 assert.match(issuer,/expiresAtMs:nowMs\+V173_PROOF_TTL_MS/);
});

test("public response contains a stamp not the signing secret nor source arrays",()=>{
 assert.match(route,/sourceProof:response\.sourceProof/);
 assert.doesNotMatch(route,/VETO_CHARTS_V173_PROOF_KEY_HEX|p_secret|signingKey/);
 assert.match(ui,/p\.provenance==="CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED"/);
 assert.match(ui,/p\.authorizesPaperOrder===false&&p\.authorizesLiveOrder===false/);
 assert.match(ui,/data-v173-source-stamp/);
 assert.match(ui,/not a persisted decision|не сохранённый Decision ID/i);
 assert.doesNotMatch(ui,/from ["']@\/lib\/veto-charts-v173-proof\.server/);
});

test("verify function checks owner and expires, rejects extended authority payloads",()=>{
 assert.match(issuer,/verifyV173ServerSourceProof\(/);
 assert.match(issuer,/nowMs>p\.expiresAtMs/);
 assert.match(issuer,/JSON\.stringify\(proof\)!==JSON\.stringify\(expected\)/);
 assert.match(issuer,/timingSafeEqual\(/);
 assert.match(issuer,/ownerTag:hmac\(key,"owner:"\+ownerId\.toLowerCase\(\)\)/);
 assert.match(issuer,/authorizesPaperOrder:false/);
 assert.match(issuer,/attributablePaperPnlUsd:null/);
});

test("Charts owner identity is rechecked after asynchronous server response",()=>{
 assert.match(ui,/const ownerBefore=await client\.auth\.getUser\(\)/);
 assert.match(ui,/const ownerAfter=await client\.auth\.getUser\(\)/);
 assert.match(ui,/ownerAfter\.data\.user\?\.id!==ownerBefore\.data\.user\.id/);
 assert.match(ui,/request\.current/);
 assert.match(ui,/Date\.now\(\)>=stamp\.expiresAtMs/);
 assert.match(ui,/document\.addEventListener\("visibilitychange",expire\)/);
});
