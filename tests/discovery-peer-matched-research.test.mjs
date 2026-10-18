import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { summarizeDiscoveryResearch, wilson95 } from "../src/domain/discovery-research-scorecard.ts";

const sql=readFileSync(new URL("../db/migrations/20261018_veto_peer_matched_benchmark_v1.sql",import.meta.url),"utf8");
const panel=readFileSync(new URL("../src/components/public/discovery-peer-scorecards.tsx",import.meta.url),"utf8");
const parent=readFileSync(new URL("../src/components/public/discovery-server-lab.tsx",import.meta.url),"utf8");
const c=(id,pattern="PRICE_DISLOCATION")=>({id,symbol:"BTC",pattern,registered_at:"2026-10-18T01:00:00Z",target_at:"2026-10-18T01:15:00Z"});
const o=(hypothesis_id,status)=>({hypothesis_id,status,assessed_at:"2026-10-18T01:18:00Z",hypothesis_move_pct:1.3});
const b=(hypothesis_id,excess,matched=15)=>({
 hypothesis_id,evaluation:matched>=8?"PAIRED":"INSUFFICIENT_PEERS",
 baseline_peer_count:23,matched_peer_count:matched,
 peer_median_move_pct:matched>=8?.3:null,target_move_pct:1.3,
 relative_move_pct:matched>=8?excess:null,assessed_at:"2026-10-18T01:18:00Z",
});

test("Wilson uncertainty is descriptive, bounded, and unavailable for zero outcomes",()=>{
 assert.equal(wilson95(0,0),null);
 assert.equal(wilson95(2,1),null);
 assert.equal(wilson95(-1,1),null);
 const x=wilson95(15,30);
 assert.ok(x&&x.low<.5&&x.high>.5);
 assert.ok(x.low>.30 && x.high<.70);
 const none=wilson95(0,30),all=wilson95(30,30);
 assert.equal(none.low,0);
 assert.ok(Math.abs(all.high-1)<1e-12);
 assert.ok(none.high>.10&&all.low<.90);
});

test("empty research never invents hit rate, peer alpha, or observed evidence",()=>{
 const [all,...protocols]=summarizeDiscoveryResearch([],[],[]);
 assert.equal(protocols.length,3);
 assert.equal(all.registered,0);
 assert.equal(all.observedSupport,null);
 assert.equal(all.medianExcessMovePct,null);
 assert.equal(all.followupCoverage,null);
 assert.equal(all.independentValidated,false);
});

test("scorecard distinguishes mature, missing, pending and unsupported outcomes",()=>{
 const cases=[c("s"),c("f"),c("m"),c("p"),c("other","FUNDING_PRESSURE")];
 const outcomes=[o("s","SUPPORTED"),o("f","NOT_SUPPORTED"),o("m","MISSING_FUTURE_QUOTE"),o("other","SUPPORTED")];
 const controls=[b("s",.4),b("f",-.2),b("other",.6,4)];
 const result=summarizeDiscoveryResearch(cases,outcomes,controls);
 const all=result[0],price=result[1],funding=result[2];
 assert.equal(all.registered,5);
 assert.equal(all.observed,3);
 assert.equal(all.supported,2);
 assert.equal(all.unsupported,1);
 assert.equal(all.pending,1);
 assert.equal(all.missing,1);
 assert.equal(all.paired,2);
 assert.equal(all.insufficientPeers,1);
 assert.equal(all.followupCoverage,3/4);
 assert.ok(Math.abs(all.medianExcessMovePct-.1)<1e-8);
 assert.equal(all.observedSupport,null); // 3 is not scientific sample size
 assert.equal(all.independentValidated,false);
 assert.equal(price.observed,2);
 assert.equal(price.missing,1);
 assert.equal(funding.insufficientPeers,1);
});

test("unsupported or missing results cannot be converted into paired successes",()=>{
 const cases=[c("missing"),c("incomplete"),c("pending")];
 const outcomes=[o("missing","MISSING_FUTURE_QUOTE"),o("incomplete","SUPPORTED")];
 const bogus=[b("missing",10),b("incomplete",9,3),b("pending",8)];
 const [all]=summarizeDiscoveryResearch(cases,outcomes,bogus);
 assert.equal(all.paired,0);
 assert.equal(all.missing,1);
 assert.equal(all.insufficientPeers,1);
 assert.equal(all.observed,1);
 assert.equal(all.medianExcessMovePct,null);
});

test("peer benchmark can only use baseline-eligible assets and SAME future request ID",()=>{
 assert.match(sql,/b\.request_id=u\.baseline_request_id/);
 assert.match(sql,/b\.symbol<>u\.symbol/);
 assert.match(sql,/b\.volume24h_usd>=5000000 and b\.oi_usd>=2000000/);
 assert.match(sql,/fut\.request_id=u\.future_request_id and fut\.symbol=b\.symbol/);
 assert.match(sql,/o\.status in \('SUPPORTED','NOT_SUPPORTED'\)/);
 assert.match(sql,/percentile_cont\(\.5\)/);
 assert.match(sql,/matched_peers>=8/);
 assert.match(sql,/not exists \(/);
 assert.match(sql,/on conflict \(hypothesis_id\) do nothing/);
});

test("peer evidence is immutable, publicly READABLE and not publicly writable",()=>{
 assert.match(sql,/alter table public\.veto_discovery_sr_peer_benchmarks enable row level security/);
 assert.match(sql,/revoke all on public\.veto_discovery_sr_peer_benchmarks from public,anon,authenticated/);
 assert.match(sql,/grant select on public\.veto_discovery_sr_peer_benchmarks to anon,authenticated/);
 assert.match(sql,/veto_discovery_sr_peer_benchmark_immutable/);
 assert.match(sql,/revoke all on function public\.veto_discovery_sr_score_peers\(\) from public,anon,authenticated/);
 assert.doesNotMatch(sql,/place_order|submit_order|trade_execution|auto_trade|demo_mode/i);
});

test("UI separates peer price evidence from trading performance claims",()=>{
 assert.match(parent,/<DiscoveryPeerScorecards cases=\{cases\.rows\} outcomes=\{outcomes\.rows\}/);
 assert.match(panel,/veto_discovery_sr_peer_benchmarks\?select=/);
 assert.match(panel,/NOT a probability of winning/);
 assert.match(panel,/NO VALIDATED ALPHA/);
 assert.match(panel,/independent holdout/);
 assert.match(panel,/N < 30/);
 assert.doesNotMatch(panel,/guaranteed_profit|order_execution|profitable_decisions/);
});
