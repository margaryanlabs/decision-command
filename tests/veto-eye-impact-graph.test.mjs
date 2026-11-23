import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildEyeImpactGraph} from "../src/domain/eye-impact-graph.ts";

const now=Date.parse("2026-11-23T10:30:00Z");
const evidence=(id,title,topic,basis="PUBLISHER_PUBLISHED")=>({
  id,url:"https://example.org/"+id,source:"Publisher",title,topic,
  publishedAt:now-450000,timestampBasis:basis,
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
const study={
  source:"Hyperliquid",instrumentType:"PERPETUAL",
  symbol:"BTC",eventId:"btc",eventAt:inputs[0].publishedAt,
  timestampBasis:"PUBLISHER_PUBLISHED",status:"OBSERVED",observedAt:now-5000,
  windows:[
    {minutes:15,status:"COMPLETE",afterPct:-.4},
    {minutes:60,status:"COMPLETE",afterPct:-1.7}
  ]
};
const relation={
  source:"Hyperliquid",instrumentType:"PERPETUAL",base:"BTC",peer:"ETH",
  status:"OBSERVED",observedAt:now-4000,
  windows:{recent24h:{hours:24,status:"MEASURED",correlation:.78}},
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
