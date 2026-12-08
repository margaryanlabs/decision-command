import test from "node:test";
import assert from "node:assert/strict";
import {resolveLibrarySelection as select,libraryReceiptStatus as status} from "../src/domain/veto-library-navigation.ts";
const a={receipt_id:"a",outcomes:[]},b={receipt_id:"b",outcomes:[{result:"TRIGGERED"}]},c={receipt_id:"c",outcomes:[{result:"CENSORED"}]},d={receipt_id:"d",outcomes:[{result:"CENSORED"},{result:"TRIGGERED"}]};
test("selection resolves exact visible receipt only",()=>{assert.equal(select([a,b],"b"),b);assert.equal(select([a],"b"),null);assert.equal(select([],"a"),null);});
test("unavailable index or closed document has no fallback",()=>{assert.equal(select(null,"a"),null);assert.equal(select([a],null),null);});
test("pending assessed censored and mixed outcomes are distinct",()=>{assert.deepEqual([a,b,c,d].map(status),["PENDING","ASSESSED","CENSORED","MIXED"]);});
