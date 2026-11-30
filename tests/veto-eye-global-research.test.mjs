import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildEyeGlobalDesk,buildEyeObservatoryBrief,EYE_GLOBAL_LENS_ORDER} from "../src/domain/eye-global-research.ts";
import {buildEyeEvidencePassport,formatEyeEvidencePassport} from "../src/domain/eye-evidence-passport.ts";

const now=Date.parse("2026-11-23T08:00:00Z");
const at=now-90_000;
const story=(id,topic,title,url="https://example.org/"+id)=>({
  id,topic,title,url,source:"Example official publisher",publishedAt:at,
  timestampBasis:"PUBLISHER_PUBLISHED",language:"English",assets:[]
});
const baseNews=[
  {...story("policy","MACRO","US CPI and Fed interest rate briefing"),assets:["BTC","XAU"]},
  story("equity","EQUITIES","Nvidia earnings and the Nasdaq index"),
  story("currency","MACRO","Central bank dollar, euro and yen policy"),
  story("energy","ENERGY","OPEC oil supply outlook"),
  story("world","GEOPOLITICS","New sanctions and tariffs on exports"),
  story("digital","CRYPTO","Ethereum crypto market structure"),
  {...story("bad","MACRO","Latest CPI report","http://untrusted.example/cpi")},
  {...story("old","EQUITIES","Stocks market history"),publishedAt:now-8*86400000}
];
const context=(news=baseNews,asOf=now-60_000)=>({
  asOf,news,social:[],sentiment:null,
  sources:{news:"READY",social:"EMPTY",sentiment:"EMPTY",x:"NOT_CONNECTED"}
});
// A stale but legitimate snapshot must contain only publications that were
// already available at collection time. Keep genuinely old rows unchanged.
const staleContext=(minutes)=>{
  const asOf=now-minutes*60000;
  return context(baseNews.map(item=>({...item,publishedAt:Math.min(item.publishedAt,asOf-30000)})),asOf);
};
const marketAt=now-20_000;
const market=(source="Hyperliquid")=>({
  source,observedAt:marketAt,status:"READY",upstreamStatus:"CURRENT",
  markets:[{symbol:"ETH",markPx:3400,change24hPct:2,volume24hUsd:450_000,
    openInterestUsd:100_000,fundingRate:0.0001,
    realizedVol24hPct:null,priceObservedAt:marketAt,volObservedAt:null}],
  disclosure:"mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive"
});
const build=(ctx=context(),marketData=market(),contextState="ready",marketState="ready",symbol="ETH")=>
  buildEyeGlobalDesk(ctx,contextState,marketData,marketState,now,symbol);
const lane=(desk,id)=>desk.lanes.find(x=>x.id===id);

test("Global EYE begins with macro and seven market areas, not a Bitcoin-centric funnel",()=>{
  const desk=build();
  assert.deepEqual(EYE_GLOBAL_LENS_ORDER,[
    "MACRO","EQUITIES","RATES","FX","COMMODITIES","GEOPOLITICS","DIGITAL_ASSETS"]);
  assert.equal(desk.lanes[0].id,"MACRO");
  assert.equal(desk.lanes.length,7);
  assert.equal(desk.policy,"HEADLINES_NOT_QUOTES_OR_CAUSAL_EFFECTS");
  assert.ok(desk.lanes.every(x=>x.questionsEn.length>=2&&x.questionsRu.length>=2));
});

test("Only real topical links are shown; suggested assets never turn macro into crypto proof",()=>{
  const desk=build();
  assert.equal(lane(desk,"MACRO").evidenceCount,2);
  assert.equal(lane(desk,"EQUITIES").evidenceCount,1);
  assert.equal(lane(desk,"COMMODITIES").evidenceCount,1);
  assert.equal(lane(desk,"GEOPOLITICS").evidenceCount,1);
  assert.equal(lane(desk,"DIGITAL_ASSETS").evidenceCount,1);
  assert.equal(lane(desk,"RATES").evidenceCount,1);
  assert.equal(lane(desk,"FX").evidenceCount,2); // macro policy is FX research context, not a quote
  assert.ok(!lane(desk,"DIGITAL_ASSETS").publishedEvidence.some(x=>x.id==="policy"));
  assert.equal(lane(desk,"MACRO").publishedEvidence[0].clock,"PUBLISHER_PUBLISHED");
  assert.ok(desk.lanes.every(x=>x.publishedEvidence.every(y=>
    y.url.startsWith("https://")&&y.observedAt<=now+60000)));
});

test("EYE quote evidence is scoped only to selected actual Hyperliquid perpetual; never TradFi",()=>{
  const desk=build();
  for(const id of ["MACRO","EQUITIES","RATES","FX","COMMODITIES","GEOPOLITICS"])
    assert.equal(lane(desk,id).quoteState,"NOT_CONNECTED");
  assert.equal(lane(desk,"DIGITAL_ASSETS").quoteState,"OBSERVED_PERPETUALS");
  assert.equal(lane(desk,"DIGITAL_ASSETS").quoteSymbol,"ETH");
  assert.equal(lane(desk,"DIGITAL_ASSETS").observedQuoteAt,marketAt);
  assert.ok(lane(desk,"DIGITAL_ASSETS").steps.some(x=>x.id==="MARKET"&&
    x.detailEn.includes("perpetual")));
  assert.equal(lane(build(context(),market(),"ready","ready","BTC"),"DIGITAL_ASSETS").quoteState,
    "NOT_CONNECTED");
});

test("Upstream failure, stale context or wrong venue never produce current measurements",()=>{
  const stale=build(staleContext(26),market(),"stale");
  assert.equal(stale.sourceIsFresh,false);
  assert.equal(lane(stale,"MACRO").evidenceState,"STALE");
  assert.equal(lane(build(context(),market(),"ready","error"),"DIGITAL_ASSETS").quoteState,
    "NOT_CONNECTED");
  assert.equal(lane(build(context(),{...market(),upstreamStatus:"LAST_GOOD_UPSTREAM_UNAVAILABLE"}),
    "DIGITAL_ASSETS").quoteState,"NOT_CONNECTED");
  assert.equal(lane(build(context(),{...market(),observedAt:now-6*60000}),
    "DIGITAL_ASSETS").quoteState,"NOT_CONNECTED");
  assert.equal(lane(build(context(),{...market(),source:"Unverified"}),
    "DIGITAL_ASSETS").quoteState,"NOT_CONNECTED");
});

test("Missing and forged headlines fail closed, deduplication retains real source clock",()=>{
  const duplicate=story("copy","MACRO","US CPI and Fed interest rate briefing",
    "https://example.org/policy");
  const data=build(context([...baseNews,duplicate,
    story("fake","EQUITIES","A fake stocks headline","javascript:alert(1)"),
    {...story("future","MACRO","CPI tomorrow"),publishedAt:now+100000}
  ]));
  assert.equal(lane(data,"MACRO").evidenceCount,2);
  assert.equal(lane(data,"EQUITIES").evidenceCount,1);
  assert.ok(!data.lanes.some(l=>l.publishedEvidence.some(e=>e.id==="future")));
  assert.ok(!data.lanes.some(l=>l.publishedEvidence.some(e=>e.id==="fake")));
  assert.equal(lane(build(context([])),"MACRO").evidenceState,"NO_VERIFIED_SOURCE");
});

test("Multi-agent workstreams disclose that tasks are NOT autonomous models or trade orders",()=>{
  const desk=build();
  for(const l of desk.lanes){
    assert.deepEqual(l.steps.map(s=>s.id),["SOURCE","MACRO","MARKET","CHALLENGE","DECISION"]);
    assert.equal(l.steps.at(-1).state,"WAIT");
    assert.match(l.steps.at(-1).detailEn,/no autonomous agents, orders/i);
    assert.ok(l.steps.every(s=>!s.detailEn.includes("guaranteed")));
  }
});


test("Bond and commodity research excludes English word-fragment false positives",()=>{
  const stories=[
    story("corporate","MACRO","Corporate governance report released"),
    story("trailer","MACRO","Retail trailer sales increase"),
    story("logistics","GENERAL","Global supply chain delays in package deliveries"),
    story("commodity","ENERGY","OPEC crude oil supply report"),
    story("bond","MACRO","US Treasury yield curve briefing")
  ];
  const data=build(context(stories));
  assert.equal(lane(data,"RATES").evidenceCount,1);
  assert.equal(lane(data,"RATES").publishedEvidence[0].id,"bond");
  assert.equal(lane(data,"COMMODITIES").evidenceCount,1);
  assert.equal(lane(data,"COMMODITIES").publishedEvidence[0].id,"commodity");
  assert.equal(lane(data,"COMMODITIES").publishedEvidence[0].matchBasis,"HEADLINE_KEYWORD");
  assert.equal(lane(data,"MACRO").publishedEvidence[0].matchBasis,"TOPIC_CLASSIFICATION");
});

test("No fresh news source means SOURCE role is not marked as observed",()=>{
  const stale=build(staleContext(50),market(),"stale");
  const scope=lane(stale,"EQUITIES");
  assert.equal(scope.evidenceState,"STALE");
  assert.equal(scope.steps[0].state,"NOT_MEASURED");
  assert.equal(scope.steps[4].state,"WAIT");
});

test("Evidence Passport preserves provenance and suppresses unsupported market quotations",()=>{
  const desk=build();
  const eq=buildEyeEvidencePassport(desk,"EQUITIES");
  assert.ok(eq);
  assert.equal(eq.product,"VETO EYE");
  assert.equal(eq.lens,"EQUITIES");
  assert.equal(eq.classification,"HEURISTIC_TOPIC_ROUTING_NOT_FACT_CHECKED");
  assert.equal(eq.quote,null);
  assert.equal(eq.quoteStatus,"NOT_CONNECTED");
  assert.equal(eq.publicSources.length,1);
  assert.equal(eq.publicSources[0].clock,"PUBLISHER_PUBLISHED");
  assert.equal(eq.publicSources[0].matchBasis,"TOPIC_CLASSIFICATION");
  assert.ok(eq.constraints.includes("NOT_AN_ORDER_OR_TRADE_SIGNAL"));
  assert.ok(eq.constraints.includes("NO_UNLICENSED_CROSS_ASSET_QUOTE"));
  const crypto=buildEyeEvidencePassport(desk,"DIGITAL_ASSETS");
  assert.ok(crypto);
  assert.deepEqual(crypto.quote,{venue:"Hyperliquid",kind:"PERPETUAL",
    symbol:"ETH",observedAt:marketAt});
  const serial=JSON.parse(formatEyeEvidencePassport(eq));
  assert.equal(serial.quote,null);
  assert.ok(!("profit" in serial));
  assert.ok(!("autonomousRunId" in serial));
  assert.equal(serial.workflow.at(-1).state,"WAIT");
  const unavailable=buildEyeEvidencePassport(build(context([])),"MACRO");
  assert.equal(unavailable.headlineStatus,"NO_VERIFIED_SOURCE");
  assert.equal(unavailable.publicSources.length,0);
});

test("Evidence Passport captures stale-source state instead of claiming verified agency",()=>{
  const desk=build(staleContext(80),market(),"stale");
  const passport=buildEyeEvidencePassport(desk,"EQUITIES");
  assert.equal(passport.contextFresh,false);
  assert.equal(passport.headlineStatus,"STALE");
  assert.equal(passport.workflow[0].state,"NOT_MEASURED");
});

test("A stale snapshot cannot contain publications from its future",()=>{
  const impossible=build(context(baseNews,now-26*60000),market(),"stale");
  const macro=lane(impossible,"MACRO");
  assert.equal(impossible.sourceIsFresh,false);
  assert.equal(macro.evidenceState,"NO_VERIFIED_SOURCE");
  assert.equal(macro.evidenceCount,0);
  assert.deepEqual(macro.publishedEvidence,[]);
  const passport=buildEyeEvidencePassport(impossible,"MACRO");
  assert.equal(passport.headlineStatus,"NO_VERIFIED_SOURCE");
  assert.deepEqual(passport.publicSources,[]);
  assert.equal(passport.workflow[0].state,"NOT_MEASURED");
  assert.equal(passport.workflow.at(-1).state,"WAIT");
});

test("Integrated customer UI puts global research before the crypto-specific tape",()=>{
  const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const page=read("src/components/charts/veto-eye-lite.tsx");
  const component=read("src/components/charts/veto-eye-global-research.tsx");
  const css=read("src/components/charts/veto-eye-global-research.css");
  const copy=read("src/lib/veto-eye-lite-copy.ts");
  assert.ok(page.indexOf("<VetoEyeGlobalResearch")>=0);
  assert.ok(page.indexOf("<VetoEyeWorldBrief")<page.indexOf('<section id="eye-global"'));
  assert.ok(page.indexOf('<section id="eye-global"')<page.indexOf("<VetoEyeGlobalResearch"));
  assert.ok(page.indexOf("<VetoEyeGlobalResearch")<page.indexOf("<VetoEyeResearchTools"));
  assert.ok(page.indexOf("<VetoEyeGlobalResearch")<page.indexOf("<VetoEyeMarketBar"));
  assert.match(page,/Digital assets · venue observations/);
  assert.match(page,/Hyperliquid perpetuals only/);
  assert.match(component,/How evidence is reviewed/);
  assert.match(component,/<details className="vel-global-disclosure">/);
  assert.ok(page.indexOf('<section id="eye-global"')<page.indexOf('<section id="eye-market"'));
  assert.match(component,/does not autonomously run LLM agents/);
  assert.match(component,/data-active=\{lane.id===selected.id\}/);
  assert.match(component,/onInspect\(item.id\)/);
  assert.match(component,/href="\/markets"/);
  assert.match(component,/href="\/helix-private"/);
  for(const route of ["/invest","/scalp","/portfolio"])assert.ok(component.includes('href="'+route+'"'));
  assert.match(component,/rel="noopener noreferrer"/);
  assert.match(component,/Copy evidence/);
  assert.match(component,/buildEyeEvidencePassport/);
  assert.match(component,/navigator.clipboard.writeText/);
  assert.match(component,/Keyword-based association/);
  assert.match(css,/@media\(max-width:520px\)/);
  assert.match(copy,/multi-asset research/);
  assert.doesNotMatch(component,/placeOrder|sendOrder|privateKey|NOWPayments|StripeCheckout/);
});


test("Evidence rejects unknown clocks and publication later than snapshot assembly",()=>{
  const data=build(context([
    {...story("unknown","MACRO","CPI report with unknown clock"),timestampBasis:"UNSPECIFIED"},
    {...story("missing","MACRO","CPI report with no clock"),timestampBasis:undefined},
    {...story("late","MACRO","CPI report after snapshot"),publishedAt:now-1000},
    {...story("index","MACRO","CPI report indexed by provider"),timestampBasis:"INDEX_FIRST_SEEN",publishedAt:now-240000},
    null
  ],now-180000));
  assert.deepEqual(lane(data,"MACRO").publishedEvidence.map(x=>x.id),["index"]);
  assert.equal(lane(data,"MACRO").publishedEvidence[0].clock,"INDEX_FIRST_SEEN");
});

test("Evidence removes ambiguous IDs and fragment-only duplicate URLs",()=>{
  const data=build(context([
    story("ambiguous","MACRO","CPI report from source A","https://example.org/a"),
    story("ambiguous","MACRO","CPI report from source B","https://example.org/b"),
    story("first","MACRO","CPI report from source C","https://example.org/c#one"),
    story("second","MACRO","CPI report from source C","https://example.org/c#two")
  ]));
  assert.deepEqual(lane(data,"MACRO").publishedEvidence.map(x=>x.id),["first"]);
});

test("Invalid snapshot timestamp cannot produce current evidence",()=>{
  const data=build(context(baseNews,now-60000.5));
  assert.equal(data.sourceIsFresh,false);
  assert.equal(lane(data,"MACRO").evidenceCount,0);
});

test("Observatory deduplicates across lenses and distinguishes publisher and index clocks",()=>{
  const ctx=context([
    story("fed","MACRO","Fed interest rate decision"),
    {...story("oil","ENERGY","OPEC oil supply report"),timestampBasis:"INDEX_FIRST_SEEN"}
  ]);
  const brief=buildEyeObservatoryBrief(build(ctx));
  assert.equal(brief.sampleCount,2);
  assert.equal(brief.publisherCount,1);
  assert.equal(brief.indexedCount,1);
  assert.ok(brief.coveredLenses>brief.sampleCount);
  assert.equal(brief.riskStatus,"NOT_ASSESSED");
  assert.equal(brief.causalStatus,"NOT_ESTABLISHED");
});
test("Observatory suppresses stale publications and never invents a global risk assessment",()=>{
  const brief=buildEyeObservatoryBrief(build(staleContext(50),market(),"stale"));
  assert.equal(brief.records.length,0);
  assert.equal(brief.coveredLenses,0);
  assert.equal(brief.researchGaps.length,7);
  assert.equal(brief.sourceStatus,"STALE_OR_UNAVAILABLE");
  assert.equal(brief.riskStatus,"NOT_ASSESSED");
});

test("Evidence passport preserves validated adapter lineage and excludes unmatched records",()=>{
  const at=now-60000;
  const receipt={id:"FEDERAL_RESERVE",status:"READY",startedAt:at-1000,checkedAt:at,acceptedCount:1,licensing:"REVIEW_REQUIRED"};
  const headline={...story("fed","MACRO","Fed interest rate decision"),sourceAdapterId:receipt.id,ingestedAt:at,publishedAt:at-1000};
  const current={...context([headline]),sourceReceipts:[receipt]};
  const desk=build(current);
  const passport=buildEyeEvidencePassport(desk,"MACRO");
  assert.equal(passport.publicSources[0].sourceAdapterId,receipt.id);
  assert.equal(passport.publicSources[0].ingestedAt,at);
  assert.equal(buildEyeEvidencePassport(build({...current,sourceReceipts:[]}),"MACRO").publicSources.length,0);
});
