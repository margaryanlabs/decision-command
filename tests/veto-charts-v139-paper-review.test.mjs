import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildChartPaperReviewReceipt,compareChartPaperReview} from
 "../src/domain/veto-charts-v139-paper-review.ts";
const read=(path)=>readFileSync(new URL(path,import.meta.url),"utf8");
const receipt={kind:"VETO_CHARTS_LOCAL_PAPER_REVIEW",symbol:"BTC",interval:"4h",
 chartSliceKey:"BTC:4h:test",closedAt:Date.parse("2026-11-12T08:00:00Z"),
 capturedAt:Date.parse("2026-11-12T08:01:00Z"),
 scenarioId:"test:scenario",trigger:76000,direction:"ABOVE",
 source:"VERIFIED_CLOSED_CANDLE_SLICE"};

test("V139 refuses unverified, replay, and unsupported chart sources",()=>{
 const base={symbol:"BTC",interval:"4h",asOf:receipt.capturedAt,
   replaying:false,objects:[],selectedObjectId:null,
   result:{status:"STALE",rows:[],lastCloseTime:null,latestPrice:null,direction:null}};
 assert.equal(buildChartPaperReviewReceipt(base,null),null);
 assert.equal(buildChartPaperReviewReceipt({...base,replaying:true},null),null);
 assert.equal(buildChartPaperReviewReceipt({...base,symbol:"DOGE"},null),null);
});

test("V139 comparison refuses cross-market, stale and missing Paper evidence",()=>{
 assert.equal(compareChartPaperReview(receipt,null),"NO_SERVER_RUN");
 assert.equal(compareChartPaperReview(receipt,{
   symbol:"ETH",last_observed_at:"2026-11-12T09:00:00Z",public_observer:true
 }),"DIFFERENT_MARKET");
 assert.equal(compareChartPaperReview(receipt,{
   symbol:"BTC",last_observed_at:null,public_observer:true
 }),"NO_VERIFIED_PAPER_OBSERVATION");
 assert.equal(compareChartPaperReview(receipt,{
   symbol:"BTC",last_observed_at:"2026-11-12T07:59:00Z",public_observer:false
 }),"PAPER_OBSERVATION_OLDER");
 assert.equal(compareChartPaperReview(receipt,{
   symbol:"BTC",last_observed_at:"2026-11-12T08:02:00Z",public_observer:false
 }),"SAME_MARKET_UNLINKED");
});

test("V139 user-initiated read-only chart receipt never becomes Paper control",()=>{
 const chart=read("../src/components/charts/veto-charts-experience.tsx");
 const hud=read("../src/components/charts/veto-charts-v137-chart-decision-hud.tsx");
 const paper=read("../src/components/charts/veto-auto-paper-live.tsx");
 const domain=read("../src/domain/veto-charts-v139-paper-review.ts");
 assert.match(hud,/buildChartPaperReviewReceipt\(context,primary\)/);
 assert.match(hud,/paperEnabled&&paperReview/);
 assert.match(hud,/onReviewPaper\(paperReview\)/);
 assert.match(chart,/receipt\.chartSliceKey!==activeChartSliceKey/);
 assert.match(chart,/initialRunId=\{focusedPaperRunId\} chartReview=\{paperReview\}/);
 assert.match(chart,/setPaperReview\(null\)/);
 assert.match(paper,/data-v139-paper-review/);
 assert.match(paper,/data-v139-comparison=\{paperReviewStatus\}/);
 assert.match(paper,/compareChartPaperReview\(chartReview,run\?\?null\)/);
 assert.match(paper,/data-v139-comparison/);
 assert.match(paper,/SAME_MARKET_UNLINKED/);
 assert.match(paper,/PAPER_OBSERVATION_OLDER/);
 assert.match(paper,/matchingPublic/);
 assert.match(paper,/matchingPersonal/);
 assert.match(domain,/decision\.state!=="READY"/);
 assert.match(domain,/context\.replaying/);
 assert.match(domain,/chartSliceKey\(context\)/);
 assert.doesNotMatch(domain,/\.rpc\(|fetch\(|submitOrder|placeOrder|localStorage/);
 // Legacy server controls remain separate and accept no chart receipt / decision IDs.
 assert.match(paper,/p_action:action,p_run_id:id\?\?null,p_symbol:symbol,p_strategy:strategy/);
 assert.doesNotMatch(paper,/p_decision_id|p_chart_receipt|p_scenario_id/);
});
