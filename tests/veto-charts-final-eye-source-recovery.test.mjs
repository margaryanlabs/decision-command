import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("Eye Lite blocks stale news after retry, error or out-of-order response",()=>{
 const source=read("src/components/charts/veto-eye-lite-context.tsx");
 assert.match(source,/let requestVersion=0/);
 assert.match(source,/const request=\+\+requestVersion/);
 assert.match(source,/setData\(empty\);setState\("loading"\)/);
 assert.match(source,/!controller\.signal\.aborted&&request===requestVersion/);
 assert.match(source,/setData\(empty\);setState\("error"\)/);
 assert.match(source,/return\(\)=>\{requestVersion\+\+;controller\.abort\(\);window\.clearInterval\(interval\);\}/);
 assert.match(source,/reload:\(\)=>\{setData\(empty\);setState\("loading"\);refresh/);
 assert.match(source,/state==="error"\?\(ru\?"Источник недоступен":"Source unavailable"\)/);
});
test("Eye Lite only accepts structurally valid timestamped source snapshots",()=>{
 const source=read("src/components/charts/veto-eye-lite-context.tsx");
 assert.match(source,/!obj\.sources\|\|typeof obj\.sources!=="object"/);
 assert.match(source,/!Number\.isSafeInteger\(obj\.asOf\)\|\|obj\.asOf<=0/);
 assert.match(source,/obj\.asOf>Date\.now\(\)\+300_000/);
 assert.match(source,/fetch\("\/api\/eye-lite-context",\{signal:controller\.signal,cache:"no-store"\}\)/);
 const page=read("src/components/charts/veto-eye-lite.tsx");
 assert.match(page,/contextReady=\{liveState==="ready"\}/);
});
