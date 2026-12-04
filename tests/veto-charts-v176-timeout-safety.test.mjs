import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const v172=readFileSync(
 "src/components/charts/veto-charts-v172-server-crosscheck.tsx","utf8");
const v174=readFileSync(
 "src/components/charts/veto-charts-v174-outcome-desk.tsx","utf8");
const v175=readFileSync(
 "src/components/charts/veto-charts-v175-server-followup.tsx","utf8");
const v176=readFileSync(
 "src/components/charts/veto-charts-v176-decision-memory.tsx","utf8");

test("all four asynchronous Charts research panels have bounded request deadlines",()=>{
 assert.match(v172,/window\.setTimeout\(\(\)=>controller\.abort\(\),14_000\)/);
 assert.match(v174,/window\.setTimeout\(\(\)=>abort\.abort\(\),12_000\)/);
 assert.match(v175,/window\.setTimeout\(\(\)=>abort\.abort\(\),15_000\)/);
 assert.match(v176,/window\.setTimeout\(\(\)=>\{\s*abort\.abort\(\);[\s\S]*?\},14_000\)/);
});
test("timeout is a recoverable ERROR, not an indefinitely spinning CHECKING state",()=>{
 assert.match(v172,/catch\(error\)\{\s*if\(sequence!==request\.current\)return;/);
 assert.match(v174,/catch\(e\)\{\s*if\(id!==sequence\.current\)return;/);
 assert.match(v175,/catch\(error\)\{\s*if\(request!==generation\.current\)return;/);
 assert.match(v176,/abort\.abort\(\);\s*if\(generation===request\.current\)setState\(\{status:"ERROR",evidence:null\}\)/);
 assert.doesNotMatch(v172,/catch\(error\)\{\s*if\([^)]*\.signal\.aborted\)return;/);
 assert.doesNotMatch(v175,/catch\(error\)\{\s*if\([^)]*\.signal\.aborted\)return;/);
});
test("account/market switch still invalidates old requests before showing source evidence",()=>{
 assert.match(v172,/sequence!==request\.current/);
 assert.match(v175,/request!==generation\.current/);
 assert.match(v174,/id!==sequence\.current/);
 assert.match(v176,/generation===request\.current/);
 assert.match(v175,/after\.data\.user\?\.id!==before\.data\.user\.id/);
 assert.match(v176,/after\.data\.user\?\.id!==before\.data\.user\.id/);
});
