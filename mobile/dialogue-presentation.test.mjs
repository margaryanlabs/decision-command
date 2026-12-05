import {test} from "node:test";
import assert from "node:assert/strict";
import {evidenceStatus,evidenceRows,signatureState,dialogueFailure,answerOriginLabel} from "./src/dialogue-presentation.mjs";
const id="a".repeat(64);
test("shared receipt numbers match citation ordering",()=>{const rows=evidenceRows({evidence:[{tool:"market",payload:{state:"OBSERVED",evidence_id:id,observed_ms:1700000000000}},{tool:"challenge",payload:{state:"HISTORICAL_STALE",evidence_id:id}},{tool:"macro",payload:{state:"NO_MACRO_CONTEXT"}}]});assert.deepEqual(rows.map(r=>r.number),[1,1,null]);assert.deepEqual(rows.map(r=>r.state),["observed","historical","unavailable"])});
test("unavailable or malformed receipts do not manufacture a date or citation",()=>{const [row]=evidenceRows({evidence:[{tool:"market",payload:{state:"NO_MEMORY",observed_ms:1700000000000,evidence_id:"fake"}}]});assert.equal(row.observed,null);assert.equal(row.number,null);assert.equal(evidenceStatus("VERIFIED"),"unknown")});
test("request phases reflect actual operation",()=>{assert.equal(signatureState({operation:"ask",online:true}),"waiting");assert.equal(signatureState({operation:"list",online:true}),"working");assert.equal(signatureState({operation:"delete",online:true}),"working");assert.equal(signatureState({completed:true,online:true}),"completed");assert.equal(signatureState({error:true,online:true}),"error");assert.equal(signatureState({online:false}),"offline")});
test("unknown transport failures fail closed",()=>{assert.equal(dialogueFailure("limited"),"limited");assert.equal(dialogueFailure("secret internal detail"),"unavailable")});

test("nested evidence numbers follow the upstream AI V2 citation contract",()=>{
 const macro="b".repeat(64),depth="c".repeat(64),ignored="d".repeat(64);
 const reply={evidence:[{tool:"market",payload:{state:"OBSERVED",evidence_id:id,observed_ms:1700000000000}},{tool:"macro",payload:{state:"OBSERVED",facts:{bls_cpi:{evidence_id:macro},unknown:{evidence_id:ignored}}}},{tool:"microstructure",payload:{state:"OBSERVED",context:{facts:{depth:{evidence_id:depth}}}}}]};
 assert.deepEqual(evidenceRows(reply).map(r=>[r.id,r.number]),[[id,1],[macro,2],[depth,3]]);
});

test("financial planning is distinct from history and stopped requests are not completed",()=>{
 assert.equal(signatureState({operation:"plan",online:true}),"planning");
 assert.equal(signatureState({operation:"read",online:true}),"working");
 assert.equal(signatureState({error:"cancelled",completed:false,online:true}),"stopped");
 assert.equal(signatureState({operation:"ask",online:true,completed:true}),"waiting");
});

test("processing origin remains explicit, bilingual and never inferred",()=>{
 assert.equal(answerOriginLabel("LLM_ROUTED"),"Model-assisted");
 assert.equal(answerOriginLabel("RULE_BASED_FALLBACK",true),"Резервный алгоритм");
 assert.equal(answerOriginLabel("RULE_BASED"),"Rule-based");
 for(const unknown of [null,undefined,"PULSE","UNKNOWN"])assert.equal(answerOriginLabel(unknown),"Not reported by server");
});
