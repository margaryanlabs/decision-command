import assert from "node:assert/strict";
import test from "node:test";
import { MR04_PROTOCOL, MR04_HYPOTHESES, MR04_PHASE_SHIFTS, screenMr04Hypotheses, exportMr04Evidence } from "../src/domain/research-mr04-hypotheses.ts";
const now=Date.UTC(2026,9,10,16),start=now-3600000;
const b=(at=[])=>Array.from({length:60},(_,i)=>at.includes(i)?1:0);
const observations=({
  BTC:b([1,4,8,15,22,31,34,38,45,52]),
  ETH:b([1,4,8,15,22,31,34,38,45,52]),
  SOL:b([1,4,8,15,22,31,34,38,45,52]),
});
function mr03(values=observations,override={}){
  return {protocol:"veto-mr03-wait-entry-phase-control-v1",status:"EXPLORATORY",
    windowStart:start,windowEnd:now,sourceComplete:true,
    markets:["BTC","ETH","SOL"].map(symbol=>({
      symbol,minuteCells:values[symbol]||b(),
      waitEntryMinutes:(values[symbol]||b()).reduce((a,b)=>a+b,0),
    })),
    pairResults:[],validAlpha:false,tradingEnabled:false,statisticallyValidated:false,
    interpretation:"DESCRIPTIVE_NEGATIVE_CONTROL_ONLY",...override};
}
test("MR04 frozen 3-pair screen reads two retrospective halves and never claims alpha",()=>{
  const r=screenMr04Hypotheses(mr03());
  assert.equal(r.protocol,MR04_PROTOCOL);
  assert.equal(r.status,"SCREENED");
  assert.equal(r.candidates.length,3);
  assert.equal(r.testedComparisons,3);
  assert.equal(r.candidates[0].discovery.observedOverlap,5);
  assert.equal(r.candidates[0].diagnostic.observedOverlap,5);
  assert.equal(r.candidates[0].direction,"CO_ARRIVAL");
  assert.equal(r.candidates[0].status,"RETROSPECTIVE_CONSISTENCY");
  assert.equal(r.candidates[0].rank,1);
  assert.equal(r.phaseOffsets.length,MR04_PHASE_SHIFTS.length);
  assert.equal(r.validatedAlpha,false);
  assert.equal(r.canPromote,false);
  assert.equal(r.statisticallyValidated,false);
  assert.equal(r.preregisteredBeforeObservation,false);
  assert.equal(r.independentHoldout,false);
  assert.equal(r.paperTradingConnected,false);
  assert.equal(r.tradingEnabled,false);
});
test("only first half chooses direction; second half can falsify",()=>{
  const val={...observations,
    ETH:b([1,4,8,15,22,33,36,40,47,54])};
  const r=screenMr04Hypotheses(mr03(val));
  const target=r.candidates.find(x=>x.pair==="BTC-ETH");
  assert.equal(target.direction,"CO_ARRIVAL");
  assert.equal(target.diagnostic.observedOverlap,0);
  assert.equal(target.status,"PATTERN_DISAGREES");
  assert.equal(target.verification,"NOT_INDEPENDENT_OR_PROSPECTIVE");
});
test("no source or SSR keeps data NULL not fake evidence",()=>{
  const connecting=screenMr04Hypotheses(mr03(undefined,{status:"CONNECTING",windowStart:null,windowEnd:null,sourceComplete:false}));
  assert.equal(connecting.status,"CONNECTING");
  assert.ok(connecting.candidates.every(x=>x.discovery===null&&x.rank===null));
  const noSource=screenMr04Hypotheses(mr03(undefined,{sourceComplete:false}));
  assert.equal(noSource.status,"SOURCE_INCOMPLETE");
  assert.ok(noSource.candidates.every(x=>x.diagnostic===null));
});
test("duplicate/invalid/incomplete market minute streams reject the whole source",()=>{
  const original=mr03();
  for(const cases of [
    [...original.markets,original.markets[0]],
    original.markets.slice(0,2),
    original.markets.map((x,i)=>i===1?{...x,minuteCells:b().slice(2)}:x),
    original.markets.map((x,i)=>i===1?{...x,minuteCells:[...b().slice(0,59),null]}:x),
    original.markets.map((x,i)=>i===1?{...x,minuteCells:[...b().slice(0,59),2]}:x),
  ])assert.equal(screenMr04Hypotheses({...original,markets:cases}).status,"SOURCE_INCOMPLETE");
});
test("insufficient event minutes in either observed half cannot get a discovery ranking",()=>{
  const rows={...observations,ETH:b([1,4,8,15,22,31])};
  const r=screenMr04Hypotheses(mr03(rows));
  const eths=r.candidates.filter(x=>x.pair.includes("ETH"));
  assert.ok(eths.every(x=>x.status==="NOT_ASSESSABLE"&&x.rank===null));
  assert.equal(r.candidates.find(x=>x.pair==="BTC-SOL").rank,1);
  const empty=screenMr04Hypotheses(mr03({BTC:b(),ETH:b(),SOL:b()}));
  assert.equal(empty.status,"UNDERPOWERED");
  assert.ok(empty.candidates.every(x=>x.discoveryScore===null&&x.rank===null));
});
test("JSON export preserves observed minute cells and blocks forged promotion authority",()=>{
  const source=mr03(),r=screenMr04Hypotheses(source);
  const p=exportMr04Evidence(source,r);
  assert.equal(p.futureStudyRequired,true);
  assert.equal(p.independentRegistrationVerified,false);
  assert.equal(p.experimentClass,"POST_HOC_CANDIDATE_GENERATION");
  assert.equal(p.sourceMinuteCells[0].minuteCells.length,60);
  assert.equal(p.candidates[0].verification,"NOT_INDEPENDENT_OR_PROSPECTIVE");
  assert.throws(()=>exportMr04Evidence(source,{...r,canPromote:true}),/RESEARCH_AUTHORITY/);
});
