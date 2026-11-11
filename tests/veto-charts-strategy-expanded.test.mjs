import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decodeExpandedCapture,uncertainty,adjustedSignTest} from "../scripts/veto-strategy-expanded-research.mjs";
import {validateStrategies,VALIDATION_COST_PRESETS} from "../src/domain/veto-charts-v113-validation.ts";
import {observeDonchianResearch} from "../src/domain/veto-charts-donchian-research.ts";
import {createStrategyDatasetReceipt,buildStrategyResearchPassport} from "../src/domain/veto-charts-strategy-passport.ts";
const capture=JSON.parse(readFileSync(new URL("./fixtures/strategy-registry-expanded/btc-1h-20260601-20261019.json",import.meta.url)));
const all=decodeExpandedCapture(capture,"BTC"),bars=all.slice(0,480),asOf=bars.at(-1).closeTime+1;
const options={symbol:"BTC",interval:"1h",asOf,costs:VALIDATION_COST_PRESETS.base,includeDonchian:true};
test("expanded capture requires exact immutable identity, hash, chronology and full coverage",()=>{
 assert.equal(all.length,3360);
 for(const mutate of [c=>c.rows.pop(),c=>c.protocolId="OTHER",c=>c.rows[1].c="NaN",c=>c.request.req.coin="ETH",
  c=>c.rows[200].t++,c=>c.rowsSha256="f".repeat(64)]){
  const bad=structuredClone(capture);mutate(bad);
  assert.throws(()=>decodeExpandedCapture(bad,"BTC"));
 }
});
test("bounded parameter sensitivity retains original nominal signals and cannot masquerade as canonical evidence",async()=>{
 const nominal=validateStrategies(bars,options);
 const receipt=await createStrategyDatasetReceipt(bars,{source:"HYPERLIQUID_PUBLIC_INFO",symbol:"BTC",interval:"1h",asOf});
 for(const channelBars of [18,20,22])for(const minimumAdx of [21,23,25]){
  const variant={channelBars,minimumAdx};
  const report=validateStrategies(bars,{...options,researchVariant:variant});
  assert.equal(report.status,"RESEARCH_ONLY");
  assert.match(report.strategyVersions.DONCHIAN_20,/:research-channel/);
  assert.equal((await buildStrategyResearchPassport(report,receipt,{candles:bars})).state,"WITHHELD");
  if(channelBars===20&&minimumAdx===23)
   assert.deepEqual(report.results,nominal.results,"default strategy remains the frozen source rules");
  const changed=structuredClone(bars);changed.at(-1).close*=1.1;changed.at(-1).high=Math.max(changed.at(-1).high,changed.at(-1).close);
  const future=validateStrategies(changed,{...options,researchVariant:variant});
  assert.deepEqual(report.results.find(r=>r.strategy==="DONCHIAN_20").folds.slice(0,2),
   future.results.find(r=>r.strategy==="DONCHIAN_20").folds.slice(0,2),"later bars never change earlier folds");
 }
 for(const variant of [{channelBars:5,minimumAdx:23},{channelBars:20,minimumAdx:0},{channelBars:20,minimumAdx:23,aiScore:1}]){
  assert.equal(validateStrategies(bars,{...options,researchVariant:variant}).reason,"UNSUPPORTED_RESEARCH_VARIANT");
  assert.equal(observeDonchianResearch(bars,asOf,variant).action,"VETO");
 }
});
test("reported drawdown includes mandatory final liquidation costs on a flat synthetic UNIT path",()=>{
 // SYNTHETIC UNIT DATA ONLY. Constant prices isolate final fee/funding omission.
 const synthetic=Array.from({length:480},(_,i)=>({openTime:Date.UTC(2026,0,1)+i*3600000,
  closeTime:Date.UTC(2026,0,1)+(i+1)*3600000-1,open:100,high:100,low:100,close:100,volume:1,trades:1}));
 const report=validateStrategies(synthetic,{...options,asOf:synthetic.at(-1).closeTime+1,costs:VALIDATION_COST_PRESETS.extreme});
 const baseline=report.results.find(r=>r.strategy==="BUY_HOLD");
 for(const f of baseline.folds){
  assert.ok(f.returnPct<0);assert.ok(f.maxDrawdownPct>=-f.returnPct-1e-9);
 }
});
test("uncertainty is reproducible, retains losses and never confers admission",()=>{
 assert.deepEqual(uncertainty([-2,-1,-3,-4],"fixed"),uncertainty([-2,-1,-3,-4],"fixed"));
 assert.ok(uncertainty([-2,-1,-3,-4],"fixed").exploratory95[1]<0);
 const p=adjustedSignTest([1,2,3,4]);
 assert.equal(p.oneSidedExploratoryP,1/16);assert.equal(p.bonferroniP,1);assert.equal(p.confirmsEdge,false);
 assert.throws(()=>uncertainty([NaN],"bad"));assert.throws(()=>adjustedSignTest([]));
});
