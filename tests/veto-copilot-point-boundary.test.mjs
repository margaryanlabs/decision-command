import test from "node:test";
import assert from "node:assert/strict";
import {currentCopilotPoint} from "../src/domain/veto-copilot-chart-context.mjs";
const t=1800000000000, p={closeTime:t,sliceKey:"slice",objectId:null,nonce:1};
const rows=[{closeTime:t}];
test("an ambiguous visible candle is never selected",()=>{
 assert.equal(currentCopilotPoint(p,true,"slice",null,[...rows,...rows]),null);
 assert.equal(currentCopilotPoint(p,true,"slice",null,[{closeTime:t-1},...rows]),p);
});
test("malformed viewport entries fail closed without throwing",()=>{
 for(const bad of [[null,...rows],[undefined,...rows],[{},...rows]])
  assert.equal(currentCopilotPoint(p,true,"slice",null,bad),null);
});
test("point identity requires a valid timestamp and a nonempty slice key",()=>{
 for(const time of [0,-1,4102444800001])
  assert.equal(currentCopilotPoint({...p,closeTime:time},true,"slice",null,[{closeTime:time}]),null);
 assert.equal(currentCopilotPoint({...p,sliceKey:""},true,"",null,rows),null);
 assert.equal(currentCopilotPoint(p,true,"slice",null,rows),p);
 assert.equal(currentCopilotPoint({...p,retired:true},true,"slice",null,rows),null);
});
