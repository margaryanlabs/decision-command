import test from "node:test";
import assert from "node:assert/strict";
import {workspaceScope,scopedValue,updateScoped} from "./src/workspace-continuity.mjs";
test("same scope keeps ephemeral research and drafts",()=>{const s=workspaceScope(1,"verified",true),e=updateScoped(null,s,s,v=>[...v,"receipt"],()=>[]);assert.deepEqual(scopedValue(e,s,()=>[]),["receipt"])});
test("logout, account change and entitlement loss hide previous entries immediately",()=>{const s=workspaceScope(1,"verified",true),e={scope:s,value:["private"]};for(const x of [workspaceScope(2,"verified",true),workspaceScope(1,"signed-out",false),workspaceScope(1,"verified",false)])assert.deepEqual(scopedValue(e,x,()=>[]),[])});
test("stale async callbacks cannot update current scope",()=>{const a=workspaceScope(1,"verified",true),b=workspaceScope(2,"verified",true),e={scope:b,value:["new"]};assert.equal(updateScoped(e,a,b,()=>["old"],()=>[]),e);assert.deepEqual(updateScoped(e,b,b,v=>[...v,"next"],()=>[]).value,["new","next"])});

test("chart selection, pinned context and draft seed cannot cross owner scope",()=>{const a=workspaceScope(1,"verified",true),b=workspaceScope(2,"verified",true);for(const value of [{coin:"ETH",selected:"user-object"},{mode:"PIN",scope:{instrument:"ETH"}},{id:"draft",question:"old"}]){const e=updateScoped(null,a,a,()=>value,()=>null);assert.equal(scopedValue(e,b,()=>null),null);assert.equal(updateScoped(null,a,b,()=>value,()=>null),null);const fresh=updateScoped(e,b,b,()=>({fresh:true}),()=>null);assert.deepEqual(scopedValue(fresh,b,()=>null),{fresh:true});assert.equal(updateScoped(fresh,a,b,()=>value,()=>null),fresh)}});

test("unchanged current context does not schedule another render",()=>{const s=workspaceScope(1,"verified",true),e={scope:s,value:{coin:"BTC"}};assert.equal(updateScoped(e,s,s,v=>v,()=>null),e);assert.notEqual(updateScoped(e,s,s,v=>({...v}),()=>null),e);assert.equal(updateScoped(e,s,"different",()=>null,()=>null),e)});
