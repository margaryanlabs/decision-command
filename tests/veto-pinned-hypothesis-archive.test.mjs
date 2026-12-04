import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {pinnedLevelScope} from "../src/domain/chart-analyst-tools.ts";
import {createScenarioWatch} from "../src/domain/veto-charts-scenario-watch.ts";
import {pinnedArchiveKey,decodeSavedPin,readPinnedArchive,writePinnedArchive,decodePinnedReceipt,appendPinnedReceipt,PIN_EVIDENCE_LIMIT} from "../src/domain/veto-pinned-hypothesis-archive.ts";

const H=3600000, anchor=1800000000000;
const context={symbol:"BTC",interval:"1h",replaying:false};
const owner="owner-a";
const watch=createScenarioWatch({id:"picked",symbol:"BTC",interval:"1h",confirmationBars:2,
 createdAt:anchor+1,anchorCloseTime:anchor,level:{kind:"resistance",price:100,touches:2,
 firstTime:anchor-H,lastTime:anchor,source:"confirmed_pivots"}});
const pin={watch,source:"Hyperliquid/candleSnapshot",originValues:[anchor-H+1,anchor,100,102,98,100,10,1].join("|")};
const row={version:1,scope:pinnedLevelScope(context,owner),level:pin};
function store(){
 const values=new Map();
 return {values,getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
}
test("saved original pin round trips without any auto write, and scopes cannot cross",()=>{
 const db=store(),key=pinnedArchiveKey(context,owner);
 assert.ok(key);assert.ok(watch);
 assert.deepEqual(readPinnedArchive(db,context,owner),{ok:true,raw:null,level:null});
 assert.equal(db.values.size,0);
 const saved=writePinnedArchive(db,context,owner,null,pin);
 assert.ok(saved.ok);
 assert.deepEqual(readPinnedArchive(db,context,owner),{ok:true,raw:saved.raw,level:pin});
 assert.equal(readPinnedArchive(db,context,"owner-b").level,null);
 assert.equal(readPinnedArchive(db,{...context,interval:"4h"},owner).level,null);
 assert.equal(pinnedArchiveKey(context,"guest"),null);
 assert.equal(pinnedArchiveKey({...context,replaying:true},owner),null);
 assert.equal(decodeSavedPin(row,context,"owner-b"),null);
 assert.equal(decodeSavedPin(row,{...context,replaying:true},owner),null);
 assert.equal(db.values.size,1);
 assert.equal(db.getItem(key),saved.raw);
});
test("invalid origin, scope, state and chronology cannot be saved",()=>{
 for(const level of [
  {...pin,source:"Binance/klines"},
  {...pin,watch:{...watch,threshold:NaN}},
  {...pin,watch:{...watch,status:"CONFIRMED"}},
  {...pin,watch:{...watch,createdAt:anchor+2}},
  {...pin,originValues:pin.originValues.replace("|102|","|90|")},
  {...pin,originValues:pin.originValues.replace("|10|","|-10|")},
  {...pin,originValues:pin.originValues+"|0"},
  {...pin,originValues:pin.originValues.replace("|100|","|0100|")},
  {...pin,originValues:pin.originValues.replace(String(anchor),String(anchor-1))},
  {...pin,extra:true},
 ]){
  assert.equal(decodeSavedPin({...row,level},context,owner),null);
  assert.deepEqual(writePinnedArchive(store(),context,owner,null,level),{ok:false,reason:"INVALID"});
 }
});
test("explicit tombstone, corrupt bytes and stale writer protection",()=>{
 const db=store(),key=pinnedArchiveKey(context,owner);
 const saved=writePinnedArchive(db,context,owner,null,pin);assert.ok(saved.ok);
 assert.deepEqual(writePinnedArchive(db,context,owner,null,null),{ok:false,reason:"CONFLICT"});
 assert.equal(db.getItem(key),saved.raw);
 const deleted=writePinnedArchive(db,context,owner,saved.raw,null);
 assert.deepEqual(deleted,{ok:true,raw:"null"});
 assert.deepEqual(readPinnedArchive(db,context,owner),{ok:true,raw:"null",level:null});
 assert.deepEqual(writePinnedArchive(db,context,owner,saved.raw,pin),{ok:false,reason:"CONFLICT"});
 db.setItem(key,"{broken");
 assert.deepEqual(readPinnedArchive(db,context,owner),{ok:false,reason:"CORRUPT"});
 assert.deepEqual(writePinnedArchive(db,context,owner,"{broken",pin),{ok:false,reason:"UNAVAILABLE"});
 assert.equal(db.getItem(key),"{broken");
 assert.deepEqual(readPinnedArchive({getItem:()=>{throw Error("denied")}},context,owner),{ok:false,reason:"UNAVAILABLE"});
});
test("panel restores scope, explicit writes only, conflicts retire pin",()=>{
 const panel=readFileSync(new URL("../src/components/charts/veto-charts-context-panel.tsx",import.meta.url),"utf8");
 assert.ok(panel.includes("readPinnedArchive(window.localStorage,pinContext,copilotOwnerKey)"));
 assert.ok(panel.includes("writePinnedArchive(window.localStorage,pinContext,copilotOwnerKey,activePinArchive.raw,level)"));
 assert.ok(panel.includes("setPinSession(old=>old?.scope===pinScope?null:old)"));
 assert.ok(panel.includes("onClick={()=>persistPin(pinnedLevel)}"));
 assert.ok(panel.includes("onClick={()=>persistPin(null)}"));
 assert.ok(panel.includes("pinArchive?.scope===pinScope?pinArchive:null"));
});

test("saved pin is retired on stale writes and only relevant localStorage events block the scope",()=>{
 const panel=readFileSync(new URL("../src/components/charts/veto-charts-context-panel.tsx",import.meta.url),"utf8");
 const listener=panel.slice(panel.indexOf("const changed=(event:StorageEvent)=>{",panel.indexOf("const pinStorageKey=")),panel.indexOf('window.addEventListener("storage",changed)',panel.indexOf("const pinStorageKey=")));
 assert.ok(listener.includes("event.key!==pinStorageKey&&event.key!==null"));
 assert.ok(listener.includes("event.storageArea!==window.localStorage"));
 assert.ok(listener.includes('state:"BLOCKED"'));
 assert.ok(listener.includes("setPinSession(old=>old?.scope===pinScope?null:old)"));
 const persist=panel.slice(panel.indexOf("function persistPin("),panel.indexOf("const livePinReady"));
 assert.equal(persist.split('setPinArchive({...activePinArchive,state:"BLOCKED"})').length-1,2);
 assert.equal(persist.split("setPinSession(old=>old?.scope===pinScope?null:old)").length-1,2);
});

const identity=JSON.stringify([pinnedLevelScope(context,owner),watch.id,watch.levelKind,watch.threshold,watch.createdAt,watch.confirmationBars,pin.originValues]);
const origin={time:anchor,values:pin.originValues};
function receiptBar(i,close,volume=10){
 const time=anchor+i*H;
 return {time,values:[time-H+1,time,100,Math.max(102,close),Math.min(98,close),close,volume,1].join("|")};
}
function receipt(bars,state,confirmedAt=null,cutoff=bars.at(-1).time+1){
 return {identity,cutoff,state,confirmedAt,bars};
}
test("historical receipt replays closed evidence and rejects forged scope, chronology and verdict",()=>{
 const first=receipt([origin,receiptBar(1,101)],"ONE_CLOSE");
 const confirmed=receipt([origin,receiptBar(1,101),receiptBar(2,102)],"CONFIRMED",anchor+2*H);
 assert.deepEqual(decodePinnedReceipt(first,context,owner,pin),first);
 assert.deepEqual(decodePinnedReceipt(confirmed,context,owner,pin),confirmed);
 for(const bad of [
   {...first,state:"CONFIRMED",confirmedAt:anchor+H},
   {...first,cutoff:first.cutoff+H},
   {...first,cutoff:first.cutoff-1},
   {...first,bars:[origin,receiptBar(2,101)]},
   {...first,bars:[origin,receiptBar(1,99)]},
   {...first,bars:[{...origin,values:receiptBar(0,99).values},receiptBar(1,101)]},
   {...confirmed,bars:[...confirmed.bars,receiptBar(3,103)],cutoff:confirmed.cutoff+H},
   {...confirmed,confirmedAt:anchor+H},
   {...first,identity:"another"},
   {...first,extra:true}
 ]) assert.equal(decodePinnedReceipt(bad,context,owner,pin),null);
 assert.equal(decodePinnedReceipt(first,context,"owner-b",pin),null);
 assert.equal(decodePinnedReceipt(first,{...context,replaying:true},owner,pin),null);
 assert.equal(decodePinnedReceipt(first,context,"guest",pin),null);
});
test("revision ledger bounds history, deduplicates, retains cutoff and rejects stale updates",()=>{
 const make=(volume,cutoff=anchor+2*H+1)=>receipt([origin,receiptBar(1,101,volume),receiptBar(2,102)],"CONFIRMED",anchor+2*H,cutoff);
 const append=(history,value)=>appendPinnedReceipt(history,value,context,owner,pin);
 let history=[];
 for(let n=1;n<=6;n++){
  const r=append(history,make(n));assert.ok(r.ok);assert.equal(r.changed,true);history=r.history;
 }
 assert.equal(history.length,PIN_EVIDENCE_LIMIT);
 assert.deepEqual(history[0],make(3));
 assert.equal(append(history,make(6)).changed,false);
 const later=append(history,make(6,anchor+3*H+1));
 assert.ok(later.ok);assert.equal(later.changed,true);assert.equal(later.history.length,PIN_EVIDENCE_LIMIT);
 assert.deepEqual(append(later.history,make(7)),{ok:false,reason:"CLOCK_REGRESSION"});
 assert.deepEqual(append([make(2),make(2)],make(3)),{ok:false,reason:"INVALID"});
 assert.deepEqual(append([{...make(1),state:"WAITING"}],make(2)),{ok:false,reason:"INVALID"});
 assert.deepEqual(append([...history,make(7)],make(8)),{ok:false,reason:"INVALID"});
});
