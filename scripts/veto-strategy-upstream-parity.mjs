/** Compare only Long signals against the immutable PR #754 source. No copies
 * of the upstream trading engine are shipped or invoked by Charts. */
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
import {decodeExpandedCapture} from "./veto-strategy-expanded-research.mjs";
import {decodeResearchCapture} from "./veto-strategy-research.mjs";
import {observeDonchianResearch} from "../src/domain/veto-charts-donchian-research.ts";
import {PR754_COMMIT} from "../src/domain/veto-charts-strategy-registry.ts";
const file=resolve(process.argv[2]||"");
const sha=createHash("sha256").update(readFileSync(file)).digest("hex");
assert.equal(sha,"2bb1330d6664bb6a2bc71ce50aab93c739d81d7dd076808a377396e4b69e6554",
  "Only the pinned upstream source may be imported for parity review");
const {strategySignal}=await import(pathToFileURL(file).href);
const cases=[];
for(const symbol of ["BTC","ETH"])for(const expanded of [false,true]){
 const path=expanded?`tests/fixtures/strategy-registry-expanded/${symbol.toLowerCase()}-1h-20260601-20261019.json`:
  `tests/fixtures/strategy-registry/hyperliquid-${symbol.toLowerCase()}-1h-20261111.json`;
 const capture=JSON.parse(readFileSync(path));
 const source=expanded?decodeExpandedCapture(capture,symbol):decodeResearchCapture(capture,symbol);
 const cutoff=capture.request.req.endTime+(expanded?1:0);
 const bars=source.filter(b=>b.closeTime<cutoff);
 let longSignals=0;
 for(let i=0;i<bars.length;i++){
  const history=bars.slice(0,i+1),at=bars[i].closeTime+1;
  const original=strategySignal(history.map(b=>({coin:symbol,t:b.openTime,T:b.closeTime,
   o:b.open,h:b.high,l:b.low,c:b.close,v:b.volume})),"DONCHIAN_20");
  const actual=observeDonchianResearch(history,at).action==="LONG",expected=original?.side==="LONG";
  assert.equal(actual,expected,`${symbol} ${path} closed prefix ${i+1}`);
  if(actual)longSignals++;
 }
 cases.push({symbol,path,prefixes:bars.length,longSignals,divergences:0});
}
const evidence={upstreamCommit:PR754_COMMIT,upstreamFile:"src/lib/paper/strategies.ts",
 upstreamSha256:sha,status:"LONG_SIGNAL_PARITY_ONLY",cases,
 limitations:["DOES_NOT_COMPARE_SHORTS_SIZING_EXITS_OR_PERFORMANCE","NOT_INDEPENDENT_STRATEGY_QUALIFICATION"]};
writeFileSync("docs/charts-release/evidence/donchian-source-parity-20261111.json",JSON.stringify(evidence,null,2)+"\n");
console.log(JSON.stringify(evidence,null,2));
