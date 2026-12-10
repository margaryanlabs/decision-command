import test from "node:test";
import assert from "node:assert/strict";
import {isKeyLevelsQuestion,buildKeyLevelsPlan,acceptKeyLevelsPlan,projectKeyLevelsOverlay} from "../src/domain/veto-copilot-key-levels.ts";
const source="Hyperliquid/candleSnapshot",t=1700000000000;
const rows=Array.from({length:8},(_,i)=>({closeTime:t+i*3600000}));
const last=rows.at(-1).closeTime,asOf=last+1;
const make=(id,side,score,extra={})=>({id,kind:side+"_zone",side,state:"ACTIVE",symbol:"BTC",interval:"1h",source,asOf,price:side==="support"?95:105,priority:{score},confirmedAt:last,anchors:[{time:rows[0].closeTime,confirmedAt:rows[3].closeTime,price:95},{time:rows[4].closeTime,confirmedAt:last,price:96}],candleRefs:rows.map(r=>r.closeTime),evidenceRefs:["a","b"],...extra});
const objects=[make("s1","support",90),make("s2","support",80),make("s3","support",70),make("r1","resistance",85),make("r2","resistance",75),make("r3","resistance",65),make("broken","support",99,{state:"BROKEN"}),make("future","resistance",99,{confirmedAt:last+1}),make("foreign","support",99,{source:"Binance/klines"}),make("weak","support",99,{anchors:[{time:t,confirmedAt:last,price:95}]})];
const context={symbol:"BTC",interval:"1h",asOf,result:{status:"READY",rows,lastCloseTime:last,latestPrice:100},objects,replaying:false,selectedObjectId:null};
const plan=()=>buildKeyLevelsPlan(context,source,"slice","focus");
test("explicit bilingual commands match without stealing archive or risk questions",()=>{
 for(const q of ["Покажи сильные уровни","Нарисуй ключевые уровни на графике!","Show key levels","Highlight the strong levels on the chart.","Show support and resistance levels"])assert.equal(isKeyLevelsQuestion(q),true,q);
 for(const q of ["Why strong levels?","Проверь пробой уровня","Show key levels and buy","Show historical key levels","What changed?"])assert.equal(isKeyLevelsQuestion(q),false,q);
});
test("deterministic top two per side use confirmed canonical objects",()=>{
 const p=plan();assert.deepEqual(p.ids,["s1","s2","r1","r2"]);
 assert.equal(Object.isFrozen(p.ids),true);
 assert.deepEqual(buildKeyLevelsPlan({...context,objects:[...objects].reverse()},source,"slice","focus"),p);
 assert.equal(objects[0].id,"s1");
});
test("reject stale result, ambiguous identity, wrong cutoff, missing confirmed levels",()=>{
 assert.equal(buildKeyLevelsPlan({...context,result:{...context.result,status:"STALE"}},source,"slice","focus"),null);
 assert.equal(buildKeyLevelsPlan({...context,asOf:asOf+1},source,"slice","focus"),null);
 assert.equal(buildKeyLevelsPlan({...context,objects:[objects[0],objects[0]]},source,"slice","focus"),null);
 assert.equal(buildKeyLevelsPlan({...context,objects:[objects[6],objects[7],objects[8],objects[9]]},source,"slice","focus"),null);
});
test("acceptance rederives exact IDs and guards focus, source and slice",()=>{
 const p=plan();assert.deepEqual(acceptKeyLevelsPlan(p,context,source,"slice","focus"),p);
 assert.equal(acceptKeyLevelsPlan({...p,ids:["s3"]},context,source,"slice","focus"),null);
 assert.equal(acceptKeyLevelsPlan(p,context,source,"next","focus"),null);
 assert.equal(acceptKeyLevelsPlan(p,context,source,"slice","other"),null);
 assert.equal(acceptKeyLevelsPlan(p,context,"Binance/klines","slice","focus"),null);
});
test("temporary overlay preserves other layers and clears on scope loss",()=>{
 const p=plan(),trend={id:"trend",kind:"trendline"},base=[trend,objects[2]];
 assert.deepEqual(projectKeyLevelsOverlay(base,objects,p,"slice").map(o=>o.id),["trend","s1","s2","r1","r2"]);
 assert.equal(projectKeyLevelsOverlay(base,objects,p,null),base);
 assert.equal(projectKeyLevelsOverlay(base,objects,p,"other"),base);
 assert.equal(projectKeyLevelsOverlay(base,objects.slice(1),p,"slice"),base);
 assert.equal(projectKeyLevelsOverlay(base,objects,null,"slice"),base);
});
