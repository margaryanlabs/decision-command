import assert from "node:assert/strict";
import {test} from "node:test";
import {verifySymmetricHistories} from "./ordinary_dialogue_isolation.mjs";

function fixture({deniedB=false,leak=false,crossDelete=false,wrongReply=false}={}) {
  const expectedA=[{question:"A question",answer:"A answer"}], expectedB=[{question:"B question",answer:"B answer"}];
  const rows=new Map([["A/a",expectedA],["B/b",expectedB]]), deletes=[];
  const find=(actor,id)=>rows.get(`${leak?id==="a"?"A":"B":actor}/${id}`)??[];
  const read=async(actor,id)=>deniedB&&actor==="B"?[]:find(actor,id).map(x=>({question:x.question,reply:{answer:wrongReply&&actor==="B"?"wrong":x.answer}}));
  const list=async(actor,id)=>deniedB&&actor==="B"?undefined:find(actor,id).length?{count:find(actor,id).length}:undefined;
  const remove=async(actor,id)=>{deletes.push([actor,id]);rows.delete(`${crossDelete?id==="a"?"A":"B":actor}/${id}`);};
  return {args:{a:"A",b:"B",idA:"a",idB:"b",expectedA,expectedB,read,list,remove},rows,deletes};
}

test("requires two positive owner controls and mutual negative controls",async()=>{
  const f=fixture();await verifySymmetricHistories(f.args);
  assert.deepEqual(f.deletes,[["B","a"],["A","b"]]);assert.equal(f.rows.size,2);
});
test("a globally denied visitor cannot establish account isolation",async()=>{
  const f=fixture({deniedB:true});await assert.rejects(verifySymmetricHistories(f.args),/VISITOR_HISTORY_MISSING/);
});
test("cross-account visible history fails before deletion",async()=>{
  const f=fixture({leak:true});await assert.rejects(verifySymmetricHistories(f.args),/NON_OWNER_HISTORY_VISIBLE/);
  assert.equal(f.deletes.length,0);
});
test("cross-account deletion is detected",async()=>{
  const f=fixture({crossDelete:true});await assert.rejects(verifySymmetricHistories(f.args),/NON_OWNER_DELETED_CONVERSATION/);
});
test("incorrect visitor reply cannot satisfy the positive control",async()=>{
  const f=fixture({wrongReply:true});await assert.rejects(verifySymmetricHistories(f.args),/VISITOR_HISTORY_MISSING/);
});
test("same conversation identity is not an acceptable fixture",async()=>{
  const f=fixture();await assert.rejects(verifySymmetricHistories({...f.args,idB:"a"}),/INVALID_ISOLATION_FIXTURE/);
});
