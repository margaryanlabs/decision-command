import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {buildV59MarketMap} from "../src/domain/veto-charts-v59-market-map.ts";

const TIME=1_800_000_000_000,STEP=14_400_000;
const rows=Array.from({length:200},(_,i)=>({closeTime:TIME-(199-i)*STEP}));
const time=i=>rows[i].closeTime;
const slice="BTC:4h:exact-candle-revision";
const clarity=(patch={})=>({
 state:"CURRENT_CLOSED_BAR",support:{id:"s",price:95},resistance:{id:"r",price:105},
 close:100,lastCloseTime:TIME,nextCondition:null,...patch,
});
const swing=(kind,index,label,price)=>({
 kind,index,label,price,time:time(index),confirmedAtIndex:index+3,
});
const structure=(patch={})=>({
 status:"READY",
 swings:[swing("high",176,"HH",107),swing("low",180,"HL",94)],
 events:[],trendlines:[],latestSwingState:"HH / HL",...patch,
});
const object=(id,kind,price,patch={})=>({
 id,kind,symbol:"BTC",interval:"4h",source:"Hyperliquid/candleSnapshot",
 asOf:TIME+1,confirmedAt:time(183),price,
 state:"ACTIVE",anchors:[{time:time(180),price,index:180,confirmedAt:time(183)}],
 candleRefs:[time(180),time(181),time(182),time(183)],
 ...patch,
});
const support=object("s","support_zone",95),resistance=object("r","resistance_zone",105);
const scenario=(id,direction,trigger,evidenceObjectId,opposingEvidenceObjectId)=>({
 id,category:"PRIMARY",direction,trigger,
 confirmation:"TWO_FUTURE_CONSECUTIVE_CLOSES",
 invalidation:direction==="ABOVE"?95:105,
 horizonBars:12,createdAt:TIME+1,source:"RECONSTRUCTED_CANDLE_SLICE",
 algorithmVersion:"veto-conditional-scenarios/10.1",state:"CONDITIONAL",
 evidenceObjectId,opposingEvidenceObjectId,
 contextKey:slice,historicalOutcome:null,
});
const up=scenario("up","ABOVE",105,"r","s");
const down=scenario("down","BELOW",95,"s","r");
const build=(patch={})=>buildV59MarketMap({
 clarity:clarity(),structure:structure(),scenarios:[up,down],
 objects:[support,resistance],rows,symbol:"BTC",interval:"4h",
 sliceKey:slice,...patch,
});
test("V59 shows confirmed HH and HL only when 3 right-hand bars exist",()=>{
 const result=build();
 assert.equal(result.reason,"READY");
 assert.equal(result.high?.label,"HH");
 assert.equal(result.low?.label,"HL");
 assert.equal(result.low?.confirmedTime,time(183));
 assert.equal(result.above?.price,105);
 assert.equal(result.below?.price,95);
 assert.equal(result.above?.opposingPrice,95);
 assert.equal(result.below?.opposingPrice,105);
 assert.equal(result.above?.sourceObjectId,"r");
});
test("V59 never projects unconfirmed future swing as established",()=>{
 const s=structure({swings:[swing("high",197,"HH",121),swing("low",198,"HL",99)]});
 const result=build({structure:s,scenarios:[],objects:[]});
 assert.equal(result.high,null);assert.equal(result.low,null);
 assert.equal(result.reason,"INSUFFICIENT_STRUCTURE");
});
test("V59 rejects scenario crossing revisions, missing source, wrong direction and unconfirmed close",()=>{
 const foreign={...up,contextKey:"ETH:1h"};
 const mismatch={...up,id:"wrong",trigger:106};
 const premature={...up,id:"premature",confirmation:"UNAVAILABLE"};
 const stale={...up,id:"stale",createdAt:TIME-STEP};
 const result=build({scenarios:[foreign,mismatch,premature,stale,down]});
 assert.equal(result.above,null);
 assert.equal(result.below?.id,"down");
 assert.equal(build({scenarios:[up],objects:[support]}).above,null);
 assert.equal(build({scenarios:[up],objects:[support,
    {...resistance,symbol:"ETH"}]}).above,null);
 assert.equal(build({scenarios:[up],objects:[support,
    {...resistance,asOf:TIME-STEP}]}).above,null);
});
test("V59 represents BOS and candidate SHIFT only when event matches real candle plus registry",()=>{
 const e={kind:"BOS_UP",index:180,time:time(180),close:110,
   brokenPivot:{index:176,time:time(176),price:108},availableBars:181};
 const o=object("bos","structure_event",110,{confirmedAt:time(180),state:"CONFIRMED"});
 const result=build({structure:structure({events:[e]}),objects:[support,resistance,o]});
 assert.deepEqual(result.event,{label:"BOS",direction:"UP",
  time:time(180),price:110,evidenceId:"bos"});
 const candidate=build({structure:structure({events:[{...e,kind:"SHIFT_CANDIDATE_DOWN"}]}),
  objects:[support,resistance,{...o,state:"CANDIDATE"}]});
 assert.equal(candidate.event?.label,"SHIFT?");
 const unsafe=build({structure:structure({events:[{...e,time:TIME+STEP}]}),
  objects:[support,resistance,o]});
 assert.equal(unsafe.event,null);
});
test("V59 withholds both scenarios on missing or historical-source mismatch",()=>{
 assert.equal(build({clarity:clarity({state:"WITHHELD"})}).reason,"SOURCE_UNVERIFIED");
 assert.equal(build({rows:rows.slice(0,-1)}).reason,"SOURCE_UNVERIFIED");
 assert.equal(build({structure:structure({status:"STALE"})}).reason,"SOURCE_UNVERIFIED");
 assert.equal(build({clarity:clarity({state:"HISTORICAL_RECONSTRUCTION"})}).state,
   "HISTORICAL_RECONSTRUCTION");
});
test("V59 UI is opt-in and never adds chart overlay or trade execution",()=>{
 const path=new URL("../src/components/charts/veto-charts-v58-clarity.tsx",import.meta.url);
 const outer=readFileSync(path,"utf8");
 const inner=readFileSync(new URL("../src/components/charts/veto-charts-v59-market-map.tsx",import.meta.url),"utf8");
 const source=readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx",import.meta.url),"utf8");
 assert.match(outer,/<details[^>]*className="v58-clarity-guide">/);
 assert.match(outer,/onScenario=\{\(id\)=>\{closeHelp\(\);onCondition\(id\)\}\}/);
 assert.match(outer,/<VetoChartsV59MarketMap/);
 assert.match(source,/buildV59MarketMap\(/);
 assert.match(inner,/data-v59-condition/);
 assert.match(inner,/data-v59-pivot/);
 assert.doesNotMatch(inner,/placeOrder|executeTrade|submitOrder|predictTarget|stopLoss/);
});
