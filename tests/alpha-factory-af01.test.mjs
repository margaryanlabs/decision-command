import assert from "node:assert/strict";
import test from "node:test";
import { FACTORY_ASSETS, FACTORY_PROTOCOL, runFactoryAnalysis, runFactoryBatch, exportFactoryEvidence } from "../src/domain/alpha-factory-af01.ts";
const start=Date.UTC(2026,0,1);
function source(symbol="BTC",venue="Hyperliquid"){
  let price=30000;
  const rows=Array.from({length:480},(_,i)=>{
    price *= 1+Math.sin(i*.2)*.002+Math.cos(i*.6)*.003;
    return {time:start+(i+1)*3600000,close:price};
  });
  return {
    kind:"venue",venue,instrument:symbol,contract:"perpetual",interval:"1h",
    rows,label:venue+" "+symbol+" PUBLIC UNATTESTED",fetchedAt:Date.UTC(2026,0,21),
    firstClosedAt:rows[0].time,lastClosedAt:rows.at(-1).time,bars:rows.length,
  };
}
test("AF-01 runs preregistered discovery AND costed walkforward without trade authority",()=>{
  const result=runFactoryAnalysis("BTC",source());
  assert.equal(result.status,"RESEARCH_ONLY");
  assert.equal(result.discovery.protocolId,"VETO-DISCOVERY-ABS-RETURN-011-v1");
  assert.equal(result.discovery.validation,"NOT_STATISTICALLY_VALIDATED");
  assert.equal(result.discovery.canTrade,false);
  assert.equal(result.walkforward.verdict,"NOT_STATISTICALLY_VALIDATED");
  assert.equal(result.walkforward.feeBps,10);
  assert.ok(result.walkforward.folds.length>0);
});
test("source spoof, wrong symbol, synthetic, invalid fees and inconsistent bar counts fail closed",()=>{
  assert.throws(()=>runFactoryAnalysis("BTC",{...source(),kind:"synthetic"}),/INVALID_FACTORY/);
  assert.throws(()=>runFactoryAnalysis("ETH",source("BTC")) ,/INVALID_FACTORY/);
  assert.throws(()=>runFactoryAnalysis("BTC",{...source(),bars:479}),/INVALID_FACTORY/);
  assert.throws(()=>runFactoryAnalysis("BTC",source(),0),/INVALID_FACTORY/);
  assert.throws(()=>runFactoryAnalysis("BTC",source(),-10),/INVALID_FACTORY/);
  assert.throws(()=>runFactoryAnalysis("BTC",source(),101),/INVALID_FACTORY/);
});
test("batch runs exactly three distinct instruments even when one source fails",async()=>{
  const seen=[];
  const now=()=>Date.UTC(2026,0,21);
  const batch=await runFactoryBatch(async symbol=>{
    seen.push(symbol);
    if(symbol==="ETH")throw new Error("Public venue unavailable");
    return source(symbol);
  },"Hyperliquid",undefined,now);
  assert.deepEqual(seen,[...FACTORY_ASSETS]);
  assert.equal(batch.protocol,FACTORY_PROTOCOL);
  assert.equal(batch.runs.length,3);
  assert.equal(batch.runs[1].status,"SOURCE_UNAVAILABLE");
  assert.equal(batch.runs[0].status,"RESEARCH_ONLY");
  assert.equal(batch.canTrade,false);
  assert.equal(batch.canPromote,false);
  assert.equal(batch.autoScheduled,false);
});
test("cancelled research never forwards computed results",async()=>{
  const signal=new AbortController();signal.abort();
  const batch=await runFactoryBatch(async()=>{throw Error("should not fetch")},"Hyperliquid",signal.signal);
  assert.ok(batch.runs.every(r=>r.status==="SOURCE_UNAVAILABLE"&&r.reason==="CANCELLED"));
});
test("evidence export includes source candle rows and study values, but no authority or live orders",async()=>{
  const batch=await runFactoryBatch(async s=>source(s),"Hyperliquid",undefined,()=>Date.UTC(2026,0,21));
  const pkt=exportFactoryEvidence(batch);
  assert.equal(pkt.tradingEnabled,false);
  assert.equal(pkt.paperTradingConnected,false);
  assert.equal(pkt.promotionAuthorized,false);
  assert.equal(pkt.validatedAlpha,false);
  assert.equal(pkt.runs[0].observedSource.rows.length,480);
  assert.equal(pkt.runs[0].discovery.canTrade,false);
  assert.ok(pkt.runs[0].walkforward.folds.length>0);
  assert.throws(()=>exportFactoryEvidence({...batch,canTrade:true}),/INVALID_FACTORY_EXPORT/);
});
