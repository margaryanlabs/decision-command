import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildEyeImpactGraph} from "../src/domain/eye-impact-graph.ts";

const now=Date.parse("2026-11-23T10:30:00Z");
const evidence=(id,title,topic,basis="PUBLISHER_PUBLISHED")=>({
  id,url:"https://example.org/"+id,source:"Publisher",title,topic,
  publishedAt:now-2*3600000,timestampBasis:basis,
  relation:title.includes("Bitcoin")?"EXPLICIT_ASSET_MENTION":"BROAD_MARKET_CONTEXT"
});
const inputs=[
  evidence("btc","Bitcoin reacts to CPI release","MACRO"),
  evidence("oil","Oil shipping disruption discussion","ENERGY","INDEX_FIRST_SEEN"),
  evidence("eth","Ethereum ETF volume rises","CRYPTO")
];
const pulse=(feed=inputs)=>({
  symbol:"BTC",newsAsOf:now-60000,asOf:now-5000,evidence:feed,
  snapshot:{symbol:"BTC",change24hPct:-1.2},peers:[],paths:[],
  status:"OBSERVED",directCount:1,contextualCount:2,divergentPeers:[]
});
const anchor=Math.floor(inputs[0].publishedAt/60000)*60000-1;
const study={
  source:"Hyperliquid",instrumentType:"PERPETUAL",
  symbol:"BTC",eventId:"btc",eventAt:inputs[0].publishedAt,
  timestampBasis:"PUBLISHER_PUBLISHED",status:"OBSERVED",observedAt:now-5000,
  methodology:"1m closed candles before/after source-record timestamp; descriptive, not causal",
  windows:[
    {minutes:15,status:"COMPLETE",beforePct:.1,afterPct:-.4,beforeCloseAt:anchor-15*60000,anchorCloseAt:anchor,afterCloseAt:anchor+15*60000},
    {minutes:60,status:"COMPLETE",beforePct:.2,afterPct:-1.7,beforeCloseAt:anchor-60*60000,anchorCloseAt:anchor,afterCloseAt:anchor+60*60000}
  ]
};
const relation={
  source:"Hyperliquid",instrumentType:"PERPETUAL",base:"BTC",peer:"ETH",
  status:"OBSERVED",observedAt:now-4000,lastAlignedCloseAt:Math.floor(now/3600000)*3600000-1,
  methodology:"pearson correlation of aligned consecutive closed 1h log returns; non-causal",
  windows:{recent24h:{hours:24,status:"MEASURED",samples:24,correlation:.78},previous24h:{hours:24,status:"MEASURED",samples:24,correlation:.5},sevenDays:{hours:168,status:"INSUFFICIENT_HISTORY",samples:48,correlation:null}},
  difference24h:.28
};

test("Impact graph builds sourced events, topics, hypothetical channels and literal mentions",()=>{
  const graph=buildEyeImpactGraph(pulse(),["BTC","ETH","SOL"],[],[],now);
  assert.equal(graph.state,"SOURCE_BACKED");
  assert.equal(graph.paths.length,3);
  assert.equal(graph.directMentions,1);
  assert.ok(graph.nodes.some(n=>n.kind==="EVENT"&&n.label.includes("Bitcoin")));
  assert.ok(graph.nodes.some(n=>n.kind==="TOPIC"&&n.label==="MACRO"));
  assert.ok(graph.nodes.some(n=>n.kind==="CHANNEL"&&n.id==="channel:ENERGY_COSTS"));
  assert.ok(graph.edges.some(e=>e.kind==="LITERAL_SOURCE_MENTION"&&
    e.to==="asset:BTC"&&e.evidenceId==="btc"&&e.status==="SOURCE_TEXT"));
  assert.ok(graph.edges.some(e=>e.kind==="LITERAL_SOURCE_MENTION"&&
    e.to==="asset:ETH"&&e.evidenceId==="eth"));
  assert.ok(graph.edges.some(e=>e.kind==="HYPOTHETICAL_EXPOSURE"&&
    e.to==="asset:BTC"&&e.status==="HYPOTHESIS"));
});

test("Broad macro / energy headlines do not become direct asset mentions",()=>{
  const graph=buildEyeImpactGraph(pulse(),["BTC","ETH","SOL"],[],[],now);
  const oil=graph.paths.find(p=>p.eventId==="oil");
  assert.equal(oil.explicitSelectedMention,false);
  assert.equal(oil.window15mPct,null);
  assert.equal(oil.sourceTimeBasis,"INDEX_FIRST_SEEN");
  assert.ok(!graph.edges.some(e=>e.kind==="LITERAL_SOURCE_MENTION"&&e.evidenceId==="oil"));
});

test("Verified source-time study adds observed return edge, never causal-impact edge",()=>{
  const graph=buildEyeImpactGraph(pulse(),["BTC","ETH","SOL"],[study],[],now);
  assert.equal(graph.measuredEventWindows,1);
  const edge=graph.edges.find(e=>e.kind==="EVENT_WINDOW_OBSERVATION");
  assert.equal(edge?.status,"MEASUREMENT");
  assert.equal(edge?.measure,-.4);
  assert.match(edge?.noteEn??"",/NOT causal impact/);
  assert.equal(graph.paths[0].window60mPct,-1.7);
  const windows=graph.edges.filter(e=>e.kind==="EVENT_WINDOW_OBSERVATION");
  assert.deepEqual(windows.map(e=>[e.windowMinutes,e.measure]),[[15,-.4],[60,-1.7]]);
  assert.equal(new Set(windows.map(e=>e.id)).size,2);
  assert.ok(windows.every(e=>e.evidenceId==="btc"&&e.sourceUrl===inputs[0].url&&e.observedAt===study.observedAt));
});

test("Different source timestamp or instrument refuses to attach measured return",()=>{
  const x=buildEyeImpactGraph(pulse(),["BTC","ETH","SOL"],[
    {...study,eventAt:study.eventAt-60000},
    {...study,symbol:"ETH"},
    {...study,timestampBasis:"INDEX_FIRST_SEEN"}
  ],[],now);
  assert.equal(x.measuredEventWindows,0);
  assert.ok(!x.edges.some(e=>e.kind==="EVENT_WINDOW_OBSERVATION"));
});

test("Correlations become observed graph edges only after verified measured window",()=>{
  const graph=buildEyeImpactGraph(pulse(),["BTC","ETH","SOL"],[],[relation],now);
  assert.equal(graph.measuredPeerLinks,1);
  const e=graph.edges.find(e=>e.kind==="MEASURED_RETURN_CORRELATION");
  assert.equal(e?.measure,.78);
  assert.equal(e?.from,"asset:BTC");
  assert.equal(e?.to,"asset:ETH");
  assert.equal(e?.status,"MEASUREMENT");
  assert.match(e?.noteEn??"",/not causal or predictive/);
});

test("Missing, invalid or stale observed links never render as real measurements",()=>{
  const older=now-240000;
  const graph=buildEyeImpactGraph(pulse(),["BTC","ETH","SOL"],[
    {...study,observedAt:older}
  ],[
    {...relation,observedAt:older},
    {...relation,peer:"UNKNOWN"},
    {...relation,windows:{recent24h:{hours:24,status:"MEASURED",correlation:2}}},
  ],now);
  assert.equal(graph.measuredEventWindows,0);
  assert.equal(graph.measuredPeerLinks,0);
});

test("No source records yields no synthetic events and no invented mechanisms",()=>{
  const graph=buildEyeImpactGraph(pulse([]),["BTC","ETH"],[],[],now);
  assert.equal(graph.state,"NO_SOURCES");
  assert.equal(graph.paths.length,0);
  assert.equal(graph.edges.length,0);
  assert.deepEqual(graph.nodes.map(n=>n.id),["asset:BTC"]);
});


test("Global Impact Graph incorporates other markets without upgrading contextual headlines to causal impact",()=>{
  const globalNews=[
    {id:"oil-news",title:"Oil and OPEC output uncertainty",url:"https://example.org/oil-global",
      source:"Publisher",publishedAt:now-360000,topic:"ENERGY",
      timestampBasis:"INDEX_FIRST_SEEN",assets:["OIL","BTC"],language:"English"},
    {id:"eth-news",title:"Ethereum ETF commentary",url:"https://example.org/eth-global",
      source:"Publisher",publishedAt:now-420000,topic:"CRYPTO",
      timestampBasis:"PUBLISHER_PUBLISHED",assets:["BTC"],language:"English"},
    {id:"stocks",title:"Nasdaq closes lower",url:"https://example.org/stocks",
      source:"Publisher",publishedAt:now-500000,topic:"EQUITIES",
      timestampBasis:"PUBLISHER_PUBLISHED",assets:["SPX"],language:"English"},
  ];
  const graph=buildEyeImpactGraph(pulse([inputs[0]]),["BTC","ETH","SOL"],[],[],now,globalNews);
  assert.equal(graph.paths.length,4);
  assert.ok(graph.paths.some(p=>p.eventId==="oil-news"&&p.topic==="ENERGY"));
  assert.ok(graph.paths.some(p=>p.eventId==="eth-news"&&p.mentionedAssets.includes("ETH")));
  assert.ok(!graph.edges.some(e=>e.kind==="LITERAL_SOURCE_MENTION"&&
    e.evidenceId==="oil-news"&&e.to==="asset:BTC"));
  assert.ok(!graph.edges.some(e=>e.kind==="EVENT_WINDOW_OBSERVATION"&&
    e.evidenceId==="eth-news"));
});

test("Global source admits only current non-general sources and refuses index time duplication",()=>{
  const publisher={id:"release",url:"https://example.org/same",title:"Bitcoin release notice",
    source:"Publisher",publishedAt:now-60000,topic:"CRYPTO",
    timestampBasis:"PUBLISHER_PUBLISHED",assets:["BTC"],language:"English"};
  const indexed={...publisher,id:"indexed",publishedAt:now-30000,
    timestampBasis:"INDEX_FIRST_SEEN"};
  const outdated={...publisher,id:"old",url:"https://example.org/old",
    publishedAt:now-51*3600000};
  const general={...publisher,id:"general",url:"https://example.org/general",
    topic:"GENERAL"};
  const graph=buildEyeImpactGraph(pulse([]),["BTC"],[],[],now,
    [indexed,publisher,outdated,general]);
  assert.equal(graph.paths.length,1);
  assert.equal(graph.paths[0].eventId,"release");
  assert.equal(graph.paths[0].sourceTimeBasis,"PUBLISHER_PUBLISHED");
  const unavailable=buildEyeImpactGraph({...pulse([]),newsAsOf:null},["BTC"],[],[],now,[publisher]);
  assert.equal(unavailable.state,"NO_SOURCES");
  assert.equal(unavailable.paths.length,0);
});

test("Graph component renders source links, research filters and detailed evidence",()=>{
  const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const ui=read("src/components/charts/veto-eye-impact-graph.tsx");
  const css=read("src/components/charts/veto-eye-impact-graph.css");
  const pulse=read("src/components/charts/veto-eye-market-pulse.tsx");
  assert.match(pulse,/VetoEyeImpactGraph/);
  assert.match(ui,/onInvestigate\(active\.eventId\)/);
  assert.match(ui,/onExploreHistory/);
  assert.match(pulse,/exploreHistoricalFromGraph/);
  assert.match(ui,/vel-impact-timeline-track/);
  assert.match(ui,/setSelectedEvent\(path\.eventId\)/);
  assert.match(pulse,/headlines=\{data\.news\}/);
  assert.match(ui,/aria-pressed=\{filter===option\}/);
  assert.match(ui,/rel="noopener noreferrer"/);
  assert.match(ui,/HYPOTHESIS|Hypothesis/);
  assert.match(ui,/MEASUREMENT|Measurement/);
  assert.match(css,/@media\(max-width:720px\)/);
  assert.doesNotMatch(ui+css,/tradeExecute|sendOrder|placeOrder|privateKey/);
});

test("Graph identities persist across reordered publications and deduplicate fragments",()=>{
  const first=buildEyeImpactGraph(pulse(),["BTC","ETH"],[],[],now);
  const second=buildEyeImpactGraph(pulse([...inputs].reverse()),["BTC","ETH"],[],[],now);
  for(const p of first.paths)assert.equal(second.paths.find(x=>x.eventId===p.eventId)?.eventNodeId,p.eventNodeId);
  const duplicate={...inputs[0],id:"same-url",url:inputs[0].url+"#section"};
  const conflict={...inputs[1],url:"https://example.org/other"};
  const graph=buildEyeImpactGraph(pulse([...inputs,duplicate,conflict]),["BTC","ETH"],[],[],now);
  assert.equal(graph.paths.length,2);
  assert.ok(!graph.paths.some(p=>p.eventId==="oil"));
});
test("Graph rejects stale snapshot, unknown clocks and missing or failed adapter receipts",()=>{
  const old=buildEyeImpactGraph({...pulse(),newsAsOf:now-16*60000},["BTC"],[],[],now);
  assert.equal(old.paths.length,0);
  const unknown=buildEyeImpactGraph(pulse([{...inputs[0],timestampBasis:"UNSPECIFIED"}]),["BTC"],[],[],now);
  assert.equal(unknown.paths.length,0);
  const checkedAt=now-65000;
  const receipt={id:"FEDERAL_RESERVE",status:"READY",acceptedCount:1,startedAt:checkedAt-1000,checkedAt,licensing:"REVIEW_REQUIRED"};
  const item={...inputs[0],sourceAdapterId:receipt.id,ingestedAt:checkedAt};
  const build=(feed,sourceReceipts)=>buildEyeImpactGraph({...pulse(feed),sourceReceipts},["BTC"],[],[],now);
  const accepted=build([item],[receipt]);
  assert.equal(accepted.paths.length,1);
  assert.equal(accepted.nodes.find(n=>n.kind==="EVENT").sourceAdapterId,receipt.id);
  assert.equal(build([item],[]).paths.length,0);
  assert.equal(build([item],[{...receipt,status:"UNAVAILABLE",acceptedCount:null}]).paths.length,0);
  assert.equal(build([{...item,sourceAdapterId:"BLS_CPI"}],[receipt]).paths.length,0);
});
test("Graph revalidates complete measurement receipts and does not count duplicate peer links",()=>{
  const badStudy={...study,windows:study.windows.map(w=>({...w,afterCloseAt:w.afterCloseAt-60000}))};
  const badRelation={...relation,windows:{...relation.windows,recent24h:{...relation.windows.recent24h,samples:1}}};
  const rejected=buildEyeImpactGraph(pulse(),["BTC","ETH"],[badStudy],[badRelation],now);
  assert.equal(rejected.measuredEventWindows,0);
  assert.equal(rejected.measuredPeerLinks,0);
  const accepted=buildEyeImpactGraph(pulse(),["BTC","ETH"],[study],[relation,relation],now);
  assert.equal(accepted.measuredEventWindows,1);
  assert.equal(accepted.measuredPeerLinks,1);
});

test("Impact graph selects one expanded path without hiding other publications or weakening evidence",()=>{
 const ui=readFileSync(new URL("../src/components/charts/veto-eye-impact-graph.tsx",import.meta.url),"utf8");
 assert.ok(ui.includes("const timeline=[...shown].sort"));
 assert.ok(ui.includes("timeline.map(path=>"));
 assert.ok(ui.includes("(active?[active]:[]).map(path=>"));
 assert.ok(!ui.includes("shown.map(path=>"));
 assert.ok(ui.includes("shown.find(path=>path.eventId===selectedEvent)??shown[0]??null"));
 assert.match(ui,/aria-pressed=\{focused\}/);
 // A manual selection must clear any deep-linked source focus first.
 assert.match(ui,/onClick=\{\(\)=>\{setFocus\(null\);setSelectedEvent\(path\.eventId\);\}\}/);
 assert.match(ui,/vel-impact-causal-collapsible/);
 assert.match(ui,/NOT IDENTIFIED/);
 assert.match(ui,/onInvestigate\(active\.eventId\)/);
});


const coverageTitle="Central bank leaves benchmark interest rate unchanged at 4 percent";
const coverageA={...evidence("coverage-a",coverageTitle,"MACRO"),url:"https://publisher-a.example/report",source:"Publisher A",sourceAdapterId:"BBC_BUSINESS",ingestedAt:now-60000};
const coverageB={...coverageA,id:"coverage-b",url:"https://publisher-b.example/report",source:"Publisher B",sourceAdapterId:"VEDOMOSTI_GLOBAL",publishedAt:coverageA.publishedAt+60000};
const coverageReceipt=id=>({id,status:"READY",startedAt:now-120000,checkedAt:now-60000,acceptedCount:1,licensing:"REVIEW_REQUIRED"});
const coveragePulse=feed=>({...pulse(feed),sourceReceipts:["BBC_BUSINESS","VEDOMOSTI_GLOBAL","GDELT"].map(coverageReceipt)});
test("Coverage candidates retain distinct publisher receipts and never alter event measurements",()=>{
 const graph=buildEyeImpactGraph(coveragePulse([coverageB,coverageA]),["BTC"],[],[],now);
 assert.equal(graph.coverageCandidates.length,1);
 const c=graph.coverageCandidates[0];
 assert.equal(c.status,"HEADLINE_MATCH_ONLY");
 assert.deepEqual(c.publications.map(p=>p.id),["coverage-a","coverage-b"]);
 assert.equal(graph.paths.length,2);
 assert.equal(graph.measuredEventWindows,0);
 assert.deepEqual(buildEyeImpactGraph(coveragePulse([coverageA,coverageB]),["BTC"],[],[],now).coverageCandidates,graph.coverageCandidates);
});
test("Coverage matching refuses numeric changes, same host, same adapter, index clock, stale time and missing receipt",()=>{
 const candidates=[
   {...coverageB,title:coverageTitle.replace("4 percent","5 percent")},
   {...coverageB,url:"https://www.publisher-a.example/another"},
   {...coverageB,sourceAdapterId:coverageA.sourceAdapterId},
   {...coverageB,sourceAdapterId:"GDELT",timestampBasis:"INDEX_FIRST_SEEN"},
   {...coverageB,publishedAt:coverageA.publishedAt-13*3600000},
   {...coverageB,ingestedAt:now-61000}
 ];
 for(const b of candidates)assert.deepEqual(buildEyeImpactGraph(coveragePulse([coverageA,b]),["BTC"],[],[],now).coverageCandidates,[]);
 assert.deepEqual(buildEyeImpactGraph(pulse([coverageA,coverageB]),["BTC"],[],[],now).coverageCandidates,[]);
});
test("Coverage is suppressed when the source snapshot expires",()=>{
 assert.deepEqual(buildEyeImpactGraph({...coveragePulse([coverageA,coverageB]),newsAsOf:now-16*60000},["BTC"],[],[],now).coverageCandidates,[]);
});

test("Atlas focus enters capped graph only after existing source admission",()=>{
 const records=Array.from({length:14},(_,i)=>({...evidence("focus-"+i,"Economic policy report "+i,"MACRO"),publishedAt:now-60000-i*1000}));
 const target=records[13];
 const intent={id:target.id,url:target.url,observedAt:target.publishedAt,clock:target.timestampBasis};
 const regular=buildEyeImpactGraph(pulse(records),["BTC"],[],[],now);
 assert.equal(regular.paths.length,10);
 assert.ok(!regular.paths.some(p=>p.eventId===target.id));
 const focused=buildEyeImpactGraph(pulse(records),["BTC"],[],[],now,[],intent);
 assert.equal(focused.paths.length,10);
 assert.equal(focused.paths[0].eventId,target.id);
 assert.ok(!buildEyeImpactGraph(pulse(records),["BTC"],[],[],now,[],{...intent,observedAt:intent.observedAt+1}).paths.some(p=>p.eventId===target.id));
 assert.equal(buildEyeImpactGraph({...pulse(records),newsAsOf:now-900001},["BTC"],[],[],now,[],intent).paths.length,0);
});
