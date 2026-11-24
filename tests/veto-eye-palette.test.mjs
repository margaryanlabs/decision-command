import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=name=>readFileSync(new URL("../src/components/charts/veto-eye-"+name+".css",import.meta.url),"utf8");
const modules=["global-research","market-pulse","challenge-desk","historical-analogs","impact-graph","official-macro","relationship-lab","research-run","world-brief","carbon","v161-neutral"];
const allowed=new Set(["#681a2b","#72b58a","#df7777"]);
test("EYE research modules reject non-neutral unapproved hex colors",()=>{
  for(const name of modules){
    const css=read(name);
    for(const match of css.matchAll(/#[a-fA-F0-9]{6}(?:[a-fA-F0-9]{2})?\b/g)){
      const h=match[0].toLowerCase();
      const channels=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
      assert.ok(Math.max(...channels)-Math.min(...channels)<=4||allowed.has(h),name+": "+h);
    }
    assert.equal(css.split("{").length,css.split("}").length,name+": CSS blocks");
  }
});
test("market up and down retain their semantic colors",()=>{
  for(const name of ["market-pulse","historical-analogs"]){
    const css=read(name);
    assert.match(css,/data-direction=up[^{}]*\{color:#72b58a\}/);
    assert.match(css,/data-direction=down[^{}]*\{color:#df7777\}/);
  }
});
test("selected research lens has graphite surface and the VETO accent",()=>{
  assert.match(read("global-research"),/\.vel-global-lane\[data-active=true\]\{background:var\(--eye-raised\);border-color:var\(--eye-accent\)/);
});
