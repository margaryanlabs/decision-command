import {test} from 'node:test';
import assert from 'node:assert/strict';
import {restoreArchiveState,continuationRequest,archiveOpenDisposition} from './research-continuity.mjs';
import {prepareQuestion} from './shared/veto-ai-dialogue.ts';
const prior={question:'Original ETH hypothesis',reply:{answer:'Old answer'},pending:false,error:false};
const base={question:'What changed?',previous:prior,follow:true,saved:false,prepare:prepareQuestion};
test('stateless follow-up sends previous question, not earlier answer as evidence',()=>{const r=continuationRequest(base);assert.match(r.question,/Original ETH hypothesis/);assert.ok(!r.question.includes('Old answer'));assert.equal(r.includePrevious,false)});
test('saved follow-up checks combined length but sends only current question',()=>{assert.deepEqual(continuationRequest({...base,saved:true}),{question:'What changed?',includePrevious:true});for(const saved of [true,false])assert.equal(continuationRequest({...base,saved,previous:{...prior,question:'x'.repeat(1590)}}),null)});
test('incomplete or missing context is never eligible for continuation',()=>{for(const previous of [null,{...prior,pending:true},{...prior,error:true},{...prior,reply:null}])assert.equal(continuationRequest({...base,previous}),null);assert.deepEqual(continuationRequest({...base,previous:null,follow:false,saved:true}),{question:'What changed?',includePrevious:false})});
const decoded=[{id:1,archived:true,reply:{answer:'Valid'},error:false,pending:false},{id:2,archived:true,reply:null,error:true,pending:false},{id:3,archived:true,reply:null,error:true,pending:false}];
const raw={turns:[{ordinal:1,state:'complete'},{ordinal:2,state:'failed'},{ordinal:3,state:'pending'}]};
test('restored pending reservation is distinct from a failed answer and blocks archive progress',()=>{const r=restoreArchiveState(raw,decoded);assert.equal(r.pending,true);assert.deepEqual(r.turns.map(t=>[t.pending,t.error]),[[false,false],[false,true],[true,false]]);assert.equal(decoded[2].pending,false)});
test('mismatched or unvalidated archives are not restored',()=>{assert.equal(restoreArchiveState(raw,null),null);assert.equal(restoreArchiveState({turns:[...raw.turns.slice(0,2),{ordinal:4,state:'pending'}]},decoded),null);assert.equal(restoreArchiveState({turns:[...raw.turns.slice(0,2),{ordinal:3,state:'complete'}]},decoded),null)});

test('history switches require explicit consent before replacing local work',()=>{
 const base={question:'',turns:[],attachmentPending:false,busy:false,online:true};
 assert.equal(archiveOpenDisposition(base),'OPEN');
 for(const change of [{question:'unsent draft'},{turns:[{archived:false}]},{attachmentPending:true}])assert.equal(archiveOpenDisposition({...base,...change}),'CONFIRM');
 assert.equal(archiveOpenDisposition({...base,turns:[{archived:true,pending:true}]}),'OPEN');
});
test('archive selection blocks offline, busy and malformed local state',()=>{
 const base={question:'unsent',turns:[],attachmentPending:true,busy:false,online:true};
 for(const change of [{busy:true},{online:false},{turns:null}])assert.equal(archiveOpenDisposition({...base,...change}),'BLOCK');
});
