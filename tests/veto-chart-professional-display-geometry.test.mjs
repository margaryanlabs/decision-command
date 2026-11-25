import test from "node:test";
import assert from "node:assert/strict";
import {chartPriceScale,chartClosePaths,chartOhlcPaths,readChartScaleMode,readChartPlotType} from "../src/domain/chart-display-geometry.ts";
const base={low:10,high:1000,top:30,bottom:500,zoom:1,reference:100};
const approx=(a,b)=>assert.ok(Math.abs(a-b)<Math.max(1e-9,Math.abs(b)*1e-10));
test("price transforms invert actual prices and maintain equal axis spacing",()=>{
 for(const mode of ["linear","log","percent"]){
  const s=chartPriceScale({...base,mode});
  for(const p of [10,100,1000])approx(s.price(s.y(p)),p);
  assert.ok(s.y(100)<s.y(10));
  for(let i=0;i<6;i++)approx(s.y(s.ticks[i]),30+470*i/5);
 }
 const log=chartPriceScale({...base,mode:"log"});
 approx(log.y(10)-log.y(100),log.y(100)-log.y(1000));
 const pct=chartPriceScale({...base,mode:"percent"});
 approx(pct.percent(100),0);approx(pct.percent(125),25);approx(pct.percent(80),-20);
});
test("invalid geometry fails closed and restored settings have safe defaults",()=>{
 assert.equal(chartPriceScale({...base,low:0,mode:"log"}),null);
 assert.equal(chartPriceScale({...base,bottom:30,mode:"linear"}),null);
 assert.equal(readChartScaleMode("unknown"),"linear");
 assert.equal(readChartPlotType("unknown"),"candles");
 assert.equal(readChartPlotType("area"),"area");
 assert.ok(chartPriceScale({...base,zoom:4,mode:"linear"}).low>=0);
});
const row=(openTime,open,close)=>({openTime,closeTime:openTime+999,open,close,high:Math.max(open,close)+1,low:Math.min(open,close)-1,volume:10,trades:1});
const rows=[row(1000,10,12),row(2000,12,11),row(4000,11,14)];
test("line and area display source closes without crossing missing candles",()=>{
 const p=chartClosePaths(rows,1000,0,i=>i*10,p=>100-p,100);
 assert.equal(p.line,"M0,88 L10,89 M20,86");
 assert.equal(p.area,"M0,88 L10,89 L10,100 L0,100 Z");
});
test("OHLC bars retain true high low open close and direction",()=>{
 const p=chartOhlcPaths(rows,0,i=>i*10,p=>100-p,4);
 assert.ok(p.bull.includes("M0,87 V91 M-2,90 H0 M0,88 H2"));
 assert.ok(p.bear.includes("M10,87 V90 M8,88 H10 M10,89 H12"));
});
