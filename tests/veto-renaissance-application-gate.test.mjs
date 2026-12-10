import test from "node:test";
import assert from "node:assert/strict";
import {validatePrimaryCanvasReceipt} from "../scripts/renaissance-application-gate.mjs";
const rows=[[1440,960],[390,844],[820,900]].map(([width,height])=>({width,height,name:"Renaissance primary Canvas X-Ray and A-B",status:"PASS",source:"synthetic OHLCV"}));
test("exact complete primary Canvas matrix is accepted independent of order",()=>{
 assert.equal(validatePrimaryCanvasReceipt(rows),true);assert.equal(validatePrimaryCanvasReceipt([...rows].reverse()),true);
});
test("missing, duplicated, extra or failed browser cases cannot pass",()=>{
 assert.equal(validatePrimaryCanvasReceipt(rows.slice(0,2)),false);assert.equal(validatePrimaryCanvasReceipt([rows[0],rows[0],rows[2]]),false);assert.equal(validatePrimaryCanvasReceipt([...rows,rows[0]]),false);assert.equal(validatePrimaryCanvasReceipt(rows.map((r,i)=>i===1?{...r,status:"FAIL"}:r)),false);
});
test("wrong viewport, source, case name or malformed receipt cannot pass",()=>{
 for(const patch of [{height:1},{source:"live"},{name:"unrelated"},{width:"390"}])assert.equal(validatePrimaryCanvasReceipt(rows.map((r,i)=>i===1?{...r,...patch}:r)),false);
 for(const value of [null,{},[null,null,null]])assert.equal(validatePrimaryCanvasReceipt(value),false);
});
