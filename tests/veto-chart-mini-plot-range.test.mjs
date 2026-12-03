import test from 'node:test';
import assert from 'node:assert/strict';
import {miniPlotRange} from '../src/domain/chart-mini-plot-range.ts';
const legacy=(rows,values,start)=>{const prices=[...rows.flatMap(b=>[b.low,b.high]),...values.slice(start).filter(v=>v!==null)];const low=Math.min(...prices),high=Math.max(...prices);return {low,high,range:Math.max(high-low,high*.00001)};};
test('range preserves candles, study and exact visible offset',()=>{
 const rows=[{low:10,high:20},{low:12,high:25}],values=[500,null,8,30];
 assert.deepEqual(miniPlotRange(rows,values,1),legacy(rows,values,1));
 assert.deepEqual(miniPlotRange(rows,values,3),{low:10,high:30,range:20});
});
test('flat, empty, non-finite and signed zero behavior matches legacy',()=>{
 for(const [rows,values] of [[[],[]],[[{low:5,high:5}],[]],[[{low:-0,high:0}],[]],[[{low:NaN,high:5}],[4]],[[{low:1,high:Infinity}],[]]])assert.deepEqual(miniPlotRange(rows,values,0),legacy(rows,values,0));
});
test('large full-resolution series stays exact without spread limits',()=>{
 const rows=Array.from({length:10000},(_,i)=>({low:100+i/100,high:102+i/100}));
 const values=rows.map((r,i)=>i%5?r.low+1:null);
 assert.deepEqual(miniPlotRange(rows,values,0),legacy(rows,values,0));
 assert.deepEqual(miniPlotRange(Array.from({length:200000},()=>({low:1,high:2})),[],0),{low:1,high:2,range:1});
});
