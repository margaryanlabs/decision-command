import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {advanceHelixPaper} from "../src/domain/veto-helix-paper-simulator.ts";
import {parseHelixBoundRisk} from "../src/domain/veto-helix-runtime-risk.ts";

const T=1_800_000_000_000;
const run=(patch={})=>({
  runId:"a0000000-0000-4000-8000-000000000131",
  ownerId:"90000000-0000-4000-8000-000000000131",
  symbol:"BTC",status:"RUNNING",source:"BINANCE_USDM_CAPTURED_BOOK",
  initialUsd:10_000,balanceUsd:10_000,highWaterUsd:10_000,
  dayStartEquityUsd:10_000,dayUtc:Math.floor(T/86400000),
  sequence:0,lastTickAt:T-60_000,lastEntryEvidenceAt:0,
  lastFundingAt:0,open:null,...patch,
});
const quote=(patch={})=>({
  at:T,sourceAt:T-1500,bid:99.99,ask:100.01,
  bidDepthUsd:150_000,askDepthUsd:150_000,...patch,
});
const verdict=(side="LONG")=>({
  version:"HELIX_RESEARCH_V1",
  state:side==="LONG"?"CANDIDATE_LONG":"CANDIDATE_SHORT",
  side,regime:side==="LONG"?"UPTREND":"DOWNTREND",
  reason:"QA_EVIDENCE",entryReference:100,
  invalidation:side==="LONG"?95:105,
  riskBudgetUsd:25,maximumNotionalUsd:2000,
  modeledRoundTripCostBps:20,evidenceTime:T-4000,
  paperAuthorized:false,liveAuthorized:false,validatedProfitability:false,
});
const snapshot=(mode="BALANCED",patch={})=>({
  run_id:run().runId,owner_user_id:run().ownerId,protocol_version:1,
  mode,risk_per_trade_pct:.1,daily_stop_pct:1,gross_exposure_pct:12,
  peak_drawdown_pct:4,max_trades_per_day:2,maximum_holding_hours:48,
  maximum_spread_bps:9,minimum_book_depth_usd:200_000,
  direction:"BOTH",symbols:["BTC"],paper_only:true,leverage:1,...patch,
});
test("HELIX QA immutable bound risk validates identity and strict profile ceilings",()=>{
  const a=run();
  const valid=parseHelixBoundRisk(snapshot(),a);
  assert.ok(valid);
  assert.equal(valid.riskPerTradePct,.1);
  assert.equal(valid.dailyStopPct,1);
  assert.equal(valid.paperOnly,true);
  assert.equal(valid.leverage,1);
  for(const changed of [
    {owner_user_id:"90000000-0000-4000-8000-000000000132"},
    {run_id:"a0000000-0000-4000-8000-000000000132"},
    {risk_per_trade_pct:.25},{daily_stop_pct:1.5},
    {gross_exposure_pct:25},{leverage:3},{paper_only:false},
    {protocol_version:99},{minimum_book_depth_usd:100_000},
    {symbols:["ETH"]},{symbols:["BTC","BTC"]},{direction:"REVERSE"},
  ]) assert.equal(parseHelixBoundRisk(snapshot("BALANCED",changed),a),null);
});
test("HELIX three modes produce different modeled exposure while preserving global caps",()=>{
  const guard=parseHelixBoundRisk(snapshot("CAPITAL_GUARD",{
    risk_per_trade_pct:.05,daily_stop_pct:.5,gross_exposure_pct:5,
    peak_drawdown_pct:2,max_trades_per_day:1,maximum_holding_hours:24,
    maximum_spread_bps:6,minimum_book_depth_usd:300_000,
  }),run());
  const balanced=parseHelixBoundRisk(snapshot(),run());
  const dynamic=parseHelixBoundRisk(snapshot("DYNAMIC",{
    risk_per_trade_pct:.25,daily_stop_pct:1.5,gross_exposure_pct:25,
    peak_drawdown_pct:6,max_trades_per_day:4,maximum_holding_hours:72,
    maximum_spread_bps:12,minimum_book_depth_usd:100_000,
  }),run());
  assert.ok(guard&&balanced&&dynamic);
  const amounts=[guard,balanced,dynamic].map(p=>
    advanceHelixPaper(run(),quote(),verdict(),"decision_risk_001",p)
  );
  amounts.forEach(x=>{assert.equal(x.action,"OPEN");assert.ok(x.fill.notionalUsd<=2500)});
  assert.ok(amounts[0].fill.notionalUsd<amounts[1].fill.notionalUsd);
  assert.ok(amounts[1].fill.notionalUsd<amounts[2].fill.notionalUsd);
  assert.ok(amounts[0].fill.notionalUsd<=500);
  assert.ok(amounts[1].fill.notionalUsd<=1200);
});
test("HELIX bound direction, spread and depth veto new entries",()=>{
  const base=parseHelixBoundRisk(snapshot(),run());
  assert.ok(base);
  assert.equal(advanceHelixPaper(run(),quote(),verdict("SHORT"),
    "decision_short_001",{...base,direction:"LONG_ONLY"}).reason,
    "OWNER_DIRECTION_FILTER");
  const thin=quote({bidDepthUsd:120_000,askDepthUsd:120_000});
  const guard={...base,minimumBookDepthUsd:300_000,maxSpreadBps:6};
  assert.equal(advanceHelixPaper(run(),thin,verdict(),
    "decision_depth_001",guard).state,"BLOCKED");
  assert.equal(advanceHelixPaper(run(),quote({bid:100,ask:100.08}),
    verdict(),"decision_spread_001",guard).state,"BLOCKED");
});
test("HELIX tighter owner daily loss and maximum holding close protectively",()=>{
  const base=parseHelixBoundRisk(snapshot(),run());
  assert.ok(base);
  const tight={...base,dailyStopPct:.5,peakDrawdownPct:2,
    maximumHoldingHours:24};
  const open={decisionId:"decision_owner_001",side:"LONG",
    openedAt:T-2*3_600_000,entry:100,quantity:1,stop:90,
    entryFeeUsd:.07,fundingUsd:0};
  const daily=advanceHelixPaper(run({open,balanceUsd:9940}),quote(),
    null,null,tight);
  assert.equal(daily.action,"CLOSE");
  assert.equal(daily.reason,"DRAWDOWN_POLICY_EXIT");
  const expired=advanceHelixPaper(run({
    open:{...open,openedAt:T-25*3_600_000}
  }),quote(),null,null,tight);
  assert.equal(expired.action,"CLOSE");
  assert.equal(expired.reason,"TIME_LIMIT_EXIT");
});
test("HELIX corrupt risk limits block new Paper entry but never block protective exit",()=>{
  const base=parseHelixBoundRisk(snapshot(),run());
  assert.ok(base);
  const corrupt={...base,riskPerTradePct:50};
  const denied=advanceHelixPaper(run(),quote(),verdict(),
    "decision_forged_001",corrupt);
  assert.equal(denied.action,"WAIT");
  assert.equal(denied.reason,"INVALID_BOUND_RISK_MANDATE");
  const open={decisionId:"decision_prev_001",side:"LONG",
    openedAt:T-6*3_600_000,entry:100,quantity:1,stop:99,
    entryFeeUsd:.07,fundingUsd:0};
  const protect=advanceHelixPaper(run({open}),
    quote({bid:98.9,ask:98.92}),null,null,corrupt);
  assert.equal(protect.action,"CLOSE");
  assert.equal(protect.fill.reason,"STOP_AT_OBSERVED_BOOK");
});
test("HELIX protective exit needs observed book-side depth; wide spread alone is not an exit veto",()=>{
  const base=parseHelixBoundRisk(snapshot(),run());
  assert.ok(base);
  const open={decisionId:"decision_protection_001",side:"LONG",
    openedAt:T-3_600_000,entry:100,quantity:1,stop:99,
    entryFeeUsd:.07,fundingUsd:0};
  const stressed=quote({
    bid:97,ask:98.5,bidDepthUsd:1,askDepthUsd:1,
  });
  // The same stressed book is vetoed for a NEW position.
  const entry=advanceHelixPaper(run(),stressed,verdict(),
    "decision_entry_001",base);
  assert.equal(entry.state,"BLOCKED");
  assert.equal(entry.reason,"LIQUIDITY_OR_SPREAD_VETO");
  // A $1 observed book CANNOT justify a full $97 modeled close.
  const pending=run({open});
  const unfillable=advanceHelixPaper(pending,stressed,null,null,base);
  assert.equal(unfillable.state,"BLOCKED");
  assert.equal(unfillable.action,"RISK_HALT");
  assert.equal(unfillable.reason,"PROTECTIVE_EXIT_UNFILLABLE_DEPTH");
  assert.equal(unfillable.fill,null);
  assert.equal(unfillable.next,pending);
  // A wide spread by itself doesn't suppress a protective modeled exit,
  // provided observed aggregate side depth covers the entire notional.
  const covered={...stressed,bidDepthUsd:500,askDepthUsd:500};
  const exit=advanceHelixPaper(run({open}),covered,null,null,base);
  assert.equal(exit.action,"CLOSE");
  assert.equal(exit.reason,"STOP_AT_OBSERVED_BOOK");
  assert.ok(exit.fill.modeledPrice<covered.bid);
  assert.equal(exit.next.open,null);
  // Invalid/stale source remains a hard block even for protective exits.
  const stale=advanceHelixPaper(run({open}),{...stressed,sourceAt:T-100_000},null,null,base);
  assert.equal(stale.state,"BLOCKED");
  assert.equal(stale.reason,"UNTRUSTED_OR_STALE_BOOK");
});
test("HELIX liquidity filter is limited to entry; no leaked unbounded live orders",()=>{
  const source=readFileSync("src/domain/veto-helix-paper-simulator.ts","utf8");
  assert.match(source,/if\(run\.open\)return null;/);
  assert.match(source,/const badQuote=quoteOk\(q,run,activeRisk\)/);
  assert.match(source,/STALE_BOOK|UNTRUSTED_OR_STALE_BOOK/);
});
test("HELIX worker risk is RLS immutable snapshot, not mutable browser draft",()=>{
  const edge=readFileSync("supabase/functions/veto-helix-paper-worker/index.ts","utf8");
  const sql=readFileSync("review/helix/qa-bound-risk-mandate-v10.sql","utf8");
  assert.match(edge,/vc_helix_paper_risk_snapshots/);
  assert.match(edge,/parseHelixBoundRisk/);
  assert.match(edge,/advanceHelixPaper\(run,sample\.quote,bound\?verdict:null,decisionId,bound\)/);
  assert.match(edge,/HELIX_QA_BOUND_RISK_MANDATE_UNAVAILABLE/);
  assert.match(edge,/HELIX_FUNDING_LEDGER_VERIFIED=false as const/);
  assert.doesNotMatch(edge,/from\("vc_helix_paper_risk_drafts"\)|placeOrder|fapi\/v1\/order/);
  for(const rule of [
    "HELIX_MANDATE_ENTRY_RISK_EXCEEDED","HELIX_MANDATE_DIRECTION_BLOCKED",
    "HELIX_MANDATE_DAILY_TRADE_CAP","HELIX_MANDATE_DRAWDOWN_STOP",
    "HELIX_QA_BOUND_RISK_MANDATE_REQUIRED",
  ])assert.ok(sql.includes(rule));
  assert.match(sql,/SECURITY INVOKER/);
  assert.match(sql,/CHECK\(leverage=1\)/);
  assert.doesNotMatch(sql,/cron\.schedule|vc_billing_orders|veto_chart_paper_agents/);
});
