import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createChartLayoutFrameScheduler,createChartGestureFrameScheduler} from '../.global-source/src/domain/chart-gesture-frames.ts';
function fixture(){
 let id=0,value=0;const pending=new Map(),cancelled=[],reads=[];
 const port={request:cb=>{pending.set(++id,cb);return id;},cancel:key=>cancelled.push(key)};
 const scheduler=createChartLayoutFrameScheduler({...port,measure:()=>reads.push(value)});
 return {scheduler,port,pending,cancelled,reads,change:v=>{value=v;scheduler.schedule();},run:key=>pending.get(key)?.()};
}
test('resize burst reads latest geometry once per frame',()=>{
 const f=fixture();for(let i=0;i<120;i++)f.change(i);
 assert.equal(f.pending.size,1);assert.deepEqual(f.reads,[]);f.run(1);assert.deepEqual(f.reads,[119]);
 f.change(720);f.change(390);f.run(2);assert.deepEqual(f.reads,[119,390]);
});
test('disposed frames cannot publish after unmount even when cancel races',()=>{
 const f=fixture();f.change(10);f.scheduler.dispose();f.run(1);f.change(20);f.scheduler.dispose();
 assert.deepEqual(f.cancelled,[1]);assert.deepEqual(f.reads,[]);assert.equal(f.pending.size,1);
});
test('resize retirement cancels pending gesture but never rewrites committed viewport',()=>{
 const f=fixture(),commits=[],frames=createChartGestureFrameScheduler({...f.port,commit:v=>commits.push(v)});
 const original={count:42,endTime:1000,futureBars:0};frames.reset(original);
 frames.schedule({...original,endTime:900});frames.flush();
 frames.schedule({...original,endTime:800});frames.cancel();f.run(2);
 assert.deepEqual(commits,[{...original,endTime:900}]);
});
test('independent pane layouts do not cancel one another',()=>{
 const a=fixture(),b=fixture();a.change(390);b.change(720);a.scheduler.dispose();a.run(1);b.run(1);
 assert.deepEqual(a.reads,[]);assert.deepEqual(b.reads,[720]);
});
