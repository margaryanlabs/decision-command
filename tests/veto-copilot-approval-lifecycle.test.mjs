import test from "node:test";
import assert from "node:assert/strict";
import {createCopilotActionApproval} from "../src/domain/veto-copilot-action-approval.mjs";
const k="BTC:4h:slice", raw={type:"highlight",objectId:"level:1",contextKey:k};
const yes=()=>true, throws=()=>{throw Error("context unavailable");};
test("validator errors fail closed and consume an accepted ticket",()=>{
 const gate=createCopilotActionApproval();
 assert.equal(gate.propose(raw,k,throws),null);
 const ticket=gate.propose(raw,k,yes);
 assert.ok(ticket);
 assert.equal(gate.accept(ticket,k,throws),null);
 assert.equal(gate.accept(ticket,k,yes),null);
});
test("cancellation during proposal cannot resurrect the ticket",()=>{
 const gate=createCopilotActionApproval();
 assert.equal(gate.propose(raw,k,()=>{gate.cancel();return true;}),null);
});
test("cancellation during acceptance withholds the action",()=>{
 const gate=createCopilotActionApproval(), ticket=gate.propose(raw,k,yes);
 assert.equal(gate.accept(ticket,k,()=>{gate.cancel();return true;}),null);
 assert.equal(gate.accept(ticket,k,yes),null);
});
test("nested replacement proposal supersedes the outer proposal",()=>{
 const gate=createCopilotActionApproval();let replacement;
 assert.equal(gate.propose(raw,k,()=>{replacement=gate.propose({...raw,objectId:"level:2"},k,yes);return true;}),null);
 assert.equal(gate.accept(replacement,k,yes)?.objectId,"level:2");
});
test("normal acceptance is single-use and context-bound",()=>{
 const gate=createCopilotActionApproval();let ticket=gate.propose(raw,k,yes);
 assert.equal(gate.accept(ticket,"other",yes),null);
 assert.equal(gate.accept(ticket,k,yes),null);
 ticket=gate.propose(raw,k,yes);
 assert.deepEqual(gate.accept(ticket,k,yes),raw);
 assert.equal(gate.accept(ticket,k,yes),null);
});
