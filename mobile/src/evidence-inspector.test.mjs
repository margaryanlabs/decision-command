import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evidenceInspector} from './evidence-inspector.mjs';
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
