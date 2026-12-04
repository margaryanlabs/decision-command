import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const view=readFileSync("src/components/charts/veto-charts-experience.tsx","utf8");
const desk=readFileSync("src/components/charts/veto-charts-v169-research-desk.tsx","utf8");
const css=readFileSync("src/components/charts/veto-charts-v169-research-desk.css","utf8");
const strategy=readFileSync("src/components/charts/veto-charts-v168-strategy-research.tsx","utf8");

test("V169 is lazy, isolated and mounts in both native and Binance research spaces",()=>{
 assert.match(view,/const VetoV169ResearchDesk = lazy\(/);
 assert.equal((view.match(/<VetoV169ResearchDesk\s/g)||[]).length,2);
 assert.match(view,/researchOnlySelected && !replaying &&\s*selectedVerifiedMarket\?\.venue==="Binance"/);
 assert.match(view,/view\.mode!=="clean" && !researchOnlySelected && !replaying/);
 assert.match(view,/historicalViewport=\{context\.visibleWindow\?\.lastCloseTime/);
});

test("strategy desk only requests source candles after explicit disclosure",()=>{
 assert.match(desk,/const \[expanded,setExpanded\]=useState\(false\)/);
 assert.match(desk,/if\(!expanded \|\| replaying \|\| historicalViewport/);
 assert.match(desk,/fetchCandles\(symbol,interval,limit,controller\.signal\)/);
 assert.match(desk,/fetchOne\("1d",240\),fetchOne\("4h",96\)/);
 assert.match(desk,/setTimeout\(\(\)=>controller\.abort\(\),12_000\)/);
 assert.match(desk,/MAX_VISIBLE_AGE=120_000/);
 assert.doesNotMatch(desk,/(?:placeOrder|sendOrder|createPayment|paper_control|startPaperRun)/);
});

test("research visual language has isolated black surfaces and no global CSS selectors",()=>{
 assert.match(css,/\.v169-research-desk\{/);
 assert.match(css,/\.v169-research-desk\.v190-integrated-research/);
 assert.match(css,/background:#000/);
 assert.doesNotMatch(css,/(?:^|\n)\s*(?:body|html|:root)\s*\{/);
 assert.doesNotMatch(css,/#(?:7f3ff|9333ea|8b5cf6|a855f7)/i);
});

test("V170 proof is minted only after READY source and never sent to order service",()=>{
 assert.match(desk,/receipt\.status==="READY"&&receipt\.input/);
 assert.match(desk,/createV170ResearchReceipt\(receipt\.input!,protocol\)/);
 assert.match(desk,/checked\.filter\(/);
 assert.match(strategy,/data-v170-local-proof/);
 assert.match(strategy,/receipt\.decisionId/);
 assert.match(strategy,/JSON\.stringify\(packet,null,2\)/);
 assert.match(strategy,/local.*receipt.*not.*owner-scoped|local.*downloadable.*receipt/i);
 assert.doesNotMatch(desk,/(?:placeOrder|sendOrder|startPaperRun|paper_control)/);
});
