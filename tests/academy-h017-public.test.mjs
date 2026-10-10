import assert from "node:assert/strict";
import test from "node:test";
import {parseH017Report,h017Review} from "../src/domain/education/h017-public.ts";

const P="2026-10-10T14:00:00.000Z",F="2026-10-10T14:34:00.000Z",
  O="2026-10-10T14:35:04.000Z";
function example(){
  return {
    schemaVersion:1,experimentKey:"H017_BTC_20261010_01",
    sourceRunKey:"VETO_BTC_FWD_20261010_01",
    protocol:"financial-frontier-h017-v1",
    hypothesis:"H017_BTC_VOLATILITY_ADAPTIVE_8_VS_32",
    symbol:"BTC",sourceClass:"VETO_FEATURE_SNAPSHOTS_UNVERIFIED",
    preregisteredAt:P,primaryMetric:"PAIRED_MSE_OF_NEXT_ABS_LOG_RETURN_BPS",
    metricDirection:"HIGHER_DELTA_FAVORS_CHALLENGER",
    baselineWindow:32,challengerWindow:8,
    minScoredForecasts:1000,minObservationDays:7,
    sourceAuthenticity:"NOT_INDEPENDENTLY_ATTESTED",
    researchAuthority:"NOT_VALIDATED",liveTradingEnabled:false,
    forecastCount:1,scoredCount:1,censoredCount:0,missedWorkerCount:0,
    meanBaselineSquaredErrorBps2:4,meanChallengerSquaredErrorBps2:1,
    observedDeltaBps2:3,lastForecastTs:F,
    lastFrozenForecast:{forecastTs:F,referencePrice:80000,baselineBps:8,challengerBps:5},
    recentResults:[{
      forecastTs:F,outcomeTs:O,status:"SCORED",
      actualAbsBps:6,baselineBps:8,challengerBps:5,deltaBps2:3,
    }],
  };
}
test("public H017 admits only an explicitly preregistered research-only protocol",()=>{
  const s=parseH017Report(example());
  assert.equal(s.scoredCount,1);
  assert.equal(s.observedDeltaBps2,3);
  const gate=h017Review(s,Date.parse(O));
  assert.equal(gate.stage,"COLLECTING");
  assert.equal(gate.allowedToClaimEdge,false);
});
test("spoofing research validation, broker permission or data attestation fails closed",()=>{
  for(const mod of [
    {researchAuthority:"VALIDATED"},{liveTradingEnabled:true},
    {sourceAuthenticity:"EXCHANGE_SIGNED"},{protocol:"h017-v2"},
    {sourceClass:"KNOWN_TRADABLE"},{baselineWindow:20},
    {minScoredForecasts:2},{primaryMetric:"TRADING_PROFIT"},
  ])assert.throws(()=>parseH017Report({...example(),...mod}),/H017_PROTOCOL_MISMATCH/);
});
test("chronology cannot show an outcome before its frozen forecast",()=>{
  const s=example();
  s.recentResults[0].outcomeTs=P;
  assert.throws(()=>parseH017Report(s),/CHRONOLOGY/);
  const next=example();next.recentResults[0].forecastTs=P;
  assert.throws(()=>parseH017Report(next),/CHRONOLOGY/);
});
test("censored missing observation is not a fake negative or positive result",()=>{
  const s=example();s.scoredCount=0;s.censoredCount=1;
  s.meanBaselineSquaredErrorBps2=null;
  s.meanChallengerSquaredErrorBps2=null;s.observedDeltaBps2=null;
  s.recentResults[0].status="GAP_CENSORED";
  s.recentResults[0].actualAbsBps=null;s.recentResults[0].deltaBps2=null;
  assert.equal(parseH017Report(s).recentResults[0].deltaBps2,null);
  s.recentResults[0].deltaBps2=0;
  assert.throws(()=>parseH017Report(s),/CENSORED/);
});
test("1000 scores and 7 days only permit DESCRIPTIVE_ONLY, never proven edge",()=>{
  const s=example();
  s.forecastCount=1100;s.scoredCount=1000;s.censoredCount=10;
  const x=parseH017Report(s);
  const late=h017Review(x,Date.parse(P)+8*86400000);
  assert.equal(late.stage,"DESCRIPTIVE_ONLY");
  assert.equal(late.eligible,true);
  assert.equal(late.allowedToClaimEdge,false);
  const early=h017Review(x,Date.parse(P)+86400000);
  assert.equal(early.stage,"COLLECTING");
});
test("unregistered hypothesis yields stand-by and no invented performance",()=>{
  assert.equal(h017Review(null).stage,"AWAITING_REGISTRATION");
  assert.equal(h017Review(null).allowedToClaimEdge,false);
  const s=example();s.forecastCount=0;s.scoredCount=0;
  s.lastFrozenForecast=null;s.lastForecastTs=null;s.recentResults=[];
  s.meanBaselineSquaredErrorBps2=null;s.meanChallengerSquaredErrorBps2=null;
  s.observedDeltaBps2=null;
  assert.equal(h017Review(parseH017Report(s)).stage,"WARMING_UP");
});

test("H017 distinguishes worker-offline missed observations from ordinary gap censorship",()=>{
  const s=example();s.scoredCount=0;s.censoredCount=1;s.missedWorkerCount=1;
  s.meanBaselineSquaredErrorBps2=null;
  s.meanChallengerSquaredErrorBps2=null;s.observedDeltaBps2=null;
  s.recentResults[0].status="MISSED_WORKER_CENSORED";
  s.recentResults[0].outcomeTs="2026-10-10T14:40:00Z";
  s.recentResults[0].actualAbsBps=null;s.recentResults[0].deltaBps2=null;
  const x=parseH017Report(s);
  assert.equal(x.missedWorkerCount,1);
  assert.equal(x.recentResults[0].status,"MISSED_WORKER_CENSORED");
  assert.equal(h017Review(x,Date.parse(P)+8*86400000).stage,"DATA_QUALITY_HOLD");
  assert.equal(h017Review(x,Date.parse(P)+8*86400000).allowedToClaimEdge,false);
  s.recentResults[0].deltaBps2=1;
  assert.throws(()=>parseH017Report(s),/CENSORED/);
});

test("H017 high performance still cannot clear withheld worker-downtime evidence",()=>{
  const s=example();s.forecastCount=1110;s.scoredCount=1000;
  s.censoredCount=10;s.missedWorkerCount=3;
  const r=h017Review(parseH017Report(s),Date.parse(P)+10*86400000);
  assert.equal(r.stage,"DATA_QUALITY_HOLD");
  assert.equal(r.allowedToClaimEdge,false);
  s.missedWorkerCount=11;
  assert.throws(()=>parseH017Report(s),/PROTOCOL_MISMATCH/);
});
