import {test} from 'node:test';
import assert from 'node:assert/strict';
import {studyPaneRange} from './chart-pane-performance.ts';
const original=(series,start,end,oscillator)=>{
 const plotted=series.flatMap(values=>values.slice(start,end+1)).filter(value=>value!==null&&Number.isFinite(value));
 return {low:oscillator?0:Math.min(0,...plotted),top:oscillator?100:Math.max(0,...plotted)};
};
test('visible indicator range matches original calculation including null and invalid values',()=>{
 const series=[[500,-4,2,null,NaN,Infinity,8,900],[-500,3,-9,-0,4,null,-2,-900]];
 for(let start=0;start<series[0].length;start++)for(let end=start;end<=series[0].length+2;end++)for(const oscillator of [false,true])assert.deepEqual(studyPaneRange(series,start,end,oscillator),original(series,start,end,oscillator));
});
test('oscillators retain fixed bounds and empty panes retain zero',()=>{
 assert.deepEqual(studyPaneRange([[200,-20]],0,1,true),{low:0,top:100});
 assert.deepEqual(studyPaneRange([[],[null,NaN]],0,1,false),{low:0,top:0});
 assert.deepEqual(studyPaneRange([[1,2]],2,3,false),{low:0,top:0});
 assert.deepEqual(studyPaneRange([[1,2]],-1,1,false),{low:0,top:0});
});
test('large indicator history needs no flattened intermediate array or argument spread',()=>{
 const values=Array.from({length:200000},(_,i)=>i-100000);
 assert.deepEqual(studyPaneRange([values],0,values.length-1,false),{low:-100000,top:99999});
 assert.deepEqual(studyPaneRange([values],99999,100001,false),{low:-1,top:1});
});
