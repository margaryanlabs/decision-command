import {test} from 'node:test';
import assert from 'node:assert/strict';
import {frameMetrics,performanceSampleReady} from './chart-performance-metrics.mjs';
test('frame intervals use elapsed time, nearest-rank p95 and count long frames',()=>{
 const m=frameMetrics([0,10,20,30,80]);
 assert.deepEqual(m,{frames:4,durationMs:80,fps:50,p95FrameMs:50,maxFrameMs:50,over33Ms:1});
 const regular=frameMetrics(Array.from({length:61},(_,i)=>i*1000/60));
 assert.equal(regular.fps,60);assert.equal(regular.over33Ms,0);
});
test('missing, repeated, backwards and non-finite samples cannot pass',()=>{
 for(const value of [null,[],[1],[1,1],[2,1],[1,Infinity],[NaN,1]])assert.throws(()=>frameMetrics(value),/INVALID_FRAME_SAMPLE/);
});
test('require real observed geometry for every expected visible pane',()=>{
 const plot={width:350,height:400,candles:50,observed:true,close:1760000000000};
 assert.equal(performanceSampleReady([plot],1),true);
 assert.equal(performanceSampleReady([plot,plot],2),true);
 assert.equal(performanceSampleReady([plot],2),false);
 for(const patch of [{width:0},{height:100},{candles:0},{observed:false},{close:NaN}])assert.equal(performanceSampleReady([plot,{...plot,...patch}],2),false);
 assert.equal(performanceSampleReady([],0),false);
});
