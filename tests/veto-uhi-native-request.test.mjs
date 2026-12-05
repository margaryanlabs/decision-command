import assert from "node:assert/strict";
import test from "node:test";
import {validUnifiedNativeRequest as valid} from "../src/domain/veto-uhi-native-request.ts";
const id="11111111-1111-4111-8111-111111111111";
const base={question:"analyze BTCUSDT",intent:"auto",symbol:"BTCUSDT",locale:"en"};
test("native and general request shapes without storage",()=>{
 assert.equal(valid(base),true);
 assert.equal(valid({question:"Привет",intent:"general",locale:"ru"}),true);
 assert.equal(valid({...base,conversation_id:id}),true);
});
test("persistent turns require explicit storage consent and both UUIDs",()=>{
 assert.equal(valid({...base,consent_to_store:true,conversation_id:id,request_id:id}),true);
 for(const f of [{consent_to_store:true},{request_id:id},{consent_to_store:true,conversation_id:id,request_id:"bad"},{consent_to_store:"true"}])assert.equal(valid({...base,...f}),false);
});
test("no identity, execution fields or credit overrides",()=>{
 for(const key of ["actor","user_id","model","provider","external_planner","scope","credits","plan","export_sha256","api_key","mode","depth"]){
  assert.equal(valid({...base,[key]:"forged"}),false);
 }
});
test("reject malformed values",()=>{
 for(const value of [null,[],{}, {question:" "},{...base,question:"x".repeat(1601)},{...base,symbol:" BTCUSDT"},{...base,intent:["auto"]},{...base,locale:"fr"},{...base,conversation_id:12}])assert.equal(valid(value),false);
});
