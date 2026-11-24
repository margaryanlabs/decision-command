import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {reviewEyeCausalIdentification} from "../src/domain/eye-causal-evidence-gate.ts";

const graph={selectedSymbol:"BTC",nodes:[],edges:[],paths:[],state:"SOURCE_BACKED"};
const event={
  eventId:"event-1",eventNodeId:"event:0",topicId:"topic:MACRO",
  channelId:"channel:MONETARY_CONDITIONS",selectedAssetId:"asset:BTC",
  topic:"MACRO",sourceAt:Date.parse("2026-11-23T10:00:00Z"),
  sourceTimeBasis:"PUBLISHER_PUBLISHED",
  explicitSelectedMention:true,mentionedAssets:["BTC"],
  window15mPct:-0.3,window60mPct:-0.8
};
const item=(review,id)=>review.criteria.find(c=>c.id===id);

test("A recorded price reaction never establishes causal identification",()=>{
  const review=reviewEyeCausalIdentification(graph,event);
  assert.equal(review.verdict,"NOT_CAUSALLY_IDENTIFIED");
  assert.equal(review.conclusionAllowed,false);
  assert.equal(review.phase,"OBSERVATIONAL_RESEARCH");
  assert.equal(item(review,"SOURCE_CLOCK").state,"RECORDED");
  assert.equal(item(review,"ASSET_CONNECTION").state,"RECORDED");
  assert.equal(item(review,"CLOSED_CANDLE_REACTION").state,"RECORDED");
  assert.equal(item(review,"COMPARISON_BASELINE").state,"MISSING");
  assert.equal(item(review,"CONFOUNDERS_AND_ALTERNATIVES").state,"MISSING");
});

test("First indexed news time is explicitly limited, not a verified shock onset",()=>{
  const review=reviewEyeCausalIdentification(graph,{
    ...event,sourceTimeBasis:"INDEX_FIRST_SEEN",explicitSelectedMention:false,
    window15mPct:null,window60mPct:null
  });
  assert.equal(review.phase,"EVIDENCE_INCOMPLETE");
  assert.equal(item(review,"SOURCE_CLOCK").state,"LIMITED");
  assert.equal(item(review,"ASSET_CONNECTION").state,"LIMITED");
  assert.equal(item(review,"CLOSED_CANDLE_REACTION").state,"MISSING");
  assert.match(item(review,"SOURCE_CLOCK").explanationEn,/not the original event/);
  assert.equal(review.conclusionAllowed,false);
});

test("A 60-minute observed movement alone still does not establish causal impact",()=>{
  const review=reviewEyeCausalIdentification(graph,{
    ...event,window15mPct:null,window60mPct:1.25
  });
  assert.equal(item(review,"CLOSED_CANDLE_REACTION").state,"RECORDED");
  assert.equal(review.verdict,"NOT_CAUSALLY_IDENTIFIED");
});

test("Causal review always documents scientific next steps in EN and RU",()=>{
  const review=reviewEyeCausalIdentification(graph,event);
  assert.ok(review.nextMethods.length>=3);
  assert.ok(review.nextMethods.every(m=>m.en.length>12&&m.ru.length>12));
  assert.ok(review.criteria.every(c=>c.explanationEn&&c.explanationRu));
  assert.ok(review.criteria.every(c=>["RECORDED","LIMITED","MISSING"].includes(c.state)));
});

test("Impact graph exposes failure-of-identification, not a cosmetic confidence score",()=>{
  const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const ui=read("src/components/charts/veto-eye-impact-graph.tsx");
  const css=read("src/components/charts/veto-eye-impact-graph.css");
  const gate=read("src/domain/eye-causal-evidence-gate.ts");
  assert.match(ui,/reviewEyeCausalIdentification/);
  assert.match(ui,/NOT IDENTIFIED/);
  assert.match(ui,/causalReview\.criteria\.map/);
  assert.match(ui,/causalReview\.nextMethods\.map/);
  assert.match(css,/vel-impact-causal-checks/);
  assert.match(gate,/NOT_CAUSALLY_IDENTIFIED/);
  assert.doesNotMatch(gate+ui,/causalConfidence|predictPrice|Math\.random|executeOrder/);
});
