import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
  parseVetoPublicChainEvidence,deriveVetoDecisionChain,DECISION_CHAIN_MAX_AGE_MS,
} from "../src/domain/veto-decision-evidence-chain.ts";

const t=1_800_000_000_000;
const market={coin:"BTC",base:"BTC",quote:"USD",kind:"perp",venue:"Hyperliquid",label:"Bitcoin"};
const chart={
  state:"LIVE",reason:"READY",lastCloseTime:t-3_600_000,latestClose:100,
  direction:"UP",changePct:1,observedBars:100,
  nearest:{direction:"ABOVE",trigger:105,phase:"APPROACHING",watchable:true},
  followable:null,alternatives:[],
};
const aligned={kind:"BUY_ALIGNED",reason:"OBSERVED_FLOW_AND_RESTING_DEPTH",tradeShare:.8,bookShare:.73};
const divergence={...aligned,kind:"DIVERGENT"};
const source=(symbol="BTC",now=t)=>({
  kind:"VETO_PUBLIC_PIPELINE_HEALTH_V1",source:"PUBLIC_VETO_DATA_HEALTH_LATEST",
  status:"CURRENT",checkedAt:new Date(now-100).toISOString(),
  authorizesTrade:false,liveExchangeQuoteVerified:false,
  assets:[{symbol,diagnosis:"CURRENT",authorizesTrade:false,
    stages:Object.fromEntries(["orderbook","features","market","decision"].map(s=>
      [s,{status:"LIVE",evidenceAgeMs:500,projectionAgeMs:100,observedAt:new Date(now-500).toISOString()}]))}],
});
const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");

test("V56 public source is exact-symbol, immutable read-only health with bounded time",()=>{
  const receipt=parseVetoPublicChainEvidence(source(),"BTC",t);
  assert.equal(receipt?.status,"CURRENT");
  assert.equal(receipt?.observedStages,4);
  assert.equal(parseVetoPublicChainEvidence(source("ETH"),"BTC",t),null);
  assert.equal(parseVetoPublicChainEvidence({...source(),authorizesTrade:true},"BTC",t),null);
  assert.equal(parseVetoPublicChainEvidence({...source(),liveExchangeQuoteVerified:true},"BTC",t),null);
  assert.equal(parseVetoPublicChainEvidence(source("BTC",t-DECISION_CHAIN_MAX_AGE_MS-500),"BTC",t),null);
  assert.equal(parseVetoPublicChainEvidence(source("BTC",t+5_000),"BTC",t),null);
  assert.equal(parseVetoPublicChainEvidence(source(),"@0",t),null);
  assert.equal(parseVetoPublicChainEvidence(source(),"PURR/USDC",t),null);
  assert.equal(parseVetoPublicChainEvidence({},"BTC",t),null);
});
test("V56 missing, partial or contradictory processing stages cannot become CURRENT",()=>{
  const s=source();
  s.assets[0].stages.decision.status="DEGRADED";
  assert.equal(parseVetoPublicChainEvidence(s,"BTC",t),null,"fake global CURRENT rejected");
  s.status="PARTIAL";s.assets[0].diagnosis="DECISION_NOT_CURRENT";
  assert.equal(parseVetoPublicChainEvidence(s,"BTC",t)?.status,"PARTIAL");
  const e=source();delete e.assets[0].stages.market;
  assert.equal(parseVetoPublicChainEvidence(e,"BTC",t),null);
  const old=source();old.assets[0].stages.features.projectionAgeMs=40_000;
  assert.equal(parseVetoPublicChainEvidence(old,"BTC",t),null);
});
test("V56 chain never confuses parallel pipeline health with trading authority",()=>{
  const receipt=parseVetoPublicChainEvidence(source(),"BTC",t);
  const current=deriveVetoDecisionChain({market,chart,pulse:aligned,pipeline:receipt,replaying:false});
  assert.equal(current.state,"OBSERVED");
  assert.equal(current.sourceCount,3);
  assert.equal(current.tradingAuthorized,false);
  assert.deepEqual(current.boundary,{direction:"ABOVE",price:105,phase:"APPROACHING"});
  assert.equal(deriveVetoDecisionChain({market,chart,pulse:divergence,pipeline:receipt,replaying:false}).state,"CONFLICT");
  assert.equal(deriveVetoDecisionChain({market,chart,pulse:aligned,pipeline:null,replaying:false}).sourceCount,2);
  assert.equal(deriveVetoDecisionChain({market,chart,pulse:aligned,pipeline:receipt,replaying:true}).state,"WITHHELD");
  assert.equal(deriveVetoDecisionChain({market:{...market,coin:"@0",kind:"spot"},chart,pulse:aligned,pipeline:receipt,replaying:false}).state,"WITHHELD");
  assert.equal(deriveVetoDecisionChain({market,chart:{...chart,state:"HISTORICAL"},pulse:aligned,pipeline:receipt,replaying:false}).state,"WITHHELD");
  assert.equal(deriveVetoDecisionChain({market,chart,pulse:{kind:"UNAVAILABLE"},pipeline:receipt,replaying:false}).state,"WITHHELD");
});
test("V56 public transport is GET, same-origin, opt-in, response MIME-checked and teardown-safe",()=>{
  const s=file("src/components/charts/veto-decision-evidence-chain.tsx");
  const rail=file("src/components/charts/veto-live-market-strip.tsx");
  const exp=file("src/components/charts/veto-charts-experience.tsx");
  assert.match(s,/fetch\("\/api\/veto-public-pipeline-health\?symbol="/);
  assert.match(s,/method:"GET"/);
  assert.match(s,/credentials:"omit"/);
  assert.match(s,/contentType\.toLowerCase\(\)\.includes\("application\/json"\)/);
  assert.match(s,/controller\?\.abort\(\)/);
  assert.match(s,/document\.visibilityState==="hidden"/);
  assert.match(rail,/<VetoDecisionEvidenceChain/);
  assert.match(exp,/chart=\{marketRead\}/);
  assert.match(exp,/market=\{resolveVerifiedSelectedMarket/);
  assert.doesNotMatch(s,/placeOrder|submitOrder|executeTrade|setPosition|sendOrder/i);
});
