import test from "node:test";
import assert from "node:assert/strict";
import {atlasConnectionFocus,matchesAtlasConnection} from "../src/domain/veto-atlas-connection-focus.ts";
const source={id:"source-1",url:"https://example.invalid/article#section",observedAt:1796688000000,clock:"PUBLISHER_PUBLISHED"};
test("focus keeps only exact publication identity and canonical URL",()=>{
 const value=atlasConnectionFocus({...source,title:"not transferred",account:"private"});
 assert.deepEqual(value,{id:"source-1",url:"https://example.invalid/article",observedAt:1796688000000,clock:"PUBLISHER_PUBLISHED"});
 assert.equal(matchesAtlasConnection(value,{...source,url:"https://example.invalid/article#other"}),true);
});
test("different identity, time basis, source or timestamp never substitutes",()=>{
 const value=atlasConnectionFocus(source);
 for(const patch of [{id:"different"},{url:"https://example.invalid/other"},{observedAt:source.observedAt+1},{clock:"INDEX_FIRST_SEEN"}]){
  assert.equal(matchesAtlasConnection(value,{...source,...patch}),false);
 }
});
test("malformed scope and unsafe URLs are rejected",()=>{
 for(const patch of [{id:""},{id:"x".repeat(513)},{url:"http://example.invalid/a"},{url:"https://u:p@example.invalid/a"},{url:"javascript:alert(1)"},{url:"bad"},{observedAt:0},{observedAt:NaN},{observedAt:1.5},{clock:"UNSPECIFIED"}]){
  assert.equal(atlasConnectionFocus({...source,...patch}),null);
  assert.equal(matchesAtlasConnection(source,{...source,...patch}),false);
 }
});
