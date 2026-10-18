import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  advanceDiscoveryCase, advanceDiscoveryStudy, enrollDiscoveryCase,
  discoveryStudySummary, parseDiscoveryStudy, FORWARD_DISCOVERY_PROTOCOL,
  FORWARD_OUTCOME_WINDOW_MS, FORWARD_REENROLL_MS,
} from "../src/domain/discovery-forward-study.ts";

const NOW=Date.parse("2026-10-18T13:00:00Z");
const market=(symbol="BTC",price=100,observedAt=NOW)=>({
  symbol,price,change24h:12,volume24h:40_000_000,openInterest:10_000_000,
  fundingRate:.0003,volatilityScore:0,liquidityScore:0,momentumScore:0,
  smartMoneyScore:0,opportunityScore:0,
  provenance:{source:"HYPERLIQUID",observed:["price","change24h","volume24h","openInterest","fundingRate"],
    derived:[],observedAt,priceObservedAt:observedAt},
});
const observed=(pattern="PRICE_DISLOCATION",symbol="BTC")=>({
  id:"veto-cross-section-observation-v1:"+symbol+":"+pattern,
  symbol,pattern,observedAt:NOW,contextAgeMs:0,robustDeviation:5,
  marketValue:12,peerMedian:1,price:100,change24h:12,fundingRate:.0003,
  volume24h:40_000_000,openInterest:10_000_000,turnover:4,
  source:"HYPERLIQUID",modelVersion:"veto-cross-section-observation-v1",researchOnly:true,
});
const scan=(...items)=>({
  status:"OBSERVING",evaluatedAt:NOW,requested:30,verified:20,
  eligible:20,unsupportedOrUntrusted:10,source:"HYPERLIQUID",
  modelVersion:"veto-cross-section-observation-v1",observations:items,
});

test("price divergence pre-registers frozen reversion rule; cannot claim instant P&L",()=>{
 const item=enrollDiscoveryCase(observed(),market(),NOW,"POLLING");
 assert.ok(item);
 assert.equal(item.status,"PENDING");
 assert.equal(item.direction,"DOWN");
 assert.equal(item.thesis,"REVERSION");
 assert.equal(item.protocol,FORWARD_DISCOVERY_PROTOCOL);
 assert.equal(item.targetAt-NOW,15*60_000);
 assert.equal(item.thresholdPct,.25);
 assert.equal(item.futurePrice,null);
 assert.equal(item.measuredAt,null);
 const early=advanceDiscoveryCase(item,market("BTC",90,NOW+2*60_000),"LIVE",NOW+2*60_000);
 assert.equal(early,item);
});

test("accept only an actually later, fresh quote inside frozen target window",()=>{
 const item=enrollDiscoveryCase(observed(),market(),NOW,"LIVE");
 assert.ok(item);
 const at=item.targetAt+10_000;
 const pass=advanceDiscoveryCase(item,market("BTC",99,at),"POLLING",at);
 assert.equal(pass.status,"SUPPORTED");
 assert.ok(pass.hypothesisMovePct>.25);
 assert.ok(Math.abs(pass.observedReturnPct+1)<1e-8);
 assert.equal(pass.measuredAt,at);
 assert.equal(advanceDiscoveryCase(pass,market("BTC",105,at+10_000),"LIVE",at+10_000),pass);
 const fail=advanceDiscoveryCase(item,market("BTC",102,at),"POLLING",at);
 assert.equal(fail.status,"NOT_SUPPORTED");
 assert.ok(fail.hypothesisMovePct<0);
 assert.equal(advanceDiscoveryCase(item,market("BTC",99,item.entryQuoteAt),"POLLING",at).status,"PENDING");
 assert.equal(advanceDiscoveryCase(item,market("BTC",99,at-200_000),"POLLING",at).status,"PENDING");
});

test("unknown future market price after exact window is marked missing, never retroactive success",()=>{
 const item=enrollDiscoveryCase(observed(),market(),NOW,"LIVE");
 assert.ok(item);
 const late=item.targetAt+FORWARD_OUTCOME_WINDOW_MS+1;
 const observedLate=advanceDiscoveryCase(item,market("BTC",80,late),"LIVE",late);
 assert.equal(observedLate.status,"MISSING_FUTURE_QUOTE");
 assert.equal(observedLate.futurePrice,null);
 assert.equal(observedLate.observedReturnPct,null);
 assert.equal(advanceDiscoveryCase(item,undefined,"OFFLINE",late).status,"MISSING_FUTURE_QUOTE");
});

test("funding vs high-turnover hypotheses have distinct frozen non-trading semantics",()=>{
 const funding=enrollDiscoveryCase(observed("FUNDING_PRESSURE"),market(),NOW,"LIVE");
 assert.ok(funding);
 assert.equal(funding.direction,"DOWN");
 assert.equal(funding.targetAt-NOW,60*60_000);
 assert.equal(funding.thresholdPct,.25);
 const turnover=enrollDiscoveryCase(observed("HIGH_TURNOVER"),market(),NOW,"LIVE");
 assert.ok(turnover);
 assert.equal(turnover.direction,"ABSOLUTE");
 assert.equal(turnover.thresholdPct,.75);
 const at=turnover.targetAt+12_000;
 const result=advanceDiscoveryCase(turnover,market("BTC",99.4,at),"LIVE",at);
 assert.equal(result.status,"NOT_SUPPORTED");
 assert.ok(result.hypothesisMovePct<.75);
});

test("no fabricated registrations on missing source, mismatched symbols or inconsistent price",()=>{
 assert.equal(enrollDiscoveryCase(observed(),market(),NOW,"DEGRADED"),null);
 assert.equal(enrollDiscoveryCase(observed(),market("ETH"),NOW,"LIVE"),null);
 assert.equal(enrollDiscoveryCase(observed(),market("BTC",120),NOW,"LIVE"),null);
 assert.equal(enrollDiscoveryCase(observed(),market("BTC",100,NOW-60_000),NOW,"LIVE"),null);
 assert.equal(enrollDiscoveryCase({...observed(),observedAt:NOW+10_000},market(),NOW,"LIVE"),null);
 assert.equal(enrollDiscoveryCase({...observed(),researchOnly:false},market(),NOW,"LIVE"),null);
});

test("study only registers after opt-in, deduplicates and preserves unflattering cases",()=>{
 const obs=observed();
 assert.deepEqual(advanceDiscoveryStudy([],scan(obs),[market()],"LIVE",NOW,false),[]);
 const fresh=advanceDiscoveryStudy([],scan(obs),[market()],"LIVE",NOW,true);
 assert.equal(fresh.length,1);
 const again=advanceDiscoveryStudy(fresh,{...scan(obs),evaluatedAt:NOW+1000},[market("BTC",100,NOW+1000)],"LIVE",NOW+1000,true);
 assert.equal(again.length,1);
 const late=NOW+FORWARD_REENROLL_MS+1000;
 const res=advanceDiscoveryStudy(fresh,{...scan(obs),evaluatedAt:late},[market("BTC",100,late)],"LIVE",late,true);
 assert.equal(res.length,1); // old case is over 2 min beyond target -> missing; new anomaly's observation is stale
 assert.equal(res[0].status,"MISSING_FUTURE_QUOTE");
 const counts=discoveryStudySummary([res[0],{
   ...fresh[0],id:"other",status:"NOT_SUPPORTED",measuredAt:NOW+15*60_000,
   futurePrice:101,observedReturnPct:1,hypothesisMovePct:-1,
 }]);
 assert.equal(counts.missing,1);
 assert.equal(counts.notSupported,1);
});

test("parsing local experimental records never promotes tampered outcomes to validated proof",()=>{
 const item=enrollDiscoveryCase(observed(),market(),NOW,"LIVE");
 assert.ok(item);
 assert.deepEqual(parseDiscoveryStudy([item],NOW+1_000),[item]);
 assert.deepEqual(parseDiscoveryStudy([{...item,protocol:"faked"}],NOW+1_000),[]);
 assert.deepEqual(parseDiscoveryStudy([{...item,registeredAt:NOW+2_000}],NOW+1_000),[]);
 assert.deepEqual(parseDiscoveryStudy([{...item,targetAt:item.targetAt+1000}],NOW+1_000),[]);
 assert.deepEqual(parseDiscoveryStudy([{...item,status:"SUPPORTED",futurePrice:100,measuredAt:item.targetAt,
   observedReturnPct:20,hypothesisMovePct:20}],NOW+60*60_000),[]);
 assert.equal(parseDiscoveryStudy([item,item],NOW+1_000).length,1);
});

test("discovery UI is explicitly LOCAL and avoids claims of order execution or server validation",()=>{
 const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
 const panel=read("src/components/public/discovery-prospective-panel.tsx");
 const parent=read("src/components/public/live-discovery-panel.tsx");
 const hook=read("src/hooks/use-discovery-prospective-study.ts");
 assert.match(parent,/<DiscoveryProspectivePanel scan={scan} markets={markets}/);
 assert.match(panel,/BROWSER_LOCAL_UNATTESTED_RESEARCH_ONLY/);
 assert.match(panel,/START LOCAL STUDY/);
 assert.match(panel,/MISSING_FUTURE_QUOTE/);
 assert.match(hook,/window.localStorage/);
 assert.doesNotMatch(panel,/guaranteedAlpha|executeTrade|placeOrder|netPortfolioPnl/);
});
