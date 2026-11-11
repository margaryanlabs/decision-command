import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {decodeResearchCapture} from "../scripts/veto-strategy-research.mjs";
import {validateStrategies,VALIDATION_COST_PRESETS} from "../src/domain/veto-charts-v113-validation.ts";
import {createStrategyDatasetReceipt,buildStrategyResearchPassport,reviewStrategyResearchPromotion}
  from "../src/domain/veto-charts-strategy-passport.ts";
const raw=JSON.parse(readFileSync(new URL("./fixtures/strategy-registry/hyperliquid-eth-1h-20261111.json",import.meta.url)));
const bars=decodeResearchCapture(raw,"ETH"),asOf=raw.request.req.endTime;
const input={symbol:"ETH",interval:"1h",asOf,costs:VALIDATION_COST_PRESETS.base,includeDonchian:true};
const receipt=()=>createStrategyDatasetReceipt(bars,{source:"HYPERLIQUID_PUBLIC_INFO",symbol:"ETH",interval:"1h",asOf});
test("v1.1 withholds plausible receipts unless actual source can be recomputed",async()=>{
 const p=await buildStrategyResearchPassport(validateStrategies(bars,input),await receipt());
 assert.equal(p.version,"charts-strategy-passport/1.1");
 assert.equal(p.state,"WITHHELD");assert.equal(p.reason,"SOURCE_RECOMPUTATION_REQUIRED");
});
test("a valid-looking SHA and same-length foreign history cannot replace the dataset",async()=>{
 const report=validateStrategies(bars,input),r=await receipt();
 assert.equal((await buildStrategyResearchPassport(report,{...r,sha256:"0".repeat(64)},{candles:bars})).reason,"DATASET_HASH_MISMATCH");
 const foreign=structuredClone(bars);foreign[100].volume+=1;
 assert.equal((await buildStrategyResearchPassport(report,r,{candles:foreign})).reason,"DATASET_HASH_MISMATCH");
 const foreignReceipt=await createStrategyDatasetReceipt(foreign,{source:r.source,symbol:r.symbol,interval:r.interval,asOf:r.asOf});
 // Even a new legitimate hash cannot justify results from the old price path.
 foreign[300].close*=.99;foreign[300].low=Math.min(foreign[300].low,foreign[300].close);
 assert.equal((await buildStrategyResearchPassport(report,foreignReceipt,{candles:foreign})).state,"WITHHELD");
});
test("fabricated metrics, risk, costs and score claims fail even with consistent counts",async()=>{
 const r=await receipt();
 for(const corrupt of [
  x=>{x.results.find(r=>r.strategy==="DONCHIAN_20").profitFactor=999;},
  x=>{x.results.find(r=>r.strategy==="DONCHIAN_20").worstFoldPct=99;},
  x=>{x.results.find(r=>r.strategy==="BUY_HOLD").folds[0].returnPct=-90;},
  x=>{x.minTradesToConsider=0;},x=>{x.costs={...x.costs,feeBps:0};},
  x=>{x.maxDrawdownHaltPct=80;},x=>{x.eligibleForLive=true;},
  x=>{x.usesRealFunding=true;},x=>{x.aiScore=1;},
 ]){
  const report=validateStrategies(bars,input);corrupt(report);
  const p=await buildStrategyResearchPassport(report,r,{candles:bars});
  assert.equal(p.state,"WITHHELD");assert.equal(p.results,null);
 }
});
test("observed funding must be supplied and reproduce the report rather than only its count",async()=>{
 // SYNTHETIC funding rates for UNIT consistency only; not performance evidence.
 const closed=bars.filter(b=>b.closeTime<asOf),first=Math.max(200,Math.floor(closed.length*.5));
 const start=closed[first].openTime+3_600_000,end=Math.floor(closed.at(-1).closeTime/3_600_000)*3_600_000;
 const funding={mode:"OBSERVED_RATES",rates:Array.from({length:(end-start)/3_600_000+1},(_,i)=>({time:start+i*3_600_000,rate:.0001}))};
 const report=validateStrategies(bars,{...input,funding}),r=await receipt();
 assert.equal(report.status,"RESEARCH_ONLY");
 assert.equal((await buildStrategyResearchPassport(report,r,{candles:bars})).state,"WITHHELD");
 assert.equal((await buildStrategyResearchPassport(report,r,{candles:bars,funding})).state,"HISTORICAL_DESCRIPTIVE");
 const altered={...funding,rates:funding.rates.map(x=>({...x,rate:0}))};
 assert.equal((await buildStrategyResearchPassport(report,r,{candles:bars,funding:altered})).state,"WITHHELD");
});
test("neither favorable evidence, empty blockers nor a caller-forged state grants promotion",async()=>{
 const p=await buildStrategyResearchPassport(validateStrategies(bars,input),await receipt(),{candles:bars});
 assert.ok(p.results.netUsd>0);
 for(const state of [p,{...p,blockers:[],state:"QUALIFIED",aiScore:1,authorizesTrade:true}])
  for(const target of ["OOS_VALIDATED","SHADOW","FORWARD_PAPER","QUALIFIED"]){
   const gate=reviewStrategyResearchPromotion(state,target);
   assert.equal(gate.allowed,false);assert.equal(gate.authorizesTrade,false);
  }
});
