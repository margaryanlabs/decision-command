import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const source=readFileSync("src/lib/veto-charts-v172-research.server.ts","utf8");
const issuer=readFileSync("src/lib/veto-charts-v175-anchor.server.ts","utf8");
const followup=readFileSync("src/lib/veto-charts-v175-followup.server.ts","utf8");
const route=readFileSync("src/routes/api.charts-followup.ts","utf8");
const existingRoute=readFileSync("src/routes/api.charts-research.ts","utf8");
const ui=readFileSync("src/components/charts/veto-charts-v175-server-followup.tsx","utf8");
const parent=readFileSync("src/components/charts/veto-charts-v172-server-crosscheck.tsx","utf8");
const css=readFileSync("src/components/charts/veto-charts-v175-server-followup.css","utf8");
const domain=readFileSync("src/domain/veto-charts-v175-server-price-path.ts","utf8");

test("V175 anchor is issued ONLY from already fresh V172 SSR source, behind QA gate",()=>{
 assert.match(source,/VETO_CHARTS_V175_FOLLOWUP_ENABLED/);
 assert.match(source,/view\.status==="READ_ONLY"&&receipt\.input/);
 assert.match(source,/issueV175OwnerProspectiveAnchor\(ownerId,receipt\.input,view,Date\.now\(\)\)/);
 assert.match(existingRoute,/prospectiveAnchor:response\.prospectiveAnchor/);
 assert.match(issuer,/evaluateV168Strategy\(input,"ADAPTIVE_TREND"\)/);
 assert.match(issuer,/evaluateV168Strategy\(input,"CONFIRMED_BREAKOUT"\)/);
 assert.match(issuer,/JSON\.stringify\(projections\)!==JSON\.stringify\(view\.protocols\)/);
 assert.match(issuer,/adaptiveTrendStatus:trend\.status/);
 assert.match(issuer,/confirmedBreakoutStatus:breakout\.status/);
 assert.match(issuer,/adaptiveTrendReason:trend\.reason/);
});
test("V175 signing key cannot leak to client or reuse Charts auth payment keys",()=>{
 assert.match(issuer,/import "@tanstack\/react-start\/server-only"/);
 assert.match(issuer,/from "node:crypto"/);
 assert.match(issuer,/VETO_CHARTS_V175_ANCHOR_KEY_HEX/);
 assert.doesNotMatch(issuer,/SUPABASE_SERVICE_ROLE_KEY|VITE_|NOWPAYMENTS/);
 assert.doesNotMatch(ui,/VETO_CHARTS_V175_ANCHOR_KEY_HEX|createHmac|node:crypto/);
 assert.match(issuer,/timingSafeEqual/);
 assert.match(issuer,/Object\.keys\(p\)\.length!==FIELDS\.length/);
});
test("followup API needs Charts owner before parsing bounded signed anchor request",()=>{
 assert.match(route,/createFileRoute\("\/api\/charts-followup"\)/);
 assert.match(route,/verifyVetoChartsUser\(request\)/);
 assert.match(route,/if\(!user\)return response\(\{ok:false,code:"AUTH_REQUIRED"\},401\)/);
 assert.match(route,/MAX_BODY_BYTES=2_400/);
 assert.match(route,/Object\.keys\(obj\)\.length!==1/);
 assert.match(route,/Object\.hasOwn\(obj,"anchor"\)/);
 assert.match(route,/readV175OwnerServerFollowup\(user\.id,anchor\)/);
 assert.doesNotMatch(route,/\bGET\s*:/);
 assert.match(route,/"Cache-Control":"private, no-store, max-age=0"/);
});
test("invalid or foreign signed anchors cannot trigger any market-data request",()=>{
 assert.match(followup,/verifyV175OwnerProspectiveAnchor\(rawAnchor,ownerId,at\)/);
 assert.match(followup,/if\(!verifyV175OwnerProspectiveAnchor/);
 assert.match(followup,/if\(!permit\(ownerId,at\)\)/);
 assert.match(followup,/fetchCandles\(coin,"4h",200,AbortSignal\.timeout\(12_000\)\)/);
 assert.match(followup,/VETO_CHARTS_V175_FOLLOWUP_ENABLED/);
 assert.doesNotMatch(followup,/\b(?:insert|upsert|paper_control|placeOrder|sendOrder|localStorage)\b/);
});
test("browser sends ONLY anchor, verifies owner again and never submits prices",()=>{
 assert.match(ui,/const before=await client\.auth\.getUser\(\)/);
 assert.match(ui,/const after=await client\.auth\.getUser\(\)/);
 assert.match(ui,/after\.data\.user\?\.id!==before\.data\.user\.id/);
 assert.match(ui,/fetch\("\/api\/charts-followup",\{/);
 assert.match(ui,/body:JSON\.stringify\(\{anchor\}\)/);
 assert.match(ui,/onClick=\{\(\)=>void review\(\)\}/);
 assert.match(ui,/file\.size>2400/);
 assert.doesNotMatch(ui,/client\.rpc\(|client\.from\(|sendBeacon|localStorage|sessionStorage/);
 assert.match(parent,/element\.download="veto-server-anchor-"/);
 assert.match(parent,/VetoV175ServerFollowup=lazy/);
 assert.match(ui,/state\.anchor\.adaptiveTrendStatus/);
 assert.match(ui,/state\.anchor\.confirmedBreakoutStatus/);
});
test("results are source marks, not orders, Paper linked profits or stored memory",()=>{
 for(const token of [
  "CHARTS_SERVER_FETCH_STRUCTURAL_NOT_EXCHANGE_SIGNED",
  "USER_REQUESTED_NOT_CONTINUOUS","storedInOwnerLedger:false",
  "hasPaperLink:false","realizedPnlUsd:null","netTradingReturnPct:null",
  "authorizesPaperOrder:false","authorizesLiveOrder:false",
 ])assert.ok(domain.includes(token),token);
 assert.match(ui,/not fills or profits/);
 assert.match(css,/background:#0a0c0d/);
 assert.match(css,/min-height:44px/);
 assert.doesNotMatch(css,/(?:^|\n)\s*(?:body|html|:root)\s*\{/);
 assert.doesNotMatch(css,/#(?:9333ea|8b5cf6|a855f7)/i);
});
