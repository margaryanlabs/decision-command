import test from "node:test";
import assert from "node:assert/strict";
import { parsePaperAutomationTrace, explainPaperCycle } from "../src/domain/paper-automation-trace.ts";
const id="88888888-8888-4888-8888-888888888888";
const row={
  autonomy_cycle_id:"77777777-7777-4777-8777-777777777777",
  symbol:"BTC",mode:"ALGORITHMIC_PAPER",final_state:"WAIT",
  reasons:["TRADE_ADMISSION:WAIT"],data_gaps:[],
  created_at:"2026-10-12T12:18:00+00:00",
  admission_event_ts:"2026-10-12T12:17:56+00:00",selected_strategy_id:null,
};
const payload=()=>({portfolio_id:id,cycles:[row],read_at:"2026-10-12T12:18:01+00:00"});
test("owner-scoped PAPER cycles reflect WAIT, never imply executable",()=>{
 const x=parsePaperAutomationTrace(payload(),id);
 assert.equal(x.cycles.length,1);
 assert.match(explainPaperCycle(x.cycles[0],true),/ожидания/);
 assert.match(explainPaperCycle(x.cycles[0],false),/WAIT/);
});
test("zero persisted cycles stay zero without invented actions",()=>{
 assert.deepEqual(parsePaperAutomationTrace({...payload(),cycles:[]},id).cycles,[]);
});
test("malicious wrong-owner, malformed time and oversized reason arrays reject",()=>{
 for(const bad of [
 {...payload(),portfolio_id:"99999999-9999-4999-8999-999999999999"},
 {...payload(),cycles:[{...row,created_at:"2026-10-12"}]},
 {...payload(),cycles:[{...row,reasons:Array.from({length:31},()=> "X")}]},
 {...payload(),cycles:[{...row,selected_strategy_id:"X".repeat(120)}]},
 {...payload(),cycles:Array.from({length:26},()=>row)}
 ])assert.throws(()=>parsePaperAutomationTrace(bad,id));
});
