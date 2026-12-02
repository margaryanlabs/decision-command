import {test} from "node:test";
import assert from "node:assert/strict";
import {initialChat,editChat,setContext,saveDraft,newChat,openDraft,searchDrafts,deleteDraft,coreState} from "./src/chat-state.mjs";
test("empty drafts not saved",()=>{const s=initialChat();assert.equal(saveDraft(s,"a",1),s)});
test("save and reopen exact draft with context",()=>{let s=setContext(editChat(initialChat(),"Review ETH"),"ETH","1h");s=saveDraft(s,"a",1);s=newChat(s);s=openDraft(s,"a");assert.deepEqual([s.text,s.asset,s.interval],["Review ETH","ETH","1h"])});
test("draft update not duplicated",()=>{let s=saveDraft(editChat(initialChat(),"one"),"a",1);s=saveDraft(editChat(s,"two"),"b",2);assert.equal(s.drafts.length,1);assert.equal(s.drafts[0].text,"two")});
test("search and delete",()=>{let s=saveDraft(editChat(initialChat(),"BTC market"),"a",1);assert.equal(searchDrafts(s,"MARKET").length,1);assert.equal(deleteDraft(s,"a").active,null)});
test("unsupported context rejected",()=>{const s=initialChat();assert.equal(setContext(s,"DOGE","1m"),s)});
test("no fake research state",()=>{assert.equal(coreState("online"),"idle");assert.equal(coreState("offline"),"degraded")});
test("draft cap",()=>{let s=initialChat();for(let i=0;i<25;i++)s=saveDraft(editChat(newChat(s),"draft "+i),String(i),i);assert.equal(s.drafts.length,20)});

test('context-free drafts save, reopen and search without defaults',()=>{let s=initialChat();assert.equal(s.asset,null);assert.equal(s.interval,null);s=saveDraft(editChat(s,'Explain liquidity'),'neutral',1);s=openDraft(newChat(s),'neutral');assert.equal(s.asset,null);assert.equal(s.interval,null);assert.equal(searchDrafts(s,'liquidity').length,1);assert.equal(searchDrafts(s,'BTC').length,0);assert.equal(newChat(setContext(s,'BTC','4h')).asset,null)});
