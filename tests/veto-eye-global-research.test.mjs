import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildEyeGlobalDesk,EYE_GLOBAL_LENS_ORDER} from "../src/domain/eye-global-research.ts";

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
  const stale=build(context(baseNews,now-26*60000),market(),"stale");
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

test("Integrated customer UI puts global research before the crypto-specific tape",()=>{
  const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const page=read("src/components/charts/veto-eye-lite.tsx");
  const component=read("src/components/charts/veto-eye-global-research.tsx");
  const css=read("src/components/charts/veto-eye-global-research.css");
  const copy=read("src/lib/veto-eye-lite-copy.ts");
  assert.ok(page.indexOf("<VetoEyeGlobalResearch")>=0);
  assert.ok(page.indexOf("<VetoEyeGlobalResearch")<page.indexOf("<VetoEyeMarketBar"));
  assert.match(page,/Digital assets · venue observations/);
  assert.match(page,/Hyperliquid perpetuals only/);
  assert.match(component,/Multi-agent research architecture/);
  assert.match(component,/does not autonomously run LLM agents/);
  assert.match(component,/data-active=\{lane.id===selected.id\}/);
  assert.match(component,/onInspect\(item.id\)/);
  assert.match(component,/href="\/markets"/);
  assert.match(component,/href="\/helix-private"/);
  assert.match(component,/rel="noopener noreferrer"/);
  assert.match(css,/@media\(max-width:520px\)/);
  assert.match(copy,/multi-asset research/);
  assert.doesNotMatch(component,/placeOrder|sendOrder|privateKey|NOWPayments|StripeCheckout/);
});
