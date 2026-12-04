import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {v195QuoteSourceCaption} from "../src/domain/veto-charts-v195-quote-presentation.ts";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const read=(name)=>readFileSync(resolve(root,name),"utf8");

test("V195 never describes a closed candle or replay as a live execution quote",()=>{
  for(const ru of [true,false]){
    for(const state of ["replay","stale","error","loading","insufficient"]){
      const label=v195QuoteSourceCaption({state,midEnabled:true,midAvailable:false,ru});
      assert.match(label,/не live|not live/);
    }
  }
});

test("V195 clearly distinguishes real indicative MID from last closed candle",()=>{
  assert.match(v195QuoteSourceCaption({state:"ready",midAvailable:true,midEnabled:true,ru:false}),/Indicative MID · Hyperliquid/);
  assert.match(v195QuoteSourceCaption({state:"ready",midAvailable:true,midEnabled:true,ru:true}),/Ориентир MID · Hyperliquid/);
  assert.match(v195QuoteSourceCaption({state:"ready",midAvailable:false,midEnabled:true,ru:false}),/MID unavailable · closed bar/);
  assert.match(v195QuoteSourceCaption({state:"ready",midAvailable:false,midEnabled:false,ru:false}),/Closed bar · not live/);
});

test("V195 source states are not falsely converted into MID-ready",()=>{
  for(const state of ["error","stale","replay","insufficient","loading"]){
    const label=v195QuoteSourceCaption({state,midAvailable:true,midEnabled:true,ru:false});
    assert.doesNotMatch(label,/Indicative MID/);
  }
});

test("V195 component preserves quote poll, time guards, and separate close reference",()=>{
  const source=read("src/components/charts/veto-live-mid-quote.tsx");
  const market=read("src/components/charts/veto-terminal-v18.tsx");
  const css=read("src/components/charts/veto-charts-v53-mid-guide.css");
  assert.match(source,/const INTERVAL_MS = 8_000/);
  assert.match(source,/const MAX_MID_AGE_MS = INTERVAL_MS \+ REQUEST_LIMIT_MS/);
  assert.match(source,/mid\?\.value \?\? closedPrice/);
  assert.match(source,/data-v195-price-kind="closed"/);
  assert.match(source,/formatVetoPrice\(closedPrice\)/);
  assert.match(source,/dateTime=\{closedUtc \?\? undefined\}/);
  assert.match(source,/\{!mid && <small className="v25-quote-clock"/);
  assert.match(market,/sourceState=\{receipt\.state\}/);
  assert.match(css,/\.v195-closed-reference/);
  assert.match(css,/data-v27-quote-state="stale"/);
  assert.match(css,/data-v27-quote-state="error"/);
});

test("V195 has no order entry, Paper engine or mock trading price",()=>{
  const helper=read("src/domain/veto-charts-v195-quote-presentation.ts");
  assert.doesNotMatch(helper,/fetch\(|random\(|order\(|buy\(|sell\(/i);
});
