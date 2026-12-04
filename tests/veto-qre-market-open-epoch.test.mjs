import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createMarketOpenEpoch} from "../src/data/market/veto-market-open-epoch.mjs";
test("concurrent opens are coalesced and retired opens never block resume",()=>{
 const gate=createMarketOpenEpoch(),old=gate.begin();
 assert.ok(old);assert.equal(gate.begin(),null);assert.equal(gate.isCurrent(old),true);
 gate.retire();assert.equal(gate.isCurrent(old),false);
 const next=gate.begin();assert.ok(next);assert.notEqual(next,old);
 gate.finish(old);assert.equal(gate.isCurrent(next),true);assert.equal(gate.begin(),null);
 gate.finish(next);assert.equal(gate.isCurrent(next),false);assert.ok(gate.begin());
});
test("rapid hidden-visible transitions cannot publish a stale asynchronous attempt",async()=>{
 const gate=createMarketOpenEpoch(),pending=[],published=[];
 const open=()=>{
  const token=gate.begin();if(!token)return;
  let resolve;const metadata=new Promise(r=>resolve=r);
  const done=metadata.then(value=>{if(gate.isCurrent(token))published.push(value);}).finally(()=>gate.finish(token));
  pending.push({resolve,done});
 };
 for(let i=0;i<100;i++){open();gate.retire();}
 open();
 for(let i=99;i>=0;i--){pending[i].resolve(i);await pending[i].done;}
 assert.deepEqual(published,[]);assert.equal(gate.begin(),null);
 pending[100].resolve(100);await pending[100].done;
 assert.deepEqual(published,[100]);assert.ok(gate.begin());
});
test("market transport owns its metadata aborter and validates generation before socket allocation",()=>{
 const s=readFileSync(new URL("../src/data/market/veto-multivenue-market-stream.ts",import.meta.url),"utf8");
 assert.ok(s.includes("const attempt=openEpoch.begin()"));
 assert.ok(s.indexOf("!openEpoch.isCurrent(attempt)")<s.indexOf("const primary=new WebSocket"));
 assert.ok(s.includes('if(controller.signal.aborted)throw Error("METADATA_ABORTED")'));
 assert.ok(s.includes("window.setTimeout(()=>controller.abort(),7_000)"));
 assert.ok(s.includes('signal:controller.signal,cache:"no-store"'));
 assert.ok(s.includes("if(aborter===controller)aborter=null"));
 assert.ok(s.includes('if(!stopped&&visible()&&openEpoch.isCurrent(attempt))stopWithError'));
 assert.ok(s.includes("openEpoch.finish(attempt)"));
 assert.equal(s.split("openEpoch.retire();").length-1,2);
 assert.ok(s.includes("openEpoch.retire();\n      aborter?.abort();aborter=null"));
});
