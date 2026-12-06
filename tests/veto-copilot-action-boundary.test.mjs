import test from "node:test";
import assert from "node:assert/strict";
import {parseCopilotAction,createCopilotActionApproval} from "../src/domain/veto-copilot-action-approval.mjs";
const k="BTC:4h:slice", raw={type:"highlight",objectId:"level:1",contextKey:k};

test("accessor fields are rejected without invoking the getter",()=>{
 let reads=0;
 const value={...raw,get objectId(){return ++reads===1?"level:1":"unexpected";}};
 assert.equal(parseCopilotAction(value),null);
 assert.equal(reads,0);
});
test("hidden or symbol fields and custom prototypes cannot bypass the exact schema",()=>{
 const hidden=Object.defineProperty({...raw},"trade",{value:true});
 const symbol={...raw,[Symbol("trade")]:true};
 const inherited=Object.assign(Object.create({trade:true}),raw);
 for(const value of [hidden,symbol,inherited])assert.equal(parseCopilotAction(value),null);
});
test("throwing reflection is rejected, while ordinary serialized actions work",()=>{
 const proxy=new Proxy(raw,{ownKeys(){throw Error("invalid input");}});
 assert.equal(parseCopilotAction(proxy),null);
 assert.deepEqual(parseCopilotAction(JSON.parse(JSON.stringify(raw))),raw);
 assert.deepEqual(parseCopilotAction(Object.assign(Object.create(null),raw)),raw);
 const gate=createCopilotActionApproval(), ticket=gate.propose(raw,k,()=>true);
 assert.equal(gate.accept(ticket,k,()=>true)?.objectId,"level:1");
 assert.equal(gate.accept(ticket,k,()=>true),null);
});
