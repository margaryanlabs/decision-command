import assert from "node:assert/strict";
import test from "node:test";
import {parseForwardPublicSnapshot,forwardSampleFreshness,FORWARD_PUBLIC_MODELS} from "../src/domain/education/forward-paper-public.ts";

const BASE="2026-10-10T10:00:00.000Z";
const FIRST="2026-10-10T10:01:00.000Z";
const SECOND="2026-10-10T10:02:00.000Z";
function fixture(){
  return {
    schemaVersion:1,researchAuthority:"NOT_VALIDATED",tradingEnabled:false,
    dataAuthenticity:"UNVERIFIED_CANONICAL_FEATURE",
    protocol:"veto-research-forward-v1",runKey:"VETO_BTC_FORWARD_V1",
    status:"ACTIVE",symbol:"BTC",sourceClass:"VETO_FEATURE_SNAPSHOTS_UNVERIFIED",
    startingEquityUsd:1000,feeBps:10,slippageBps:5,maxDrawdownLimitPct:25,
    observationCount:2,precommittedAt:BASE,lastMarketTs:SECOND,lastReceivedAt:SECOND,
    models:FORWARD_PUBLIC_MODELS.map(strategy=>({
      strategy,cashUsd:1000,quantity:0,costBasisUsd:0,feesUsd:0,realizedPnlUsd:0,
      halted:false,equityCurve:[
        {time:FIRST,equityUsd:1000,drawdownPct:0,exposureUsd:0},
        {time:SECOND,equityUsd:1000,drawdownPct:0,exposureUsd:0},
      ],
    })),
  };
}
test("accepts only clearly unverified opt-in forward paper published model snapshots",()=>{
  const f=parseForwardPublicSnapshot(fixture());
  assert.equal(f.models.length,5);
  assert.equal(f.tradingEnabled,false);
  assert.equal(f.models[0].equityCurve.length,2);
});
test("hard rejects fake authority, live trade permission and unauthentic data",()=>{
  for(const patch of [
    {researchAuthority:"VALIDATED"},{tradingEnabled:true},{dataAuthenticity:"EXCHANGE_SIGNED"},
    {schemaVersion:2},{protocol:"SOME_PRODUCTION_BOT"},
    {sourceClass:"EXCHANGE_AUTHENTICATED"},{lastMarketTs:BASE},
  ])assert.throws(()=>parseForwardPublicSnapshot({...fixture(),...patch}));
});
test("requires one of every independently synchronized strategy, not duplicate/poisoned curves",()=>{
  let x=fixture();
  x.models[1].strategy=x.models[0].strategy;
  assert.throws(()=>parseForwardPublicSnapshot(x),/MODEL|SAMPLE/);
  x=fixture();
  x.models[2].equityCurve[1].time=FIRST;
  assert.throws(()=>parseForwardPublicSnapshot(x),/NON_MONOTONIC/);
  x=fixture();
  x.models[2].equityCurve[1].time="2026-10-10T10:02:05Z";
  assert.throws(()=>parseForwardPublicSnapshot(x),/NON_MONOTONIC/);
  x=fixture();
  x.models[3].equityCurve[0].equityUsd=-1;
  assert.throws(()=>parseForwardPublicSnapshot(x),/OBSERVATION/);
});
test("freshness is honest: old or future projections are never labelled live",()=>{
  const start=Date.parse(SECOND);
  assert.equal(forwardSampleFreshness(SECOND,start+60_000).fresh,true);
  assert.equal(forwardSampleFreshness(SECOND,start+200_000).fresh,false);
  assert.equal(forwardSampleFreshness(SECOND,start-10_000).fresh,false);
  assert.equal(forwardSampleFreshness("invalid",start).fresh,false);
});
