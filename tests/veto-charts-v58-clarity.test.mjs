import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {buildV58ChartClarity} from "../src/domain/veto-charts-v58-clarity.ts";

const TIME=1_800_000_000_000;
const now=(over={})=>({
  state:"LIVE",reason:"READY",lastCloseTime:TIME,latestClose:100,
  direction:"RANGE",changePct:0,observedBars:200,
  nearest:null,followable:null,alternatives:[],...over,
});
const object=(kind,price,over={})=>({
  id:"BTC:4h:"+kind+":"+price,kind,
  symbol:"BTC",interval:"4h",source:"Hyperliquid/candleSnapshot",
  asOf:TIME+1,confirmedAt:TIME-14_400_000,
  algorithmVersion:"veto-chart-objects/10.1",algorithm:"confirmed_pivots/wing3",
  parameters:{wing:3},
  anchors:[{time:TIME-43_200_000,price,index:180,confirmedAt:TIME-14_400_000}],
  candleRefs:[TIME-43_200_000],
  state:"ACTIVE",validity:"CURRENT_CLOSED_CANDLE_SLICE",invalidation:"RECOMPUTE_AT_NEXT_CLOSED_BAR",
  evidenceRefs:[],label:kind,side:kind==="support_zone"?"support":"resistance",
  price,endTime:TIME,endPrice:price,band:null,legacyRef:"",
  priority:{score:75,recency:1,confirmations:2,structural:1,proximity:1,quality:1},
  ...over,
});
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("V58 chooses nearest real support BELOW and resistance ABOVE last verified closed price",()=>{
 const objects=[object("support_zone",88),object("support_zone",97),
  object("resistance_zone",106),object("resistance_zone",117)];
 const c=buildV58ChartClarity(now(),objects,"BTC","4h");
 assert.equal(c.state,"CURRENT_CLOSED_BAR");
 assert.equal(c.support?.price,97);
 assert.equal(c.resistance?.price,106);
 assert.equal(c.close,100);
 assert.equal(c.lastCloseTime,TIME);
});
test("V58 refuses stale, foreign, future-confirmed and broken levels",()=>{
 const excluded=[
  object("support_zone",99,{symbol:"ETH"}),
  object("support_zone",98,{interval:"1h"}),
  object("support_zone",96,{asOf:TIME-1}),
  object("support_zone",95,{confirmedAt:TIME+86_400_000}),
  object("support_zone",94,{state:"BROKEN"}),
  object("support_zone",93,{anchors:[]}),
  object("resistance_zone",101,{candleRefs:[TIME+86_400_000]}),
  object("resistance_zone",102,{source:"OtherExchange"}),
 ];
 const c=buildV58ChartClarity(now(),excluded,"BTC","4h");
 assert.equal(c.support,null);
 assert.equal(c.resistance,null);
 assert.equal(buildV58ChartClarity(now({state:"WITHHELD"}),[object("support_zone",99)],"BTC","4h").support,null);
 assert.equal(buildV58ChartClarity(now({latestClose:null}),[object("support_zone",99)],"BTC","4h").close,null);
});
test("V58 scenario is only same-slice two-future-close conditional, never a trade target",()=>{
 const base=object("support_zone",95);
 const scenario={id:"s1",direction:"BELOW",trigger:95,sourceObjectId:base.id,
  scenario:{id:"s1",state:"CONDITIONAL",contextKey:"BTC:4h:revision",
    confirmation:"TWO_FUTURE_CONSECUTIVE_CLOSES"}};
 const c=buildV58ChartClarity(now({nearest:scenario}),[base],"BTC","4h");
 assert.deepEqual(c.nextCondition,{
  id:"s1",direction:"BELOW",price:95,sourceObjectId:base.id,
  confirmation:"TWO_FUTURE_CONSECUTIVE_CLOSES",
 });
 assert.equal(buildV58ChartClarity(now({nearest:{...scenario,sourceObjectId:"foreign"}}),
   [base],"BTC","4h").nextCondition,null);
 assert.equal(buildV58ChartClarity(now({nearest:{...scenario,
   scenario:{...scenario.scenario,confirmation:"UNAVAILABLE"}}}),
   [base],"BTC","4h").nextCondition,null);
 assert.equal(buildV58ChartClarity(now({state:"HISTORICAL",nearest:scenario}),
   [base],"BTC","4h").state,"HISTORICAL_RECONSTRUCTION");
});
test("V58 leaves the proven chart semantics intact and explains actual symbols",()=>{
 const canvas=read("src/components/charts/veto-charts-canvas.tsx");
 const exp=read("src/components/charts/veto-charts-experience.tsx");
 const view=read("src/components/charts/veto-charts-v58-clarity.tsx");
 assert.match(canvas,/__v58_last_closed_price__/);
 assert.match(canvas,/data-v58-visible-candle-close/);
 assert.match(canvas,/layoutChartPriceLabels/);
 assert.match(canvas,/data-v24-candle-marker="A"/);
 assert.match(canvas,/data-v24-candle-marker="B"/);
 assert.match(view,/MID \/ C/);
 assert.match(view,/A \/ B/);
 assert.match(view,/BOS \/ SHIFT/);
 assert.match(view,/2 закрытия/);
 assert.match(exp,/onExplainLevel=\{\(id\)=>inspect\(id,false,false\)\}/);
 assert.match(exp,/className="v52-market-read-action"\s+onClick=\{\(\) => openTab\("overview"\)\}/);
 assert.doesNotMatch(view,/placeOrder|submitOrder|executeTrade|realizedPnl/i);
});
