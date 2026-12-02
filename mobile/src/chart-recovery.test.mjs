import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shouldPanPrice,visibleClosedCandles,embeddedPlotAvailable} from './chart-recovery.ts';
test('horizontal and near-horizontal swipes preserve AutoScale',()=>{assert.equal(shouldPanPrice(100,12,false),false);assert.equal(shouldPanPrice(20,20,false),false);assert.equal(shouldPanPrice(3,8,false),false)});
test('deliberate vertical motion and manual panning remain available',()=>{assert.equal(shouldPanPrice(8,30,false),true);assert.equal(shouldPanPrice(100,12,true),true);assert.equal(shouldPanPrice(0,2,true),false);assert.equal(shouldPanPrice(NaN,30,false),false)});
test('mismatched manual scale reports no visible candles without changing data',()=>{const rows=[{low:59500,high:60500},{low:60200,high:61200}];assert.equal(visibleClosedCandles(rows,38000,43000),0);assert.equal(visibleClosedCandles(rows,59000,62000),2);assert.equal(visibleClosedCandles(rows,60500,60800),2);assert.equal(visibleClosedCandles(rows,62000,59000),0)});
test('embedded height is scroll invariant and follows actual container resizing',()=>{const a=embeddedPlotAvailable(660,56,200,0,48,36,12);assert.equal(a,412);assert.equal(embeddedPlotAvailable(660,56,160,40,48,36,12),a);assert.equal(embeddedPlotAvailable(730,56,200,0,48,36,12),a+70);assert.equal(embeddedPlotAvailable(660,56,200,0,0,36,12),a+48)});
