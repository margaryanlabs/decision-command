import test from "node:test";
import assert from "node:assert/strict";
import {observationPlotWindow} from "../src/domain/chart-display-geometry.ts";
const bar=t=>({openTime:t,closeTime:t+999,open:100,high:102,low:99,close:101,volume:1,trades:1});
test("observation keeps real slots and preserves missing candle gaps",()=>{
 const a=bar(1000),b=bar(3000),c=bar(4000);
 const plot=observationPlotWindow([b,a],c,1000,4);
 assert.deepEqual(plot,{closed:[a,b],forming:c,start:1000,slots:4});
 assert.deepEqual(observationPlotWindow([a,b],c,1000,2),{closed:[b],forming:c,start:3000,slots:2});
 assert.deepEqual(observationPlotWindow([a,b],b,1000,4),{closed:[a,b],forming:null,start:1000,slots:3});
 assert.deepEqual(observationPlotWindow([a,b],a,1000,4),{closed:[a,b],forming:null,start:1000,slots:3});
 assert.deepEqual(observationPlotWindow([],c,1000,4),{closed:[],forming:c,start:4000,slots:1});
 assert.deepEqual(observationPlotWindow([],null,1000,4),{closed:[],forming:null,start:0,slots:0});
 assert.equal(observationPlotWindow([a],null,0,4).slots,0);
});
