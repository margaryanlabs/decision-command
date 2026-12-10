import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

// Execute the existing component's flush callback with controlled Storage and
// timer fixtures. No React rendering or real cross-tab scheduling is simulated.
const source=readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx",import.meta.url),"utf8");
const start=source.indexOf("  const flushWorkspace=useCallback("),end=source.indexOf("  useEffect(()=>{",start);
assert.ok(start>=0&&end>start,"workspace flush callback missing");
const callback=source.slice(start,end);
function fixture({raw="old",baseline=raw,write="normal"}={}){
 let value=raw,writes=0,errors=0,clears=0;
 const context={workspaceStoredRef:{current:baseline},pendingWorkspaceRef:{current:"new"},workspaceTimerRef:{current:1},WORKSPACE_KEY:"workspace",useCallback:fn=>fn,
  window:{clearTimeout:()=>{clears++;}},setStorageError:v=>{if(v)errors++;},localStorage:{getItem:()=>value,setItem:(_key,v)=>{writes++;if(write==="throw")throw Error("quota");if(write==="normal")value=v;}}};
 const flush=runInNewContext(callback+"\nflushWorkspace;",context);
 return {context,flush,get value(){return value;},get writes(){return writes;},get errors(){return errors;},get clears(){return clears;},external:v=>{value=v;}};
}
test("successful save verifies and advances the exact stored baseline",()=>{
 const f=fixture();f.flush();assert.equal(f.value,"new");assert.equal(f.context.workspaceStoredRef.current,"new");assert.equal(f.errors,0);assert.equal(f.clears,1);
 f.context.pendingWorkspaceRef.current="next";f.flush();assert.equal(f.value,"next");assert.equal(f.context.workspaceStoredRef.current,"next");assert.equal(f.writes,2);
});
test("changed or removed storage is not overwritten by a queued snapshot",()=>{
 for(const external of ["other tab",null]){
  const f=fixture();f.external(external);f.flush();assert.equal(f.value,external);assert.equal(f.writes,0);assert.equal(f.errors,1);assert.equal(f.context.workspaceStoredRef.current,undefined);
  f.context.pendingWorkspaceRef.current="retry";f.flush();assert.equal(f.writes,0);
 }
});
test("unconfirmed write and quota failure latch saving closed",()=>{
 for(const write of ["ignore","throw"]){
  const f=fixture({write});f.flush();assert.equal(f.value,"old");assert.equal(f.errors,1);assert.equal(f.context.workspaceStoredRef.current,undefined);
  f.context.pendingWorkspaceRef.current="retry";f.flush();assert.equal(f.writes,1);
 }
});
test("missing baseline blocks writes, but an explicitly observed empty store permits first save",()=>{
 const unready=fixture();unready.context.workspaceStoredRef.current=undefined;unready.flush();assert.equal(unready.writes,0);assert.equal(unready.errors,1);
 const empty=fixture({raw:null});empty.flush();assert.equal(empty.value,"new");assert.equal(empty.errors,0);
});
test("empty queue cancels timer without reading or writing the store",()=>{
 const f=fixture();f.context.pendingWorkspaceRef.current=null;f.flush();assert.equal(f.writes,0);assert.equal(f.errors,0);assert.equal(f.clears,1);
});
