import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const core=readFileSync("src/domain/veto-charts-v174-post-decision-path.ts","utf8");

test("V174 cannot create observational outcomes without a valid V170 receipt",()=>{
 assert.match(core,/verifyV170ResearchReceipt\(rawReceipt\)/);
 assert.match(core,/if\(!await verifyV170ResearchReceipt/);
 assert.match(core,/const receipt=rawReceipt as V170ResearchReceipt/);
 assert.match(core,/INVALID_DECISION_RECEIPT/);
});

test("V174 uses only future closed bar closes and exact source identity",()=>{
 assert.match(core,/continuation\.instrumentId!==receipt\.input\.instrumentId/);
 assert.match(core,/continuation\.symbol!==receipt\.input\.symbol/);
 assert.match(core,/bar\.openTime!==barAt\+i\*H4/);
 assert.match(core,/closedAt<=receipt\.input\.asOf/);
 assert.match(core,/closedAt>continuation\.fetchedAtMs\|\|closedAt>nowMs/);
 assert.match(core,/const marks=\(\[1,6,24\] as const\)/);
 assert.doesNotMatch(core,/bar\.high\s*\/\s*referenceClose|bar\.low\s*\/\s*referenceClose/);
});

test("V174 outputs price marks only and never client-side trading PnL",()=>{
 for(const value of [
   "UNVERIFIED_CLIENT_SUPPLIED_CONTINUATION","CLOSED_4H_PRICE_MARK_ONLY",
   "storedInOwnerLedger:false","sourceSignedByExchange:false",
   "paperRunId:null","executedTradeId:null","realizedPnlUsd:null",
   "netTradingReturnPct:null","authorizesPaperOrder:false",
   "authorizesLiveOrder:false","independentEdgeValidated:false",
 ])assert.ok(core.includes(value),value);
 assert.doesNotMatch(core,/\b(?:placeOrder|startPaperRun|paper_control|INSERT|upsert|localStorage)\b/i);
});
