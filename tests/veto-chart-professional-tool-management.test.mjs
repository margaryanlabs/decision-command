import test from "node:test";
import assert from "node:assert/strict";
import {filterChartDrawings,editChartStudy,readStudyTemplate,searchChartStudy} from "../src/domain/chart-tool-management.ts";
const a={id:"a",kind:"horizontal",points:[{time:1,price:100}],origin:"USER",symbol:"BTC",interval:"5m"};
const b={...a,id:"b",kind:"trendline",hidden:true,locked:true,points:[{time:1,price:200},{time:2,price:210}]};
const ema={id:"ema",period:21,color:"#A8C2D6",dashed:false};
const sma={...ema,id:"sma",period:20};
test("object filters retain original identity and support bilingual names and prices",()=>{
  assert.deepEqual(filterChartDrawings([a,b],"уровень","all"),[a]);
  assert.deepEqual(filterChartDrawings([a,b],"trendline 210","locked"),[b]);
  assert.deepEqual(filterChartDrawings([a,b],"","visible"),[a]);
  assert.deepEqual(filterChartDrawings([a,b],"","hidden"),[b]);
  assert.deepEqual(filterChartDrawings([a,b],"unknown","all"),[]);
});
test("indicator edit preserves unrelated entries and rejects duplicate or invalid periods",()=>{
  assert.deepEqual(editChartStudy([ema,sma],0,{...ema,period:50}),[{...ema,period:50},sma]);
  assert.equal(editChartStudy([ema,sma],0,sma),null);
  assert.equal(editChartStudy([ema,sma],0,{...ema,period:0}),null);
  assert.equal(editChartStudy([ema,sma],-1,ema),null);
});
test("templates reject partial, duplicate and oversized restores",()=>{
  assert.deepEqual(readStudyTemplate([ema,sma]),[ema,sma]);
  assert.deepEqual(readStudyTemplate([]),[]);
  assert.equal(readStudyTemplate([ema,ema]),null);
  assert.equal(readStudyTemplate([ema,{...sma,period:0}]),null);
  assert.equal(readStudyTemplate(Array(9).fill(ema)),null);
  assert.equal(readStudyTemplate(null),null);
});
test("indicator catalog searches full names and Russian aliases",()=>{
  assert.ok(searchChartStudy("скользящая средняя").some(s=>s.id==="ema"));
  assert.ok(searchChartStudy("боллинджера").some(s=>s.id==="bollinger"));
  assert.ok(searchChartStudy("relative strength").some(s=>s.id==="rsi"));
  assert.deepEqual(searchChartStudy("unknown study"),[]);
});
