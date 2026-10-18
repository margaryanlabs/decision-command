import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  aggregateFrictionStudy,isoWeekIdentity,FRICTION_PROTOCOL,
} from "../src/domain/discovery-friction-study.ts";

const sql=readFileSync(new URL("../db/migrations/20261018_veto_discovery_friction_stress_v1.sql",import.meta.url),"utf8");
const panel=readFileSync(new URL("../src/components/public/discovery-friction-panel.tsx",import.meta.url),"utf8");
const page=readFileSync(new URL("../src/components/public/discovery-server-lab.tsx",import.meta.url),"utf8");

function makeCase(id,at="2026-10-18T11:00:00.000Z",pattern="PRICE_DISLOCATION"){
 return {id,symbol:"BTC",pattern,registered_at:at,target_at:new Date(Date.parse(at)+15*60_000).toISOString()};
}
function makeOutcome(id,status="SUPPORTED"){
 return {hypothesis_id:id,status,assessed_at:"2026-10-18T12:00:00.000Z",hypothesis_move_pct:1};
}
function makeRow(id,at="2026-10-18T11:00:00.000Z",tier=25,gross=1){
 const w=isoWeekIdentity(Date.parse(at));
 const net=gross-tier/100;
 return {hypothesis_id:id,protocol:FRICTION_PROTOCOL,friction_bps:tier,
  gross_directional_move_pct:gross,after_assumed_friction_pct:net,
  status:net>0?"ABOVE_ZERO":"NOT_ABOVE_ZERO",
  cohort:w.week%2===0?"VALIDATION_WEEK":"EXPLORATION_WEEK",registered_at:at};
}

test("ISO week partition is UTC-stable, including year-boundary Monday",()=>{
 const a=isoWeekIdentity(Date.parse("2026-10-18T23:50:00Z"));
 const b=isoWeekIdentity(Date.parse("2026-10-19T00:01:00Z"));
 assert.deepEqual({year:a.isoYear,week:a.week,start:a.weekStart},{year:2026,week:42,start:"2026-10-12"});
 assert.deepEqual({year:b.isoYear,week:b.week,start:b.weekStart},{year:2026,week:43,start:"2026-10-19"});
 const edge=isoWeekIdentity(Date.parse("2027-01-01T01:00:00Z"));
 assert.equal(edge.isoYear,2026);
 assert.equal(edge.week,53);
 assert.equal(isoWeekIdentity(Number.NaN),null);
});

test("empty server evidence yields no inferred P&L or independent validation",()=>{
 const a=aggregateFrictionStudy([],[],[]);
 assert.deepEqual(a.map(x=>x.tierBps),[10,25,50]);
 for(const row of a){
   assert.equal(row.observed,0);
   assert.equal(row.descriptiveRate,null);
   assert.equal(row.medianNetPriceMovePct,null);
   assert.equal(row.independentlyValidated,false);
 }
});

test("before 30 unique prospective observations and 3 weeks, rates are hidden",()=>{
 const cases=[makeCase("a"),makeCase("b"),makeCase("c","2026-10-19T00:10:00Z")];
 const outcomes=cases.map(x=>makeOutcome(x.id));
 const rows=[makeRow("a"),makeRow("b","2026-10-18T11:00:00.000Z",25,.2),makeRow("c","2026-10-19T00:10:00Z")];
 const a=aggregateFrictionStudy(cases,outcomes,rows)[1];
 assert.equal(a.observed,3);
 assert.equal(a.aboveZero,2);
 assert.equal(a.notAboveZero,1);
 assert.equal(a.exploration,1);
 assert.equal(a.validation,2);
 assert.equal(a.distinctWeeks,2);
 assert.equal(a.descriptiveRate,null);
 assert.equal(a.medianNetPriceMovePct,null);
});

test("only fully reconciled eligible hypotheses enter descriptive cohort",()=>{
 const cs=[makeCase("pass"),makeCase("missing"),makeCase("abs",undefined,"HIGH_TURNOVER"),
   makeCase("different")];
 const os=[makeOutcome("pass"),makeOutcome("missing","MISSING_FUTURE_QUOTE"),
   makeOutcome("abs"),makeOutcome("different")];
 const rows=[makeRow("pass"),makeRow("pass"),makeRow("missing"),makeRow("abs"),
   {...makeRow("different"),after_assumed_friction_pct:200},
   makeRow("ghost")];
 const a=aggregateFrictionStudy(cs,os,rows)[1];
 assert.equal(a.observed,1);
 assert.equal(a.aboveZero,1);
});

test("at >=30 outcomes across >=3 weeks, show explicitly descriptive proxy only",()=>{
 const dates=["2026-10-05T11:00:00.000Z","2026-10-12T11:00:00.000Z","2026-10-19T11:00:00.000Z"];
 const cases=Array.from({length:36},(_,i)=>makeCase("case-"+i,dates[i%3]));
 const outcomes=cases.map(x=>makeOutcome(x.id));
 const rowSet=cases.map((x,i)=>makeRow(x.id,x.registered_at,10,i%4===0?.02:1));
 const a=aggregateFrictionStudy(cases,outcomes,rowSet)[0];
 assert.equal(a.observed,36);
 assert.equal(a.aboveZero,27);
 assert.equal(a.notAboveZero,9);
 assert.equal(a.distinctWeeks,3);
 assert.equal(a.exploration,24);
 assert.equal(a.validation,12);
 assert.equal(a.descriptiveRate,.75);
 assert.ok(Number.isFinite(a.medianNetPriceMovePct));
 assert.equal(a.independentlyValidated,false);
});

test("a large number of cases within only one week is NOT a ready sample",()=>{
 const cases=Array.from({length:100},(_,i)=>makeCase("oneweek-"+i));
 const outcomes=cases.map(x=>makeOutcome(x.id));
 const rows=cases.map(x=>makeRow(x.id));
 const a=aggregateFrictionStudy(cases,outcomes,rows)[1];
 assert.equal(a.observed,100);
 assert.equal(a.distinctWeeks,1);
 assert.equal(a.sampleReady,false);
 assert.equal(a.descriptiveRate,null);
});

test("DB costs are frozen total friction scenarios and cannot mutate settled rows",()=>{
 assert.match(sql,/friction_bps in \(10,25,50\)/);
 assert.match(sql,/e\.gross_move-b\.friction_bps::double precision\/100\.0/);
 assert.match(sql,/h\.direction in \('UP','DOWN'\)/);
 assert.match(sql,/o\.quote_received_at>=h\.target_at/);
 assert.match(sql,/o\.future_request_id>h\.baseline_request_id/);
 assert.match(sql,/veto_discovery_sr_friction_stress_immutable/);
 assert.match(sql,/alter table public\.veto_discovery_sr_friction_stress enable row level security/);
 assert.match(sql,/revoke all on function public\.veto_discovery_sr_score_friction\(\) from public,anon,authenticated/);
 assert.match(sql,/grant select on public\.veto_discovery_sr_friction_stress to anon,authenticated/);
 assert.doesNotMatch(sql,/grant (?:insert|update|delete)[^;]*anon/i);
 assert.doesNotMatch(sql,/placeOrder|executeTrade|realized_pnl|submit_order/i);
});

test("UI explicitly communicates that stress numbers are NOT real execution, funding or alpha",()=>{
 assert.match(page,/<DiscoveryFrictionPanel cases=\{cases\.rows\} outcomes=\{outcomes\.rows\}/);
 assert.match(panel,/veto_discovery_sr_friction_stress\?select=/);
 assert.match(panel,/NOT actual fees or slippage/);
 assert.match(panel,/NO VALIDATED ALPHA|NOT A TRADE SIGNAL/);
 assert.match(panel,/≥30 observations across ≥3 separate calendar weeks/);
 assert.doesNotMatch(panel,/guaranteedProfit|realizedPnL|placeOrder|executeOrder/);
});
