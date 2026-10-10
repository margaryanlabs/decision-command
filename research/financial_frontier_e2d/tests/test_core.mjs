import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { strict as assert } from "node:assert";
import test from "node:test";
import {
  HOUR,hash,assertManifest,parseOkx,featuresAt,predict,
  forecastRecords,evaluate
} from "../core.mjs";
const manifest=JSON.parse(readFileSync(fileURLToPath(
  new URL("../FROZEN_PROTOCOL_2026-10-10.json",import.meta.url)),"utf8"));
const FIRST=Date.parse("2026-10-09T00:00:00Z");
const END=Date.parse("2026-11-10T01:00:00Z");

function mkBars(j=0){
  const rows=[];let px=100+j*7,seed=(12345+j*5555)>>>0;
  const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  for(let k=0;k<769;k++){
    const t=FIRST+k*HOUR,o=px;
    let change=(rng()-.5)*.012;
    if(k%17===0)change+=(rng()>.5?1:-1)*.018;
    px=o*Math.exp(change);
    const h=Math.max(o,px)*1.0015,l=Math.min(o,px)*.9985;
    rows.push([String(t),o.toFixed(8),h.toFixed(8),
      l.toFixed(8),px.toFixed(8),"500","35000",
      (1e6+1e5*Math.sin(k/8+j)).toFixed(4),"1"]);
  }
  return rows;
}
const source=Object.fromEntries(manifest.targets.symbols.map((s,j)=>[s,mkBars(j)]));

test("Frozen E2D contract protects model coefficients and prerequisites",()=>{
  assertManifest(manifest);
  assert.equal(manifest.predictors.frozen_four_factor.coefficients.length,5);
  assert.equal(manifest.targets.window_start_utc,"2026-10-11T00:00:00Z");
  assert.equal(manifest.future_evidence_gate.no_results_before_utc,"2026-11-10T01:00:00Z");
  assert.throws(()=>assertManifest({...manifest,scientific_status:"PROVEN"}),/frozen E2D/);
  const p=predict([1,2,5,0],manifest.predictors.frozen_four_factor);
  assert.ok(p>0 && p<1);
  assert.equal(hash(manifest).length,64);
});
test("No unconfirmed or future source candles, gaps or source tampering",()=>{
  assert.equal(parseOkx(source["XRP-USDT-SWAP"],"XRP",END).length,769);
  assert.throws(()=>parseOkx(source["XRP-USDT-SWAP"],"XRP",FIRST+3*HOUR),/future/);
  const bad=source["XRP-USDT-SWAP"].map(x=>x.slice());
  bad[10][8]="0";
  assert.throws(()=>parseOkx(bad,"XRP",END),/unconfirmed/);
  const broken=source["XRP-USDT-SWAP"].filter((_,i)=>i!==15);
  assert.throws(()=>parseOkx(broken,"XRP",END),/Missing hourly/);
  const conflict=source["XRP-USDT-SWAP"].map(x=>x.slice());
  const duplicate=conflict[5].slice();duplicate[7]="99999999.00";conflict.push(duplicate);
  assert.throws(()=>parseOkx(conflict,"XRP",END),/Conflicting duplicate/);
});
test("Feature computation never reads a future candle",()=>{
  const bars=parseOkx(source["DOGE-USDT-SWAP"],"DOGE",END);
  const current=featuresAt(bars,40);
  const modified=bars.map(x=>({...x}));
  modified[41].c*=2;
  modified[41].h*=2;
  assert.deepEqual(featuresAt(modified,40),current);
  assert.throws(()=>featuresAt(modified,23),/24 hours/);
});
test("Forecast log prohibits future-asof and invalid instruments",()=>{
  assert.throws(()=>forecastRecords(manifest,"XRP-USDT-SWAP",
    source["XRP-USDT-SWAP"],END+HOUR,END),/Future-asof/);
  assert.throws(()=>forecastRecords(manifest,"BTC-USDT-SWAP",
    source["XRP-USDT-SWAP"],END,END),/Forbidden symbol/);
});
test("Full prospective period can be re-scored only as unverified retrospective replay",()=>{
  const rows=manifest.targets.symbols.flatMap(sym=>
    forecastRecords(manifest,sym,source[sym],END,END));
  assert.equal(rows.length,2160);
  assert.equal(rows.filter(x=>x.prospective_attested).length,0);
  assert.throws(()=>evaluate(manifest,rows,source,END-HOUR),/embargo/);
  const result=evaluate(manifest,rows,source,END);
  assert.equal(result.observed_cases,2160);
  assert.equal(result.evidence_class,"RETROSPECTIVE_REPLAY_OF_PRE_FROZEN_MODEL");
  assert.equal(result.scientific_status,"NOT_A_NEW_LAW_OR_TRADING_EDGE");
  assert.ok(result.large_moves>10);
  assert.ok(Number.isFinite(result.four_brier));
  assert.equal(result.delta_ci95_descriptive.length,2);
  assert.equal(result.selected_n+result.unselected_n,2160);
  assert.ok(result.source_manifest_sha256.length===64);
  const altered=rows.map(x=>({...x}));
  altered[0].p_four=.9876;
  assert.throws(()=>evaluate(manifest,altered,source,END),/differs/);
  assert.throws(()=>evaluate(manifest,rows.slice(1),source,END),/Incomplete E2D/);
});
