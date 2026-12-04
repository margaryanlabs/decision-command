import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evidenceInspector,evidenceIdentitySummary,evidenceCitationGroup} from './evidence-inspector.mjs';
const rows=[{state:'observed',number:1},{state:'historical',number:1},{state:'unavailable',number:null},{state:'observed',number:2},{state:'other',number:null}];
test('counts display rows, including repeated citations and missing records',()=>{
 assert.deepEqual(evidenceInspector(rows).counts,{all:5,observed:2,historical:1,unavailable:1,unknown:1});
});
test('filters preserve original row index for citation navigation',()=>{
 const result=evidenceInspector(rows,'observed');assert.deepEqual(result.entries.map(x=>x.index),[0,3]);assert.equal(result.entries[1].row,rows[3]);
 assert.deepEqual(evidenceInspector(rows,'unknown').entries.map(x=>x.index),[4]);
});
test('empty or malformed input does not manufacture evidence',()=>{
 assert.deepEqual(evidenceInspector(null,'bad'),{counts:{all:0,observed:0,historical:0,unavailable:0,unknown:0},entries:[],selected:'all'});
 assert.equal(evidenceInspector([null,1,{}]).counts.unknown,1);
 assert.equal(evidenceInspector(rows,'bad').entries.length,5);
});

test('repeated receipt IDs are deduplicated separately from displayed records',()=>{
 const a='a'.repeat(64),b='b'.repeat(64);
 const rows=[{id:a,tool:'market',state:'observed',number:1},{id:a,tool:'challenge',state:'historical',number:1},{id:b,tool:'macro',state:'observed',number:2},{id:null,tool:'memory',state:'unavailable'},{id:'invalid',state:'observed'}];
 const s=evidenceIdentitySummary(rows);assert.equal(s.distinct,2);assert.equal(s.repeated,1);assert.equal(s.withoutId,2);assert.deepEqual(s.groups.get(a).indices,[0,1]);assert.equal(s.groups.get(a).tools.size,2);assert.equal(s.groups.get(a).states.size,2);
 assert.deepEqual(evidenceCitationGroup(rows,1),[0,1]);assert.deepEqual(evidenceCitationGroup(rows,2),[2]);
});
test('missing or mismatched citation identity never selects unrelated records',()=>{
 const a='a'.repeat(64),b='b'.repeat(64);
 const rows=[null,{id:a,number:1},{id:b,number:1},{id:a,number:2},{id:'fake',number:3}];
 assert.deepEqual(evidenceCitationGroup(rows,1),[1]);assert.deepEqual(evidenceCitationGroup(rows,3),[]);assert.deepEqual(evidenceCitationGroup(rows,0),[]);assert.deepEqual(evidenceCitationGroup(null,1),[]);
 const s=evidenceIdentitySummary(null);assert.equal(s.distinct,0);assert.equal(s.repeated,0);assert.equal(s.withoutId,0);
});
