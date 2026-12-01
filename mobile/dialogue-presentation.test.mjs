import {test} from "node:test";
import assert from "node:assert/strict";
import {evidenceStatus,evidenceRows,signatureState,dialogueFailure} from "./src/dialogue-presentation.mjs";
const id="a".repeat(64);
test("shared receipt numbers match citation ordering",()=>{const rows=evidenceRows({evidence:[{tool:"market",payload:{state:"OBSERVED",evidence_id:id,observed_ms:1700000000000}},{tool:"challenge",payload:{state:"HISTORICAL_STALE",evidence_id:id}},{tool:"macro",payload:{state:"NO_MACRO_CONTEXT"}}]});assert.deepEqual(rows.map(r=>r.number),[1,1,null]);assert.deepEqual(rows.map(r=>r.state),["observed","historical","unavailable"])});
test("unavailable or malformed receipts do not manufacture a date or citation",()=>{const [row]=evidenceRows({evidence:[{tool:"market",payload:{state:"NO_MEMORY",observed_ms:1700000000000,evidence_id:"fake"}}]});assert.equal(row.observed,null);assert.equal(row.number,null);assert.equal(evidenceStatus("VERIFIED"),"unknown")});
test("request phases reflect actual operation",()=>{assert.equal(signatureState({operation:"ask",online:true}),"waiting");assert.equal(signatureState({operation:"list",online:true}),"working");assert.equal(signatureState({operation:"delete",online:true}),"working");assert.equal(signatureState({completed:true,online:true}),"completed");assert.equal(signatureState({error:true,online:true}),"error");assert.equal(signatureState({online:false}),"offline")});
test("unknown transport failures fail closed",()=>{assert.equal(dialogueFailure("limited"),"limited");assert.equal(dialogueFailure("secret internal detail"),"unavailable")});
