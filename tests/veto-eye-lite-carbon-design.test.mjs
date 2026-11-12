import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const file=(name)=>readFileSync(new URL("../src/components/charts/"+name,import.meta.url),"utf8");
const page=file("veto-eye-lite.tsx");
const bar=file("veto-eye-market-lens.tsx");
const brief=file("veto-eye-trader-brief.tsx");
const css=file("veto-eye-carbon.css");

test("VETO Eye Lite alone imports the carbon theme after prior styles",()=>{
  assert.match(page,/import "\.\/veto-eye-market-directory\.css";\s*import "\.\/veto-eye-carbon\.css";/);
  assert.match(page,/data-veto-eye-lite="market-intelligence-v6"/);
  assert.ok(css.includes('.vel-shell[data-veto-eye-lite="market-intelligence-v6"]'));
  assert.ok(!css.includes("body{"));
});
test("Market tape shows a wider genuine sample without synthetic prices",()=>{
  assert.match(bar,/const live=report\.markets\.filter/);
  assert.match(bar,/return \[\.\.\.new Set\(\[\.\.\.preferred,\.\.\.leaders\]\)\]\.slice\(0,12\)/);
  assert.match(bar,/data-view="market-tape"/);
  assert.match(bar,/!featured\.length/);
  assert.match(bar,/markets\.map\(item=>/);
  assert.match(bar,/report\.markets\.length/);
});
test("No burgundy canvas; brand is limited to an action highlight",()=>{
  assert.match(css,/background:#030405!important/);
  assert.match(css,/background:#0b0e12!important/);
  assert.match(css,/\.vel-mkt-assets>button\[data-active=true\]/);
  assert.ok(!css.includes("background:#28141f"));
  assert.match(css,/\(pointer:coarse\)/);
});
test("Semantic priority, categories, source evidence and authenticity survive",()=>{
  assert.match(brief,/data-topic=\{tag\}/);
  assert.match(brief,/data-topic=\{x\.topic\}/);
  for(const topic of ["CRYPTO","CENTRAL_BANK","GEOPOLITICS","ENERGY","EQUITIES","SECURITY"])
    assert.ok(css.includes("data-topic="+topic),topic);
  assert.match(brief,/priorityTagName\(tag,ru\)/);
  assert.match(brief,/article\.url\.startsWith\("https:\/\/"\)/);
});
