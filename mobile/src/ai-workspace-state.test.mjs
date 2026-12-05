import {test} from 'node:test';
import assert from 'node:assert/strict';
import {aiAdmission,showCopilotContext,canSubmitResearch,researchSuggestions} from './ai-workspace-state.mjs';
test('all access gates fail closed independently',()=>{
 assert.equal(aiAdmission(false,{state:'verified',ai:'authorized'}),'preview-disabled');
 assert.equal(aiAdmission(true,{state:'disabled'}),'identity-disabled');
 assert.equal(aiAdmission(true,{state:'signed-out',ai:'authorized'}),'sign-in-required');
 assert.equal(aiAdmission(true,{state:'verified',ai:'restricted'}),'restricted');
 assert.equal(aiAdmission(true,{state:'verified',ai:'unavailable'}),'access-unavailable');
 assert.equal(aiAdmission(true,{state:'verified',ai:'authorized'}),'authorized');
});
test('composer requires admission, connection, valid question and idle request',()=>{
 const x={admission:'authorized',online:true,busy:false,question:'Market structure?',consent:false,turnCount:0};
 assert.equal(canSubmitResearch(x),true);
 for(const patch of [{admission:'restricted'},{online:false},{busy:true},{question:'  x '},{question:'a'.repeat(1601)}])assert.equal(canSubmitResearch({...x,...patch}),false);
});
test('archive uncertainty and limits block saved requests, not unrelated ephemeral requests',()=>{
 const x={admission:'authorized',online:true,busy:false,question:'Market structure?',consent:true,turnCount:19,archiveUncertain:false};
 assert.equal(canSubmitResearch(x),true);
 assert.equal(canSubmitResearch({...x,turnCount:20}),false);
 assert.equal(canSubmitResearch({...x,archiveUncertain:true}),false);
 assert.equal(canSubmitResearch({...x,turnCount:NaN}),false);
 assert.equal(canSubmitResearch({...x,consent:false,turnCount:20,archiveUncertain:true}),true);
});
test('bilingual suggestions are valid unsent questions',()=>{
 for(const ru of [true,false]){const a=researchSuggestions(ru);assert.equal(a.length,3);assert.ok(a.every(q=>q.endsWith('?')&&q.length<=1600));}
});

test('standalone AI never shows a stale followed chart; paired or explicitly pinned context is visible',()=>{
 assert.equal(showCopilotContext({paired:false,mode:'FOLLOW',pinned:null}),false);
 assert.equal(showCopilotContext({paired:false,mode:'INDEPENDENT',pinned:null}),false);
 assert.equal(showCopilotContext({paired:true,mode:'FOLLOW',pinned:null}),true);
 assert.equal(showCopilotContext({paired:true,mode:'INDEPENDENT',pinned:null}),true);
 assert.equal(showCopilotContext({paired:false,mode:'PIN',pinned:{base:'BTC'}}),true);
 assert.equal(showCopilotContext({paired:false,mode:'PIN',pinned:null}),false);
});

test('welcome prompts use an admitted pilot asset without silently changing explicit context',()=>{for(const ru of [true,false]){const q=researchSuggestions(ru);assert.ok(q[0].includes('BTC')&&q[1].includes('ETH')&&q[2].includes('SOL'));assert.ok(researchSuggestions(ru,'ETHUSDT').every(x=>x.includes('ETH')));}});
