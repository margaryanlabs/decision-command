import {test} from "node:test";
import assert from "node:assert/strict";
import {watchReceipt,appendActivity,observerStatus} from "./src/session-activity.mjs";
const w={id:"one",symbol:"BTC",interval:"1h",source:"LOCAL_ONLY",status:"CONFIRMED",levelKind:"resistance",threshold:100,confirmationBars:2,createdAt:1000,confirmingBars:[2000,3000],confirmedAt:3000,lastEvaluatedAt:3000};
test("original watch confirmation is projected as session observation",()=>{const r=watchReceipt(w,4000);assert.equal(r.close,3000);assert.equal(r.observedAt,4000);assert.equal(r.direction,"ABOVE");assert.equal(r.bars,2)});
test("unconfirmed, replayed or malformed chronology is not activity",()=>{for(const row of [{...w,status:"WATCHING"},{...w,source:"SERVER"},{...w,confirmingBars:[1000,3000]},{...w,confirmedAt:5000}])assert.equal(watchReceipt(row,4000),null)});
test("duplicate receipts do not manufacture new events",()=>{const r=watchReceipt(w,4000);assert.deepEqual(appendActivity([r],[{...r,observedAt:5000},null]),[r])});
test("activity bounded and sorted by observation time",()=>{const rows=Array.from({length:120},(_,i)=>({id:String(i),observedAt:i}));const result=appendActivity([],rows);assert.equal(result.length,100);assert.equal(result[0].observedAt,119)});
test("chart readiness never implies background server monitoring",()=>{assert.equal(observerStatus({online:true,visible:true,chartState:"READY"}),"CHART_READY");assert.equal(observerStatus({online:true,visible:false,chartState:"READY"}),"PAUSED");assert.equal(observerStatus({online:false,visible:true,chartState:"READY"}),"OFFLINE");assert.equal(observerStatus({online:true,visible:true,chartState:"REPLAY"}),"DEGRADED")});
