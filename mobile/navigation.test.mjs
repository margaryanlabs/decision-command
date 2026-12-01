import {test} from "node:test";
import assert from "node:assert/strict";
import {initialWorkspace,selectTab,selectSecondary,rememberDraft,resolveNavigationAction} from "./src/navigation.mjs";
test("AI is initial workspace",()=>assert.equal(initialWorkspace().active,"ai"));
test("tab switching preserves draft",()=>{let s=rememberDraft(initialWorkspace(),"ai","BTC"); s=selectTab(s,"charts"); s=selectTab(s,"ai");assert.equal(s.drafts.ai,"BTC")});
test("invalid tab does not alter state",()=>{const s=initialWorkspace();assert.equal(selectTab(s,"helix"),s)});
test("dual workspace cannot duplicate primary",()=>{const s=initialWorkspace();assert.equal(selectSecondary(s,"ai"),s);assert.equal(selectTab(selectSecondary(s,"charts"),"charts").secondary,null)});
test("unknown actions and extra arguments denied",()=>{assert.equal(resolveNavigationAction({type:"trade",tab:"charts"}),null);assert.equal(resolveNavigationAction({type:"open_workspace",tab:"ai",url:"https://example.com"}),null);assert.deepEqual(resolveNavigationAction({type:"open_workspace",tab:"charts"}),{type:"open_workspace",tab:"charts"})});
