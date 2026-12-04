import assert from "node:assert/strict";
import test from "node:test";
import {parseSynapseEnvelope} from "../src/domain/veto-synapse-request.ts";

test("exact string actions map to fixed private paths",()=>{
  for(const [action,path] of Object.entries({ask:"/v1/copilot",queue:"/v1/research/jobs",council:"/v1/global-council",council_history:"/v1/council-history"})){
    const fields={test:true};
    assert.deepEqual(parseSynapseEnvelope({action,payload:fields}),{action,path,fields});
  }
});
test("coercion cannot bypass action-specific evidence projection",()=>{
  for(const action of [["ask"],["council"],["council_history"],{toString:()=>"council"},0,null,true]){
    assert.equal(parseSynapseEnvelope({action,payload:{observations:[{value:999}]}}),null);
  }
});
test("unknown and prototype actions are not routes",()=>{
  for(const action of ["__proto__","constructor","toString","send_order","/v1/global-council",""]){
    assert.equal(parseSynapseEnvelope({action,payload:{}}),null);
  }
});
test("reject ambiguous envelopes and malformed payloads",()=>{
  for(const value of [null,[],{}, {action:"ask"},{action:"ask",payload:null},{action:"ask",payload:[]},{action:"ask",payload:"x"},{action:"ask",payload:{},actor:"forged"},Object.create({action:"ask",payload:{}})]){
    assert.equal(parseSynapseEnvelope(value),null);
  }
});
