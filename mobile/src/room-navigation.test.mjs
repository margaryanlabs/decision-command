import test from 'node:test';
import assert from 'node:assert/strict';
import {enterResearchRoom as enter,leaveResearchRoom as leave} from './room-navigation.mjs';
test('AI research returns to AI, not the markets tab',()=>{const r=enter([],{active:'ai'},'invest','AAPL');assert.equal(r.tab,'markets');assert.deepEqual(leave(r.rooms),{rooms:[],tab:'ai'})});
test('charts to eye to portfolio preserves origin and nested destination',()=>{const a=enter([],{active:'charts'},'eye');const b=enter(a.rooms,{active:'markets'},'portfolio','GLD');assert.equal(b.tab,'you');assert.deepEqual(leave(b.rooms),a);assert.equal(leave(a.rooms).tab,'charts')});
test('reject duplicate room and malformed scope',()=>{const a=enter([],{active:'you'},'portfolio','AAPL');assert.equal(enter(a.rooms,{active:'you'},'portfolio','AAPL'),null);for(const args of [['bad'],['instrument'],['invest','AAPL?qty=5'],['portfolio','']])assert.equal(enter([],{active:'ai'},...args),null)});
test('bounded stack never discards origin',()=>{let stack=[];for(let i=0;i<8;i++)stack=enter(stack,{active:'ai'},'invest','A'+i).rooms;assert.equal(enter(stack,{active:'markets'},'invest','A9'),null);while(stack.length){const r=leave(stack);stack=r.rooms;if(!stack.length)assert.equal(r.tab,'ai')}});
test('empty or inconsistent stack fails closed',()=>{assert.equal(leave([]),null);assert.equal(leave([{kind:'eye',origin:'ai'},{kind:'invest',origin:'you'}]),null);assert.equal(enter([],{active:'unknown'},'eye'),null)});
