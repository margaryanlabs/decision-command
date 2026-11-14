import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const main=readFileSync("src/components/charts/veto-charts-v169-research-desk.tsx","utf8");
const desk=readFileSync("src/components/charts/veto-charts-v174-outcome-desk.tsx","utf8");
const style=readFileSync("src/components/charts/veto-charts-v174-outcome-desk.css","utf8");

test("V174 is lazy, below existing Decision Surface, scoped to exact eligible market",()=>{
 assert.match(main,/const VetoV174OutcomeDesk=lazy\(/);
 assert.match(main,/import\("\.\/veto-charts-v174-outcome-desk"\)/);
 assert.match(main,/<VetoV174OutcomeDesk key=\{symbol\} symbol=\{symbol\}/);
 assert.match(main,/market=\{market\} ru=\{ru\}/);
 assert.match(main,/!eligible\?<p role="status"/);
 assert.match(desk,/researchV169Identity\(symbol,market\)/);
 assert.match(desk,/packet\.input\.instrumentId!==canonical\.instrumentId/);
 assert.match(desk,/packet\.input\.symbol!==canonical\.symbol/);
});
test("local JSON is verified, never stored/uploaded, with bounded file size",()=>{
 assert.match(desk,/MAX_JSON_BYTES=250_000/);
 assert.match(desk,/file\.size>MAX_JSON_BYTES/);
 assert.match(desk,/verifyV170ResearchReceipt\(raw\)/);
 assert.match(desk,/JSON\.parse\(content\)/);
 assert.match(desk,/sequence\.current\+\+/);
 assert.match(desk,/controller\.current\?\.abort\(\)/);
 assert.doesNotMatch(desk,/(?:client\.rpc|client\.from|localStorage|sessionStorage|sendBeacon|formData|fetch\("\/api)/);
});
test("V174 never auto-fetches and consumes strict contiguous CLOSED future bars",()=>{
 assert.match(desk,/onClick=\{\(\)=>void review\(\)\}/);
 assert.match(desk,/fetchCandles\(symbol,"4h",MAX_FETCH_BARS,abort\.signal\)/);
 assert.match(desk,/MAX_FETCH_BARS=200/);
 assert.match(desk,/MAX_STUDY_BARS=24/);
 assert.match(desk,/const first=rows\.findIndex\(row=>row\.openTime===start\)/);
 assert.match(desk,/row\.openTime!==start\+i\*FOUR_HOURS/);
 assert.match(desk,/row\.closeTime!==row\.openTime\+FOUR_HOURS-1/);
 assert.match(desk,/row\.openTime\+FOUR_HOURS>fetchedAtMs/);
 assert.match(desk,/evaluateV174PostDecisionPath\(packet,/);
 assert.match(desk,/rows\[i\]!\.openTime<=rows\[i-1\]!\.openTime/);
});
test("outcome shows only observational price marks and no fabricated PnL",()=>{
 assert.match(desk,/NEXT|Next 4h close/);
 assert.match(desk,/label\.count===/);
 assert.match(desk,/mark\.movePct/);
 assert.match(desk,/Not PnL, not an executed trade/);
 assert.match(desk,/not an executed trade or exchange-attested proof/);
 assert.doesNotMatch(desk,/(?:placeOrder|sendOrder|startPaperRun|paper_control|cashout|realizedPnlUsd\s*[=:])/);
});
test("V174 visual language has no purple/globals or canvas overlays",()=>{
 assert.match(style,/\.v174-outcome-desk\{/);
 assert.match(style,/background:#0b0d0e/);
 assert.match(style,/min-height:44px/);
 assert.match(style,/:focus-visible/);
 assert.match(style,/@media\(max-width:530px\)/);
 assert.doesNotMatch(style,/(?:^|\n)\s*(?:body|html|:root)\s*\{/);
 assert.doesNotMatch(style,/#(?:7f3ff|9333ea|8b5cf6|a855f7)/i);
 assert.doesNotMatch(style,/(?:position:fixed|position:absolute).*?(?:inset:0|z-index:999)/);
});
