import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {takeArchiveRequest} from "../src/domain/veto-archive-request-scope.mjs";
test("archive completion consumes exactly one registered request",()=>{
 const controller=new AbortController(),registered=new Set([controller]);
 assert.equal(takeArchiveRequest(registered,controller,false),true);
 assert.equal(registered.size,0);
 assert.equal(takeArchiveRequest(registered,controller,false),false);
});
test("timeout is displayable only while its own request remains registered",()=>{
 const controller=new AbortController(),registered=new Set([controller]);
 controller.abort();
 assert.equal(takeArchiveRequest(registered,controller,true),true);
 const retired=new AbortController(),live=new AbortController();
 registered.add(retired);retired.abort();registered.clear();registered.add(live);
 assert.equal(takeArchiveRequest(registered,retired,true),false);
 assert.equal(registered.has(live),true);
 assert.equal(takeArchiveRequest(registered,live,false),true);
});
test("cancellation and unregistered results never publish",()=>{
 const controller=new AbortController(),registered=new Set([controller]);
 controller.abort();
 assert.equal(takeArchiveRequest(registered,controller,false),false);
 assert.equal(registered.size,0);
 assert.equal(takeArchiveRequest(registered,new AbortController(),false),false);
});
test("archive UI wires owner and active Ask scope before any receipt publication",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const parent=read("src/components/charts/veto-charts-experience.tsx"),panel=read("src/components/charts/veto-charts-context-panel.tsx");
 assert.ok(parent.includes('copilotOwnerKey={memberOwnerId??"guest"}'));
 assert.ok(!parent.includes('copilotPointNonce:pointAsk?.nonce??0,copilotOwnerKey:'));
 assert.ok(panel.includes('const active=open&&space==="charts"&&tab==="ask"'));
 assert.ok(panel.includes('activeContextKeyRef.current = active?key:null'));
 assert.ok(panel.includes('[key,copilotOwnerKey,open,space,tab]'));
 assert.ok(panel.includes('old.some(turn=>turn.archive)?old.filter(turn=>!turn.archive):old'));
 assert.ok(panel.includes('(!turn.archive||turn.archiveOwner===copilotOwnerKey)'));
 assert.ok(panel.includes('archiveOwner: copilotOwnerKey'));
 assert.ok(panel.includes('before.data.user.id!==copilotOwnerKey'));
 assert.ok(panel.includes('if(activeContextKeyRef.current!==key)return;'));
 assert.ok(panel.includes('const mayPublish=takeArchiveRequest(pendingArchiveControllers.current,controller,timedOut)'));
 assert.ok(panel.includes('activeContextKeyRef.current !== key || !mayPublish'));
 assert.ok(panel.includes('pendingArchiveControllers.current.clear();\n      for (const controller of retired) controller.abort();'));
 assert.ok(panel.includes('pendingArchiveControllers.current.clear();\n            for (const pendingController of retired) pendingController.abort();'));
 assert.ok(panel.includes('after.data.user?.id !== before.data.user.id'));
});
