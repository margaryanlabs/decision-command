import test from 'node:test';
import assert from 'node:assert/strict';
import {comparisonStudyPrices,comparisonPriceY} from './comparison-render-policy.ts';
import {miniPlotRange} from '../.global-source/src/domain/chart-mini-plot-range.ts';
test('optional malformed study samples preserve candle range and index gaps',()=>{
 const source=[100,null,8,NaN,Infinity,-Infinity,-1,0,20];
 const values=comparisonStudyPrices(source);
 assert.deepEqual(values,[100,null,8,null,null,null,null,null,20]);
 assert.equal(source[4],Infinity);
 assert.deepEqual(miniPlotRange([{low:10,high:15}],values,1),{low:8,high:20,range:12});
});
test('all invalid studies leave original visible candle extents',()=>{
 const values=comparisonStudyPrices([NaN,Infinity,0]);
 assert.deepEqual(miniPlotRange([{low:10,high:15}],values,0),{low:10,high:15,range:5});
});
test('normal positive prices preserve axis mapping',()=>{
 assert.equal(comparisonPriceY(20,20,12),11);
 assert.equal(comparisonPriceY(20,8,12),107);
 assert.equal(comparisonPriceY(20,14,12),59);
});
test('large finite candle domain and smallest flat price yield finite coordinates',()=>{
 const high=Number.MAX_VALUE,low=Number.MIN_VALUE;
 const large=miniPlotRange([{low,high}],[],0);
 assert.equal(comparisonPriceY(large.high,large.low,large.range),107);
 const tiny=miniPlotRange([{low,high:low}],[],0);
 assert.equal(tiny.range,0);
 assert.equal(comparisonPriceY(tiny.high,low,tiny.range),11);
});
