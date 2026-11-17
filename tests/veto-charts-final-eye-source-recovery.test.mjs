import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");

test("Eye Lite keeps only a previously verified snapshot when refresh fails",()=>{
 const source=read("src/components/charts/veto-eye-lite-context.tsx");
 assert.match(source,/useRef<EyeLiveContext\|null>\(null\)/);
 assert.match(source,/lastVerified\.current=payload/);
 assert.match(source,/setData\(payload\)/);
 assert.doesNotMatch(source,/setData\(empty\)/);
 assert.match(source,/setState\(lastVerified\.current\?"stale":"error"\)/);
 assert.match(source,/setState\(lastVerified\.current\?"stale":"loading"\);refresh/);
});

test("Eye Lite never calls a verified but stale context LIVE",()=>{
 const source=read("src/components/charts/veto-eye-lite-context.tsx");
 assert.match(source,/type LoadState="loading"\|"ready"\|"stale"\|"error"/);
 assert.match(source,/Date\.now\(\)-payload\.asOf<=MAX_CONTEXT_AGE_MS\?"ready":"stale"/);
 assert.match(source,/state==="ready"&&data\.sources\.news==="READY"/);
 assert.match(source,/state==="ready"&&data\.sources\.social==="READY"/);
 assert.match(source,/state==="ready"&&!!data\.sentiment/);
 assert.match(source,/state==="stale"\?<div className="vel-data-empty" role="status">/);
 assert.match(source,/не LIVE/);
 const page=read("src/components/charts/veto-eye-lite.tsx");
 assert.match(page,/contextReady=\{liveState==="ready"\}/);
});

test("Eye Lite refresh is bounded and out-of-order responses cannot overwrite newer data",()=>{
 const source=read("src/components/charts/veto-eye-lite-context.tsx");
 assert.match(source,/CONTEXT_REQUEST_TIMEOUT_MS=12_000/);
 assert.match(source,/currentController\?\.abort\(\)/);
 assert.match(source,/const request=\+\+requestVersion/);
 assert.match(source,/if\(!mounted\|\|request!==requestVersion\|\|controller\.signal\.aborted\)return/);
 assert.match(source,/if\(!mounted\|\|request!==requestVersion\)return/);
 assert.match(source,/window\.clearTimeout\(timeout\)/);
 assert.match(source,/return\(\)=>\{mounted=false;requestVersion\+\+;currentController\?\.abort\(\);window\.clearInterval\(interval\);\}/);
});

test("Eye Lite rejects untrusted or future-dated data",()=>{
 const source=read("src/components/charts/veto-eye-lite-context.tsx");
 assert.match(source,/!obj\.sources\|\|typeof obj\.sources!=="object"/);
 assert.match(source,/!Number\.isSafeInteger\(obj\.asOf\)\|\|obj\.asOf<=0/);
 assert.match(source,/obj\.asOf>Date\.now\(\)\+300_000/);
 assert.match(source,/fetch\("\/api\/eye-lite-context",\{signal:controller\.signal,cache:"no-store"\}\)/);
});
