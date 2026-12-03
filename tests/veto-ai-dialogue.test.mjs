import test from "node:test";
import assert from "node:assert/strict";
import {decodeReply,marketRange,prepareQuestion,researchQuestion,researchExport,answerCitationParts,evidenceCitationIds,evidenceReceiptIds,replyOverview,answerParagraphs,previousDialogueTurn,followupSuggestions,candleIndexAtFraction,moveCandleSelection} from "../src/domain/veto-ai-dialogue.ts";
const evidence={tool:"market",payload:{state:"OBSERVED",context:{instrument:"BTCUSDT"},evidence_id:"a".repeat(64),observed_ms:1000,available_ms:2000,facts:{range_low_24h:90,range_high_24h:110,close:100}}};
const fixture=()=>({version:"contextual-agent-v1",decision:"WAIT",grants_execution_authority:false,quality_claim:"NOT_ESTABLISHED",mode:"RULE_BASED",answer:"Verified research fixture",evidence:[structuredClone(evidence)]});
test("accepts scoped read-only envelope",()=>assert.ok(decodeReply(fixture(),"BTCUSDT")));
test("rejects cross-asset evidence",()=>assert.equal(decodeReply(fixture(),"ETHUSDT"),null));
test("rejects execution authority",()=>assert.equal(decodeReply({...fixture(),grants_execution_authority:true},"BTCUSDT"),null));
test("rejects duplicate tools",()=>assert.equal(decodeReply({...fixture(),evidence:[evidence,evidence]},"BTCUSDT"),null));
test("rejects malformed receipt",()=>{const f=fixture();f.evidence[0].payload.evidence_id="bad";assert.equal(decodeReply(f,"BTCUSDT"),null);});
test("links a verified previous observation only inside the known comparison contract",()=>{
 const f=structuredClone(fixture());
 const p=f.evidence[0].payload, end=1800000000000, prev="b".repeat(64);
 p.observed_ms=end; p.available_ms=end+100;
 p.observation_comparison={
  version:"market-observation-comparison-v1",state:"COMPARED",
  previous:{artifact_id:"c".repeat(64),evidence_id:prev,observed_ms:end-3600000,available_ms:end-3599900},
 };
 f.answer="Previous ["+prev+"] and current ["+p.evidence_id+"]";
 assert.deepEqual(evidenceCitationIds(decodeReply(f,"BTCUSDT")),[p.evidence_id,prev]);
 assert.equal(answerCitationParts(decodeReply(f,"BTCUSDT")).find(part=>part.id===prev).source,2);
 p.observation_comparison.state="BASELINE_CONFLICT";
 assert.deepEqual(evidenceCitationIds(decodeReply(f,"BTCUSDT")),[p.evidence_id,prev]);
 p.observation_comparison.previous.available_ms=end;
 assert.deepEqual(evidenceCitationIds(decodeReply(f,"BTCUSDT")),[p.evidence_id]);
});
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

test("reply overview only projects validated source values and section counts",()=>{
 const f=fixture();
 Object.assign(f.evidence[0].payload.facts,{return_1h_pct:-1.25,return_24h_pct:2.5});
 f.evidence.push({tool:"macro",payload:{state:"UNAVAILABLE"}});
 const reply=decodeReply(f,"BTCUSDT");
 assert.deepEqual(replyOverview(reply),{observed:1,historical:0,unavailable:1,total:2,snapshot:{close:100,return1h:-1.25,return24h:2.5,observedMs:1000,stale:false}});
 f.evidence[0].payload.state="HISTORICAL_STALE";
 const stale=replyOverview(decodeReply(f,"BTCUSDT"));
 assert.equal(stale.snapshot.stale,true);
 assert.equal(stale.historical,1);
 assert.equal(stale.observed,0);
 for(const change of [{return_1h_pct:null},{return_24h_pct:Infinity},{return_24h_pct:-101},{close:999}]){
  const bad=structuredClone(f);
  Object.assign(bad.evidence[0].payload.facts,change);
  assert.equal(replyOverview(decodeReply(bad,"BTCUSDT")).snapshot,null);
 }
 assert.equal(replyOverview(decodeReply({...fixture(),evidence:[{tool:"market",payload:{state:"UNAVAILABLE"}}]},"BTCUSDT")).snapshot,null);
});
test("paragraph presentation retains original facts and citation identities",()=>{
 const f=fixture(),id="a".repeat(64);
 f.answer="Market ["+id+"]\n\nRisk remains unassessed.\n\n<script>not executable</script>";
 const reply=decodeReply(f,"BTCUSDT"),paragraphs=answerParagraphs(reply);
 assert.equal(paragraphs.length,3);
 assert.equal(paragraphs.map(p=>p.map(x=>x.text).join("")).join("\n\n"),f.answer);
 assert.equal(paragraphs[0].find(x=>x.source===1).id,id);
});

test("follow-up context selects only last successful turn within same instrument and language",()=>{
 const reply=decodeReply(fixture(),"BTCUSDT");
 const base={id:1,asset:"BTCUSDT",locale:"en",question:"Market price",reply,error:false,pending:false};
 const turns=[base,{...base,id:2,asset:"ETHUSDT"},{...base,id:3,locale:"ru"},{...base,id:4,error:true},{...base,id:5,pending:true},{...base,id:6,reply:null}];
 assert.equal(previousDialogueTurn(turns,"BTCUSDT","en")?.id,1);
 assert.equal(previousDialogueTurn(turns,"ETHUSDT","en")?.id,2);
 assert.equal(previousDialogueTurn(turns,"BTCUSDT","ru")?.id,3);
 assert.equal(previousDialogueTurn(turns,"SOLUSDT","en"),undefined);
});
test("follow-up suggestions are bounded localized prompts, not generated financial claims",()=>{
 const reply=decodeReply(fixture(),"BTCUSDT");
 assert.deepEqual(followupSuggestions(reply,"en"),["What changed in the market?","Challenge the hypothesis and risks","Review financial memory"]);
 assert.equal(followupSuggestions(reply,"ru")[0],"Что изменилось на рынке?");
 const unavailable=decodeReply({...fixture(),evidence:[{tool:"market",payload:{state:"UNAVAILABLE"}}]},"BTCUSDT");
 assert.ok(!followupSuggestions(unavailable,"en").includes("What changed in the market?"));
 assert.ok(followupSuggestions(unavailable,"ru").length<=3);
});

test("candle selection maps the plot edge and center to existing candles only",()=>{
 assert.equal(candleIndexAtFraction(0,24),0);
 assert.equal(candleIndexAtFraction(.5,24),12);
 assert.equal(candleIndexAtFraction(1,24),23);
 for(const f of [-.1,1.1,NaN,Infinity])assert.equal(candleIndexAtFraction(f,24),null);
 for(const count of [0,65,2.5,NaN])assert.equal(candleIndexAtFraction(.5,count),null);
});
test("candle keyboard navigation stays within the verified display window",()=>{
 const bars=[1000,2000,3000].map(time=>({time,open:1,high:2,low:1,close:2,volume:0}));
 assert.equal(moveCandleSelection(bars,null,-1),2000);
 assert.equal(moveCandleSelection(bars,1000,-1),1000);
 assert.equal(moveCandleSelection(bars,3000,1),3000);
 assert.equal(moveCandleSelection(bars,9999,-1),2000);
 assert.equal(moveCandleSelection([],null,1),null);
 assert.equal(moveCandleSelection(bars,1000,2),null);
});

test("links only supported nested evidence receipts and preserves unknown hashes",()=>{
 const a="a".repeat(64),b="b".repeat(64),c="c".repeat(64),d="d".repeat(64),x="e".repeat(64);
 const reply={...fixture(),answer:[a,b,c,d,x].map(id=>"["+id+"]").join(" "),evidence:[
  evidence,
  {tool:"macro",payload:{state:"OBSERVED",facts:{bls_cpi:{evidence_id:b},ecb_fx:{evidence_id:a},unsupported:{evidence_id:x}}}},
  {tool:"microstructure",payload:{state:"HISTORICAL_STALE",context:{facts:{funding:{evidence_id:c},depth:{evidence_id:"bad"}}}}},
  {tool:"sentinel",payload:{state:"OBSERVED",watches:[{last_evidence_id:d},{last_evidence_id:d}]}},
  {tool:"memory",payload:{state:"UNAVAILABLE",evidence_id:x}}
 ]};
 assert.deepEqual(evidenceCitationIds(reply),[a,b,c,d]);
 assert.deepEqual(answerCitationParts(reply).filter(p=>p.source!==null).map(p=>p.source),[1,2,3,4]);
 assert.deepEqual(evidenceReceiptIds(reply.evidence[4]),[]);
 assert.deepEqual(evidenceReceiptIds({tool:"sentinel",payload:{state:"OBSERVED",watches:Array(11).fill({last_evidence_id:d})}}),[]);
});

test("QRE-024/027: question and evidence display preserve original bounded data",()=>{
 assert.equal(prepareQuestion("a".repeat(1600))?.length,1600);
 assert.equal(prepareQuestion("a".repeat(1601)),null);
 const r=decodeReply(fixture(),"BTCUSDT");assert.ok(r);
 assert.deepEqual(evidenceCitationIds(r),["a".repeat(64)]);
});


test("QRE evidence reveal preserves receipt boundaries and only animates actual new replies",async()=>{
 const {readFileSync}=await import("node:fs");
 const source=readFileSync(new URL("../src/components/ai/veto-ai-dialogue.tsx",import.meta.url),"utf8");
 const css=readFileSync(new URL("../src/components/ai/veto-ai-dialogue.css",import.meta.url),"utf8");
 assert.ok(source.includes("!details.contains(receipt)"));
 assert.ok(source.includes("details.open=true;"));
 assert.ok(source.includes("receipt.focus({preventScroll:true});receipt.scrollIntoView({block:\"nearest\",behavior:\"auto\"});"));
 assert.ok(source.includes("tabIndex={first?-1:undefined}"));
 assert.ok(source.includes('data-vai-response-state={t.pending?"pending":t.error?"error":t.reply?"received":"empty"}'));
 assert.ok(source.includes("data-vai-archived={t.archived}"));
 assert.ok(css.includes("[data-vai-response-state=received][data-vai-archived=false]>.vai-overview"));
 assert.ok(css.includes(".vai .vai-evidence code[id]:focus"));
 assert.ok(css.includes("@media(prefers-reduced-motion:reduce){.vai .vai-response[data-vai-response-state=received]>.vai-overview{animation:none!important}}"));
});
