import test from "node:test";
import assert from "node:assert/strict";
import {decodeReply,marketRange,prepareQuestion,researchQuestion,researchExport,answerCitationParts,evidenceCitationIds} from "../src/domain/veto-ai-dialogue.ts";
const evidence={tool:"market",payload:{state:"OBSERVED",context:{instrument:"BTCUSDT"},evidence_id:"a".repeat(64),observed_ms:1000,available_ms:2000,facts:{range_low_24h:90,range_high_24h:110,close:100}}};
const fixture=()=>({version:"contextual-agent-v1",decision:"WAIT",grants_execution_authority:false,quality_claim:"NOT_ESTABLISHED",mode:"RULE_BASED",answer:"Verified research fixture",evidence:[structuredClone(evidence)]});
test("accepts scoped read-only envelope",()=>assert.ok(decodeReply(fixture(),"BTCUSDT")));
test("rejects cross-asset evidence",()=>assert.equal(decodeReply(fixture(),"ETHUSDT"),null));
test("rejects execution authority",()=>assert.equal(decodeReply({...fixture(),grants_execution_authority:true},"BTCUSDT"),null));
test("rejects duplicate tools",()=>assert.equal(decodeReply({...fixture(),evidence:[evidence,evidence]},"BTCUSDT"),null));
test("rejects malformed receipt",()=>{const f=fixture();f.evidence[0].payload.evidence_id="bad";assert.equal(decodeReply(f,"BTCUSDT"),null);});
test("rejects unavailable payload with attached facts",()=>{const f=fixture();f.evidence[0].payload.state="UNAVAILABLE";assert.equal(decodeReply(f,"BTCUSDT"),null);});
test("visualizes only supplied range",()=>assert.equal(marketRange(decodeReply(fixture(),"BTCUSDT")).position,50));
test("rejects invalid range without inventing a chart",()=>{const f=fixture();f.evidence[0].payload.facts.close=999;assert.equal(marketRange(decodeReply(f,"BTCUSDT")),null);});
test("rejects invalid evidence time",()=>{const f=fixture();f.evidence[0].payload.available_ms=999;assert.equal(decodeReply(f,"BTCUSDT"),null);});
test("bounds explicit follow-up",()=>{assert.equal(prepareQuestion("hi"),null);assert.equal(prepareQuestion("what","x".repeat(1600)),null);assert.ok(prepareQuestion("what","previous").includes("previous"));});

const deepFixture=()=>{
 const asOf=1800000000000;
 const e=structuredClone(evidence);
 e.payload.observed_ms=asOf-asOf%3600000;
 e.payload.available_ms=asOf;
 e.payload.artifact_id="b".repeat(64);
 const evidenceRows=[e,...["challenge","macro","memory"].map(tool=>({tool,payload:{state:"UNAVAILABLE"}}))];
 return {...fixture(),evidence:evidenceRows,llm_calls_attempted:0,research:{version:"deep-research-v1",symbol:"BTCUSDT",interval:"1h",locale:"en",as_of_ms:asOf,evidence_fingerprint:"d".repeat(64),status:"PARTIAL_OR_UNAVAILABLE",sections:evidenceRows.map(row=>({tool:row.tool,state:row.payload.state})),observed:1,historical:0,unavailable:3}};
};
test("deep research question retains existing API contract and explicit length limit",()=>{
 assert.equal(researchQuestion("  BTC outlook ",true,"en"),"Deep research: BTC outlook");
 assert.equal(researchQuestion("рынок",true,"ru"),"Глубокое исследование: рынок");
 assert.equal(researchQuestion("BTC",false,"en"),"BTC");
 assert.equal(prepareQuestion(researchQuestion("x".repeat(1600),true,"en")),null);
});
test("structured report exports only the validated research envelope",()=>{
 const r=decodeReply(deepFixture(),"BTCUSDT");
 assert.ok(r?.research);
 assert.equal(r.research.observed,1);
 const exported=JSON.parse(researchExport(r));
 assert.equal(exported.decision,"WAIT");
 assert.equal(exported.grants_execution_authority,false);
 assert.equal(exported.research.evidence_fingerprint,"d".repeat(64));
 assert.equal(researchExport(decodeReply(fixture(),"BTCUSDT")),null);
});
test("research manifest rejects fabricated coverage, different scope and tool order",()=>{
 for(const corrupt of [
  f=>f.research.observed=4,
  f=>f.research.symbol="ETHUSDT",
  f=>f.research.sections.reverse(),
  f=>f.research.sections[1].state="OBSERVED",
  f=>f.research.evidence_fingerprint="fake",
  f=>f.research.status="COMPLETE_SECTION_COVERAGE",
  f=>f.llm_calls_attempted=1,
  f=>f.evidence[0].payload.available_ms=f.research.as_of_ms+1,
  f=>f.evidence[0].payload.artifact_id="bad",
 ]){
  const f=deepFixture();corrupt(f);assert.equal(decodeReply(f,"BTCUSDT"),null);
 }
});
test("research rejects conflicting common observations even with consistent section counts",()=>{
 const f=deepFixture();
 f.evidence[1].payload={...f.evidence[0].payload};
 f.research.sections[1].state="OBSERVED";
 f.research.observed=2;f.research.unavailable=2;
 assert.ok(decodeReply(f,"BTCUSDT"));
 for(const fields of [{evidence_id:"c".repeat(64)},{artifact_id:"c".repeat(64)},
   {observed_ms:f.evidence[0].payload.observed_ms-3600000},{available_ms:f.research.as_of_ms-1}]){
  const bad=structuredClone(f);
  Object.assign(bad.evidence[1].payload,fields);
  assert.equal(decodeReply(bad,"BTCUSDT"),null);
 }
});

test("compact citations preserve original response and never authenticate unknown hashes",()=>{
 const a="a".repeat(64),b="b".repeat(64);
 const reply={...fixture(),answer:"Price ["+a+"]\nUnknown ["+b+"]\nRegime ["+a+"]",evidence:[evidence,{...evidence,tool:"challenge"}]};
 assert.deepEqual(evidenceCitationIds(reply),[a]);
 const parts=answerCitationParts(reply);
 assert.equal(parts.map(p=>p.text).join(""),reply.answer);
 assert.deepEqual(parts.filter(p=>p.source!==null).map(p=>[p.source,p.id]),[[1,a],[1,a]]);
 assert.ok(parts.some(p=>p.text==="["+b+"]"&&p.source===null));
});
