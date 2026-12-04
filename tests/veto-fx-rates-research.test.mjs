import test from "node:test";
import assert from "node:assert/strict";
import {researchFx,researchTreasuryCurve} from "../src/domain/veto-fx-rates-research.ts";
const day=86400000,cutoffMs=Date.parse("2026-12-01T12:00:00Z"),availableMs=cutoffMs-3600000,observedMs=Date.parse("2026-11-30T00:00:00Z"),receiptId="a".repeat(64);
const id="fx:otc:USD-JPY";
const ctx={version:"financial-context-v1",instrument:{id,kind:"fx_pair",symbol:"USDJPY",baseCurrency:"USD",currency:"JPY"},cutoffMs,dataState:"OBSERVED",authorizesTrade:false,
 observation:{instrumentId:id,source:"ECB_REFERENCE",observationKind:"REFERENCE",interval:null,evidenceId:receiptId,observedMs,availableMs}};
const e={instrumentId:id,source:"ECB_REFERENCE",receiptId,observedMs,availableMs,rows:[{date:"2026-11-27",rates:{USD:1.1,JPY:165}},{date:"2026-11-30",rates:{USD:1.1,JPY:170.5}}]};
test("same-day ECB cross rate preserves base/quote identity",()=>{
 const r=researchFx(ctx,e);assert.equal(r.state,"OBSERVED");assert.ok(Math.abs(r.rate-155)<1e-10);assert.ok(Math.abs(r.changePct-100/30)<1e-10);
 assert.equal(r.baseCurrency,"USD");assert.equal(r.quoteCurrency,"JPY");assert.equal(r.authorizesTrade,false);
});
test("missing legs and wrong/future rows cannot yield rates",()=>{
 for(const rows of [[{date:"2026-11-30",rates:{JPY:170.5}}],[...e.rows,{date:"2026-12-02",rates:{USD:1.1,JPY:170.5}}],[...e.rows,e.rows[1]],[]])
  assert.equal(researchFx(ctx,{...e,rows}).reason,"INVALID_SERIES");
 assert.equal(researchFx(ctx,{...e,availableMs:cutoffMs+1}).reason,"UNVERIFIED_RECEIPT");
 assert.equal(researchFx({...ctx,instrument:{...ctx.instrument,currency:"EUR"}},e).reason,"INVALID_SCOPE");
});
const fact={source:"treasury_yields",metric:"US_TREASURY_10Y_2Y",quality:"VALIDATED_SOURCE_SCHEMA",observation_period:"2026-11-30",captured_ms:availableMs,available_at_ms:availableMs,evidence_id:receiptId,values:{two_year_pct:"4.50",ten_year_pct:"4.00",spread_bps:"-50"}};
const scope={asOfMs:cutoffMs,artifactId:"b".repeat(64),fact};
test("Treasury slope in basis points, not bond price or policy rate",()=>{
 const r=researchTreasuryCurve(scope);assert.equal(r.state,"OBSERVED");assert.equal(r.spreadBps,-50);assert.equal(r.shape,"INVERTED");
 assert.equal(r.twoYearPct,4.5);assert.equal(r.tenYearPct,4);assert.equal(r.authorizesTrade,false);
 for(const [ten,spread,shape] of [["4.50","0","FLAT"],["5.00","50","POSITIVE"]])
  assert.equal(researchTreasuryCurve({...scope,fact:{...fact,values:{...fact.values,ten_year_pct:ten,spread_bps:spread}}}).shape,shape);
});
test("Treasury receipt age, chronology and arithmetic fail closed",()=>{
 for(const f of [{...fact,captured_ms:cutoffMs+1,available_at_ms:cutoffMs+1},{...fact,observation_period:"2026-12-02"},{...fact,captured_ms:cutoffMs-3*day,available_at_ms:cutoffMs-3*day}])
  assert.equal(researchTreasuryCurve({...scope,fact:f}).reason,"UNVERIFIED_RECEIPT");
 assert.equal(researchTreasuryCurve({...scope,fact:{...fact,values:{...fact.values,spread_bps:"50"}}}).reason,"INVALID_YIELDS");
 assert.equal(researchTreasuryCurve({...scope,fact:null}).reason,"MISSING_EVIDENCE");
});
