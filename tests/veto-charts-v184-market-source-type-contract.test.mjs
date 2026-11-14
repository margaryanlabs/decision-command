import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(path)=>readFileSync(new URL(path,import.meta.url),"utf8");

test("outer Charts terminal omits unknown catalog sources instead of passing undefined",()=>{
 const src=read("../src/components/charts/veto-charts-experience.tsx");
 assert.match(src,/\.\.\.\(catalogSources === undefined \? \{\} : \{catalogSources\}\)/);
 assert.doesNotMatch(src,/catalogSources=\{catalogSources\}/);
});
test("inner market picker also omits undefined sources under exactOptionalPropertyTypes",()=>{
 const src=read("../src/components/charts/veto-terminal-v18.tsx");
 assert.match(src,/\.\.\.\(catalogSources === undefined \? \{\} : \{sources: catalogSources\}\)/);
 assert.doesNotMatch(src,/sources=\{catalogSources\}/);
});
test("post-await quote abort guard checks visibility dynamically",()=>{
 const src=read("../src/components/charts/veto-live-mid-quote.tsx");
 const awaited=src.indexOf("const value = await Promise.race(");
 const dynamic=src.indexOf("request.signal.aborted || document.hidden",awaited);
 const setQuote=src.indexOf("setQuote(previous =>",awaited);
 assert.ok(awaited>0&&dynamic>awaited&&setQuote>dynamic);
 assert.match(src,/document\.visibilityState === "hidden"/); // initial poll guard remains
 assert.match(src,/document\.addEventListener\("visibilitychange", resume\)/);
});
