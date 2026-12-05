import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dialogueHeight} from './dialogue-height.mjs';
const base={hostHeight:700,hostTop:60,rootTop:80,scrollTop:0,hostBottomPadding:12,parentBottomPadding:8};
test('actual dialogue offset reserves notices and top padding only once',()=>{assert.equal(dialogueHeight(base),660);assert.equal(dialogueHeight({...base,rootTop:140}),600)});
test('scrolling host does not shrink or enlarge dialogue budget',()=>{assert.equal(dialogueHeight({...base,rootTop:30,scrollTop:50}),660)});
test('short keyboard viewport retains remaining space without fabricated minimum',()=>{assert.equal(dialogueHeight({...base,hostHeight:140}),100);assert.equal(dialogueHeight({...base,hostHeight:40}),null)});
test('invalid geometry cannot write a stale or negative height',()=>{for(const patch of [{hostHeight:0},{hostHeight:NaN},{rootTop:Infinity},{parentBottomPadding:-1}])assert.equal(dialogueHeight({...base,...patch}),null)});
