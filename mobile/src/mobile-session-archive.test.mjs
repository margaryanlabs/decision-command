import {test} from "node:test";
import assert from "node:assert/strict";
import {createMobileSessionArchive} from "./mobile-session-archive.ts";
test("each mounted owner session has a separate empty archive",()=>{const a=createMobileSessionArchive(),b=createMobileSessionArchive();a.setItem("watch","private A");a.setItem("memory","receipt A");assert.equal(b.getItem("watch"),null);assert.equal(b.getItem("memory"),null);b.setItem("watch","private B");assert.equal(a.getItem("watch"),"private A");assert.equal(b.getItem("watch"),"private B")});
test("raw bytes and distinct keys are preserved without browser access",()=>{const a=createMobileSessionArchive();a.setItem("watch","");a.setItem("memory","[1,2]");assert.equal(a.getItem("watch"),"");assert.equal(a.getItem("memory"),"[1,2]");a.setItem("watch","new");assert.equal(a.getItem("watch"),"new");assert.equal(a.getItem("missing"),null)});
