import assert from "node:assert/strict";
import test from "node:test";
import {SMA_WINDOWS,createSyntheticPriceSeries,smaSignalAt,runSmaLongFlat,runPassiveHold,runSyntheticStrategyExperiment} from "../src/domain/education/strategy-math.ts";

test("synthetic sequence is positive, finite and deterministic",()=>{
  const a=createSyntheticPriceSeries("reversal"),b=createSyntheticPriceSeries("reversal");
  assert.equal(a.length,110);
  assert.deepEqual(a,b);
  assert.ok(a.every(p=>p>0&&Number.isFinite(p)));
});
test("SMA 3 signal at time t uses strictly earlier closes, never close[t] or future",()=>{
  const p=[100,101,102,103,104,105,106,107,108,109,110,111,112];
  assert.equal(smaSignalAt(p,4,3),1);
  const changed=[...p];changed[4]=1;changed[5]=1e9;changed[12]=5;
  assert.equal(smaSignalAt(changed,4,3),1);
  assert.equal(smaSignalAt([100,100,100,100,100,100],4,3),0);
});
test("training parameter selection is independent of changes strictly after split",()=>{
  const a=runSyntheticStrategyExperiment({feeBps:10,trainSharePct:55,regime:"reversal"});
  const b=runSyntheticStrategyExperiment({feeBps:10,trainSharePct:55,regime:"trend"});
  assert.equal(a.splitIndex,b.splitIndex);
  assert.equal(a.selectedWindow,b.selectedWindow);
  assert.deepEqual(a.candidates.map(x=>x.training.gainPct),b.candidates.map(x=>x.training.gainPct));
  assert.notDeepEqual(a.prices.slice(a.splitIndex+2),b.prices.slice(a.splitIndex+2));
});
test("only predefined windows compete, winner comes from training returns",()=>{
  const r=runSyntheticStrategyExperiment({feeBps:5,trainSharePct:60,regime:"reversal"});
  assert.deepEqual(r.candidates.map(x=>x.window),SMA_WINDOWS);
  const max=Math.max(...r.candidates.map(x=>x.training.gainPct));
  assert.ok(Math.abs(r.selectedTraining.gainPct-max)<1e-9);
  assert.equal(r.testStart,r.trainEnd+1);
  assert.equal(r.holdout.firstHoldingIndex,r.testStart);
  assert.equal(r.verdict,"NOT_PROVEN");
});
test("positive fees cannot improve a fixed strategy evaluated on the same prices",()=>{
  const prices=createSyntheticPriceSeries("reversal");
  const free=runSmaLongFlat(prices,3,12,53,0),costly=runSmaLongFlat(prices,3,12,53,70);
  assert.ok(costly.gainPct<=free.gainPct+1e-9);
  assert.equal(free.feePaidUnits,0);
  assert.ok(costly.feePaidUnits>=0);
});
test("buy-and-hold uses same period and pays entry and closing cost",()=>{
  const prices=[100,105,110,112,120];
  const free=runPassiveHold(prices,1,3,0);
  const withFees=runPassiveHold(prices,1,3,10);
  assert.ok(Math.abs(free.gainPct-(120/105-1)*100)<1e-9);
  assert.ok(withFees.gainPct<free.gainPct);
  assert.equal(withFees.positionChanges,2);
});
test("all results have finite returns and bounded drawdowns in the toy model",()=>{
  for(const regime of ["trend","reversal"]){
    for(const feeBps of [0,10,70]){
      const r=runSyntheticStrategyExperiment({feeBps,trainSharePct:65,regime});
      for(const x of [r.selectedTraining,r.holdout,r.trainingBaseline,r.holdoutBaseline]){
        assert.ok(Number.isFinite(x.gainPct));
        assert.ok(Number.isFinite(x.maxDrawdownPct));
        assert.ok(x.maxDrawdownPct>=0);
        assert.equal(x.equityCurve.length,x.positions.length+1);
      }
    }
  }
});
test("output never exposes a calculated real-world edge probability or buy/sell advice",()=>{
  const r=runSyntheticStrategyExperiment({feeBps:10,trainSharePct:60,regime:"trend"});
  assert.equal(r.verdict,"NOT_PROVEN");
  assert.equal(Object.hasOwn(r,"winProbability"),false);
  assert.equal(Object.hasOwn(r,"buySignal"),false);
});
