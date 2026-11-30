import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decisionAiAssetHref} from "../src/domain/veto-pcc-ai-handoff.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("only exact public assets survive the account-to-AI handoff",()=>{
 for(const s of ["BTC","ETH","SOL"])assert.equal(decisionAiAssetHref(s),"/veto-ai?symbol="+s);
 for(const s of [null,undefined,42,{},["BTC"],"btc","BTCUSDT","BTC&receipt_id=abc","BTC?owner=abc","//evil.example","SOL%26secret=x"," BTC","ETH\n"])assert.equal(decisionAiAssetHref(s),null);
});
test("no private context or authority crosses the navigation boundary",()=>{
 const ui=read("src/components/charts/veto-decision-ai-handoff.tsx");
 const memory=read("src/components/charts/veto-charts-prospective-memory.tsx");
 assert.match(ui,/!chartsProductSite \|\| !href/);
 assert.match(ui,/referrerPolicy="no-referrer"/);
 assert.match(ui,/Personal AI context remains closed/);
 assert.match(ui,/href=\{href\}/);
 assert.doesNotMatch(ui,/fetch\(|\.rpc\(|localStorage|sessionStorage|receiptId|ownerId|access_token/);
 assert.match(memory,/readOnly && ownerId && <VetoDecisionAiHandoff symbol=\{r.symbol\}/);
 assert.match(memory,/latest && ownerId && <VetoDecisionAiHandoff symbol=\{latest.symbol\}/);
});
