import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {evaluateHelixResearch,HELIX_PROTOCOL} from "../src/domain/veto-helix-research.ts";
import {HELIX_VENUES,HELIX_BOT_CATALOG,HELIX_MEMBERSHIP_PROPOSAL,
  helixVenuePreflight} from "../src/domain/veto-helix-catalog.ts";

const D=86_400_000,H=14_400_000;
function frame(direction="up") {
  const start=D*20_000;
  const daily=Array.from({length:205},(_,i)=>{
    const close=direction==="up"?150+i*.8:340-i*.8;
    return {openTime:start+i*D,open:close-.1,high:close+1.6,
      low:close-1.6,close,volume:2000};
  });
  const dayEnd=start+205*D;
  const fourHour=Array.from({length:70},(_,i)=>{
    const close=direction==="up"?300+i*.4:180-i*.35;
    return {openTime:dayEnd+(i-69)*H,open:close+.1,high:close+1.8,
      low:close-1.8,close,volume:1200};
  });
  const last=fourHour.at(-1);
  last.close=direction==="up"?340:135;
  last.open=direction==="up"?327:154;
  last.high=Math.max(last.open,last.close)+1.8;
  last.low=Math.min(last.open,last.close)-1.8;
  last.volume=2500;
  const asOf=dayEnd+H+30_000,price=last.close;
  return {
    symbol:"BTC",instrument:"PERPETUAL",daily,fourHour,asOf,
    observedAt:asOf-2_000,
    book:{observedAt:asOf-2_000,bid:price-.02,ask:price+.02,depthUsd:1_000_000},
    costs:{feeBpsPerSide:5,adverseSlippageBpsPerSide:2,fundingBpsNextInterval:1},
    equityUsd:10_000,
  };
}
test("HELIX can describe a long candidate but can never authorize an order",()=>{
  const result=evaluateHelixResearch(frame("up"));
  assert.equal(result.state,"CANDIDATE_LONG");
  assert.equal(result.side,"LONG");
  assert.equal(result.paperAuthorized,false);
  assert.equal(result.liveAuthorized,false);
  assert.equal(result.validatedProfitability,false);
  assert.equal(result.riskBudgetUsd,25);
  assert.ok(result.maximumNotionalUsd>0);
  assert.ok(result.maximumNotionalUsd<=2500);
  assert.ok(result.invalidation<result.entryReference);
});
test("HELIX can research a short only in perpetual mode",()=>{
  const s=frame("down");
  const short=evaluateHelixResearch(s);
  assert.equal(short.state,"CANDIDATE_SHORT");
  assert.equal(short.side,"SHORT");
  assert.ok(short.invalidation>short.entryReference);
  const spot=evaluateHelixResearch({...s,instrument:"SPOT"});
  assert.equal(spot.state,"WAIT");
  assert.equal(spot.reason,"SPOT_SHORT_NOT_ALLOWED");
});
test("HELIX refuses missing, forming and gapped candles",()=>{
  const sample=frame();
  assert.equal(evaluateHelixResearch({...sample,daily:sample.daily.slice(-20)}).state,"WITHHELD");
  const future=frame();
  future.fourHour.at(-1).openTime+=H;
  assert.equal(evaluateHelixResearch(future).reason,"MISSING_OR_INVALID_CLOSED_CANDLES");
  const gap=frame();
  gap.daily[50].openTime+=D;
  assert.equal(evaluateHelixResearch(gap).state,"WITHHELD");
});
test("HELIX refuses stale quotes and unreliable source clocks",()=>{
  const sample=frame();
  assert.equal(evaluateHelixResearch({...sample,observedAt:sample.asOf-400_000}).reason,"UNTRUSTED_SOURCE");
  assert.equal(evaluateHelixResearch({...sample,book:{...sample.book,observedAt:sample.asOf-120_000}}).reason,"BOOK_INSUFFICIENT_OR_STALE");
  assert.equal(evaluateHelixResearch({...sample,book:{...sample.book,depthUsd:0}}).reason,"BOOK_INSUFFICIENT_OR_STALE");
});
test("HELIX blocks funding unknown, excessive funding and unviable costs",()=>{
  const sample=frame();
  assert.equal(evaluateHelixResearch({...sample,costs:{...sample.costs,fundingBpsNextInterval:null}}).reason,"FUNDING_UNKNOWN");
  assert.equal(evaluateHelixResearch({...sample,costs:{...sample.costs,fundingBpsNextInterval:50}}).reason,"FUNDING_STRESS");
  assert.equal(evaluateHelixResearch({...sample,costs:{...sample.costs,feeBpsPerSide:25}}).reason,"EXECUTION_COST_TOO_HIGH");
});
test("HELIX stays entirely research-only even in fully specified normal evidence",()=>{
  for(const side of ["up","down"]){
    const verdict=evaluateHelixResearch(frame(side));
    assert.equal(verdict.paperAuthorized,false);
    assert.equal(verdict.liveAuthorized,false);
    assert.equal(verdict.validatedProfitability,false);
  }
});
test("HELIX seats are not sold and live venue connectors cannot be enabled by UI",()=>{
  assert.equal(HELIX_MEMBERSHIP_PROPOSAL.checkoutEnabled,false);
  assert.equal(HELIX_MEMBERSHIP_PROPOSAL.realTradingEnabled,false);
  assert.equal(HELIX_MEMBERSHIP_PROPOSAL.paymentProviderIntegrated,false);
  assert.equal(HELIX_MEMBERSHIP_PROPOSAL.uniqueFirstYearMemberCap,500);
  assert.equal(HELIX_BOT_CATALOG.filter(b=>b.category==="HELIX_PRIVATE").length,1);
  assert.ok(HELIX_BOT_CATALOG.every(b=>!b.activeAsHelix&&!b.verifiedAlpha));
  assert.equal(HELIX_VENUES.length,4);
  for(const venue of HELIX_VENUES){
    assert.equal(venue.liveExecutionVerified,false);
    for(const mode of ["PAPER","LIVE"]){
      const state=helixVenuePreflight(venue.id,mode);
      assert.equal(state.ordersAllowed,false);
      assert.equal(state.apiKeysAcceptedInBrowser,false);
    }
  }
});
test("HELIX CSS avoids off-brand purple and account does not replace Paper Bot",()=>{
  const css=readFileSync("src/components/charts/veto-helix-collection.css","utf8");
  assert.doesNotMatch(css,/#(?:a855f7|8b5cf6|7c3aed|9333ea|6d28d9)/i);
  const account=readFileSync("src/components/charts/veto-charts-account.tsx","utf8");
  assert.match(account,/<VetoHelixCollection /);
  assert.match(account,/<VetoAutoPaperLive /);
  assert.match(account,/onExchange=\{\(\)=>setTab\("exchange"\)\}/);
  const component=readFileSync("src/components/charts/veto-helix-collection.tsx","utf8");
  assert.match(component,/No independently validated returns|Доходность не подтверждена/);
  assert.doesNotMatch(component,/executeOrder|placeOrder|apiKey|secretKey/);
});
