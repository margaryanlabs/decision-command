import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decisionAiAssetHref,decisionAiNavigationAvailable} from "../src/domain/veto-pcc-ai-handoff.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("only exact public assets survive the account-to-AI handoff",()=>{
 for(const s of ["BTC","ETH","SOL"])assert.equal(decisionAiAssetHref(s),"/veto-ai?symbol="+s);
 for(const s of [null,undefined,42,{},["BTC"],"btc","BTCUSDT","BTC&receipt_id=abc","BTC?owner=abc","//evil.example","SOL%26secret=x"," BTC","ETH\n"])assert.equal(decisionAiAssetHref(s),null);
});
test("no private context or authority crosses the navigation boundary",()=>{
 const ui=read("src/components/charts/veto-decision-ai-handoff.tsx");
 const memory=read("src/components/charts/veto-charts-prospective-memory.tsx");
 assert.match(ui,/!href \|\| !decisionAiNavigationAvailable\(chartsProductSite,import.meta.env\["VITE_CHARTS_REVIEW"\]\)/);
 assert.match(ui,/referrerPolicy="no-referrer"/);
 assert.match(ui,/Personal AI context remains closed/);
 assert.match(ui,/href=\{href\}/);
 assert.doesNotMatch(ui,/fetch\(|\.rpc\(|localStorage|sessionStorage|receiptId|ownerId|access_token/);
 assert.match(memory,/readOnly && ownerId && <VetoDecisionAiHandoff symbol=\{r.symbol\}/);
 assert.match(memory,/latest && ownerId && <VetoDecisionAiHandoff symbol=\{latest.symbol\}/);
});

test("standalone review never links to an unavailable AI route",()=>{
 assert.equal(decisionAiNavigationAvailable(true,"true"),false);
 assert.equal(decisionAiNavigationAvailable(false,"false"),false);
 assert.equal(decisionAiNavigationAvailable(true,"false"),true);
 assert.match(read("review/charts/vite.config.ts"),/VITE_CHARTS_REVIEW": JSON.stringify\("true"\)/);
 assert.match(read("src/routes/veto-ai.tsx"),/\/veto-ai/);
 const gateway=read("src/routes/api.veto-synapse.ts");
 assert.match(gateway,/VETO_SYNAPSE_OPERATOR_IDS/);
 assert.match(gateway,/OPERATOR_REQUIRED/);
});
