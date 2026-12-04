import test from 'node:test';
import assert from 'node:assert/strict';
import {researchDraftKey as key,readResearchDraft as read,updateResearchDraft as update,clearResearchDraft as clear,recentResearchRooms} from './research-drafts.mjs';
const a={kind:'invest',symbol:'AAPL'},b={kind:'invest',symbol:'MSFT'},p={kind:'portfolio',symbol:'AAPL'};
const form={baseFcff:'123',growth:'5',discount:'9',terminalGrowth:'2',years:'5',netDebt:'',target:''};
const row={symbol:'AAPL',baseUsd:'1000',proposedUsd:'',shockPct:'-20'};
test('raw partial input retained and form snapshots isolated by company',()=>{let s=update([],a,{form});s=update(s,a,{sensitivityStep:2});assert.deepEqual(read(s,a),{form,sensitivityStep:2});assert.equal(read(s,b),null);assert.equal(read(s,p),null)});
test('portfolio inputs and fee merge without mutation',()=>{let s=update([],p,{rows:[row]});s=update(s,p,{feeBps:'25'});assert.deepEqual(read(s,p),{rows:[row],feeBps:'25'});assert.notEqual(read(s,p).rows[0],row)});
test('reject unsupported symbols, injected properties and malformed values',()=>{const s=[];assert.equal(key({kind:'portfolio',symbol:'BTC'}),null);for(const patch of [{rows:[row,row]},{rows:[{...row,secret:'x'}]},{feeBps:5},{rows:[{...row,symbol:'BTC'}]}])assert.equal(update(s,p,patch),s);assert.equal(update(s,a,{form:{...form,target:'x'.repeat(129)}}),s);assert.equal(update(s,a,{token:'abc'}),s)});
test('at most twelve recent edited rooms and clear only one',()=>{let s=[];for(let i=0;i<13;i++)s=update(s,{kind:'invest',symbol:'A'+i},{form});assert.equal(s.length,12);assert.equal(read(s,{kind:'invest',symbol:'A0'}),null);s=clear(s,{kind:'invest',symbol:'A12'});assert.equal(s.length,11);assert.equal(read(s,{kind:'invest',symbol:'A11'}).form.baseFcff,'123')});
test('empty portfolio rows and invalid-but-editable input retained',()=>{let s=update([],p,{rows:[]});assert.deepEqual(read(s,p).rows,[]);s=update(s,a,{form:{...form,growth:'-1'}});assert.equal(read(s,a).form.growth,'-1')});

test('recent rooms are scope-bound metadata in edit order, never draft contents',()=>{
 let s=update([],a,{form});s=update(s,p,{rows:[row]});s=update(s,b,{form});s=update(s,a,{sensitivityStep:2});
 assert.deepEqual(recentResearchRooms(s,'owner:1','owner:1'),[{key:key(a),...a},{key:key(b),...b},{key:key(p),...p}]);
 assert.deepEqual(recentResearchRooms(s,'owner:2','owner:1'),[]);assert.deepEqual(recentResearchRooms(s,'owner:1','owner:1',false),[]);
 assert.equal(JSON.stringify(recentResearchRooms(s,'owner:1','owner:1')).includes('baseFcff'),false);
});
test('recent rooms reject noncanonical keys, unsupported portfolios and malformed drafts',()=>{
 const s=update([],p,{rows:[row]});const bad=[{key:'not json',draft:{form}},{key:'["portfolio","BTC"]',draft:{rows:[row]}},{key:'["invest","AAPL?secret"]',draft:{form}},{key:key(a),draft:{token:'x'}},{key:key(b),draft:{form:{}}}];
 assert.deepEqual(recentResearchRooms([...bad,...s,...s],'s','s'),[{key:key(p),...p}]);assert.deepEqual(recentResearchRooms(Array(13).fill(s[0]),'s','s'),[]);
});
