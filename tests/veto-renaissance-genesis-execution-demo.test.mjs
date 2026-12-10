import test from "node:test";
import assert from "node:assert/strict";
import {GENESIS_EXECUTION_STAGES,initialExecutionDemo as initial,advanceExecutionDemo as step} from "../src/domain/veto-genesis-execution-demo.ts";
test("methodology stages never imply actual research or execution grants",()=>{
 assert.deepEqual(GENESIS_EXECUTION_STAGES,["BACKTEST","VALIDATION","PAPER","RISK_GATE","AUTHORIZED_LIVE","LEDGER"]);
 let state=initial();
 for(let i=0;i<3;i++){assert.equal(state.stage,i);assert.equal(state.liveAuthorized,false);assert.equal(state.orderPlaced,false);state=step(state,"NEXT");}
 assert.deepEqual(state,{stage:3,blocked:true,liveAuthorized:false,orderPlaced:false});
});
test("repeated next cannot pass the risk gate or enter live or ledger",()=>{
 let state=initial();for(let i=0;i<20;i++)state=step(state,"NEXT");
 assert.equal(state.stage,3);assert.equal(state.blocked,true);
 assert.equal(step(state,"NEXT"),state);
 assert.equal(state.liveAuthorized,false);assert.equal(state.orderPlaced,false);
});
test("reset restarts methodology without carrying any authority",()=>{
 let state=initial();for(let i=0;i<3;i++)state=step(state,"NEXT");
 assert.deepEqual(step(state,"RESET"),initial());
});
