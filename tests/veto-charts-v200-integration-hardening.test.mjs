import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {v200ClosedBarUtc} from "../src/domain/veto-charts-v200-source-time.ts";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const read=(path)=>readFileSync(resolve(root,path),"utf8");

test("V200 valid closed-candle UTC remains exact",()=>{
  for(const millis of [0,1794744000000,1731639600000]){
    assert.equal(v200ClosedBarUtc(millis),new Date(millis).toISOString());
  }
});

test("V200 null, non-finite and out-of-range milliseconds fail closed",()=>{
  for(const millis of [null,NaN,Infinity,-Infinity,8_640_000_000_000_001,-8_640_000_000_000_001,1e20,-1e20]){
    assert.equal(v200ClosedBarUtc(millis),null);
  }
});

test("V200 valid boundary dates remain supported",()=>{
  assert.equal(v200ClosedBarUtc(8_640_000_000_000_000),
    "+275760-09-13T00:00:00.000Z");
  assert.equal(v200ClosedBarUtc(-8_640_000_000_000_000),
    "-271821-04-20T00:00:00.000Z");
});

test("V200 integrated quote guards external epoch before ISO rendering",()=>{
  const quote=read("src/components/charts/veto-live-mid-quote.tsx");
  assert.match(quote,/import \{v200ClosedBarUtc\} from/);
  assert.match(quote,/const closedUtc = v200ClosedBarUtc\(closedAt\);/);
  assert.doesNotMatch(quote,/new Date\(closedAt\)\.toISOString\(\)/);
  assert.match(quote,/data-v195-price-kind="closed"/);
  assert.match(quote,/dateTime=\{closedUtc \?\? undefined\}/);
});

test("V200 mobile More uses boolean setter, not React state updater",()=>{
  const terminal=read("src/components/charts/veto-terminal-v18.tsx");
  assert.match(terminal,/onSecondaryOpenChange\?:\(open:boolean\)=>void/);
  assert.match(terminal,/const setMoreOpen=onSecondaryOpenChange/);
  assert.match(terminal,/onClick=\{\(\)=>\{setMenuOpen\(false\);setMoreOpen\(!moreOpen\);\}\}/);
  assert.doesNotMatch(terminal,/setMoreOpen\(\s*\w+\s*=>/);
  assert.match(terminal,/v198ChartMoreActions\(researchOnly\)/);
});

test("V200 preserves all five source-bound UX modules and no order authority",()=>{
  const charts=read("src/components/charts/veto-charts-experience.tsx");
  const decision=read("src/domain/veto-charts-v196-decision-readout.ts");
  const paper=read("src/components/charts/veto-auto-paper-live.tsx");
  assert.match(charts,/veto-charts-v194-mobile-clarity\.css/);
  assert.match(charts,/veto-charts-v197-overlay-arbitration\.css/);
  assert.match(charts,/veto-charts-v198-mobile-command-bar\.css/);
  assert.match(decision,/admitsTrade:false/);
  assert.match(paper,/veto-auto-paper-v194-mobile-ledger\.css/);
  assert.doesNotMatch(read("src/domain/veto-charts-v200-source-time.ts"),/fetch\(|createOrder|supabase|placeOrder/i);
});
