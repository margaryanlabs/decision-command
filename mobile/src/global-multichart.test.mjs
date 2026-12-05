import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {miniPlotRange} from '../.global-source/src/domain/chart-mini-plot-range.ts';
// Test the exact standalone upstream helpers, excluding unrelated renderer imports.
const src=readFileSync(new URL('../.global-source/src/domain/chart-workspace.ts',import.meta.url),'utf8');
const start=src.indexOf('export function reuseWorkspaceCandles('),end=src.indexOf('/** A slower pane',start);
assert.ok(start>=0&&end>start);
const {reuseWorkspaceCandles,workspaceBarAt,prepareWorkspaceBarLookup}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(src.slice(start,end))).toString('base64'));
const bar=(n)=>({openTime:n*20,closeTime:n*20+9,open:2,high:3,low:1,close:2,volume:5,trades:1});
test('lookup agrees with original including gaps, edges, overlapping data and invalid time',()=>{
 const rows=Array.from({length:1000},(_,i)=>bar(i));
 for(const data of [rows,[],[rows[1],rows[0]],[rows[0],{...rows[1],openTime:5}]]){
  const lookup=prepareWorkspaceBarLookup(data);
  for(const time of [null,NaN,1.5,-1,...Array.from({length:20010},(_,i)=>i)])assert.equal(lookup(time),workspaceBarAt(data,time));
 }
});
test('same scope identical receipts reuse rows but any provider correction replaces them',()=>{
 const rows=[bar(0),bar(1)],incoming=rows.map(x=>({...x}));
 assert.equal(reuseWorkspaceCandles(rows,incoming,true),rows);
 assert.equal(reuseWorkspaceCandles(rows,incoming,false),incoming);
 for(const key of ['openTime','closeTime','open','high','low','close','volume','trades']){
  const correction=incoming.map(x=>({...x}));correction[0][key]+=1;
  assert.equal(reuseWorkspaceCandles(rows,correction,true),correction,key);
 }
});
test('mini range includes visible studies and handles flat data',()=>{
 assert.deepEqual(miniPlotRange([{low:10,high:15}],[100,null,8,20],1),{low:8,high:20,range:12});
 assert.ok(miniPlotRange([{low:10,high:10}],[],0).range>0);
});
