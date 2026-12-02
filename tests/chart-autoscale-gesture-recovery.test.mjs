import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shouldPanPrice,panPriceViewport,resolvePriceViewport} from '../src/domain/chart-price-viewport.ts';
test('horizontal thumb gesture keeps automatic price scale',()=>{for(const [x,y] of [[60,4],[60,18],[-45,-12],[0,9]])assert.equal(shouldPanPrice(x,y,false),false)});
test('deliberate vertical gesture enters manual; manual allows free pan',()=>{assert.equal(shouldPanPrice(3,20,false),true);assert.equal(shouldPanPrice(60,4,true),true);assert.equal(shouldPanPrice(NaN,20,false),false);});
test('explicit reset restores current automatic bounds',()=>{const auto={low:59000,high:61000};const manual=panPriceViewport(auto,-500,50);assert.notDeepEqual(manual,auto);assert.deepEqual(resolvePriceViewport(auto,null),auto);});
