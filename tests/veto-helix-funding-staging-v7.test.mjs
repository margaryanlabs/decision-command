import test from "node:test";
import assert from "node:assert/strict";
import {stageHelixPaperFunding} from "../src/domain/veto-helix-funding-staging.ts";

const NOW=1_800_000_000_000;
const H=3_600_000;
const run=(side="LONG",extra={})=>({
  runId:"run_helix_stage_001",ownerId:"owner_helix_stage_001",
  symbol:"BTC",status:"RUNNING",source:"BINANCE_USDM_CAPTURED_BOOK",
  initialUsd:10_000,balanceUsd:10_000,highWaterUsd:10_000,
  dayStartEquityUsd:10_000,dayUtc:Math.floor(NOW/86_400_000),
  sequence:5,lastTickAt:NOW-10_000,lastEntryEvidenceAt:NOW-12*H,
  lastFundingAt:0,
  open:{decisionId:"decision_alpha_001",side,openedAt:NOW-10*H,
    entry:100,quantity:2,stop:side==="LONG"?95:105,
    entryFeeUsd:.14,fundingUsd:0},...extra,
});
const event=(at=NOW-2*H+2)=>({
  eventId:"helix_funding_BTC_"+at,
  source:"BINANCE_USDM_PUBLIC_FUNDING_HISTORY",
  symbol:"BTC",fundingTime:at,fundingRate:.0001,markPrice:100,
  sourceObservedAt:NOW,rateType:"Regular",
  sourceIndependentlyAttested:false,actualAccountCashflow:false,
});
const page=(settled)=>({
  symbol:"BTC",observedAt:NOW,settled,
  source:"BINANCE_USDM_PUBLIC_FUNDING_HISTORY",
  pageExhaustedWithoutTruncation:true,settlementScheduleVerified:false,
  actualAccountCashflow:false,
});
test("HELIX funding staging conservatively charges long and credits short, but commits nothing",()=>{
  const long=stageHelixPaperFunding(run("LONG"),page([event()]));
  assert.equal(long.accepted,true);
  assert.equal(long.reason,"AWAITING_ATOMIC_PAPER_COMMIT");
  assert.equal(long.next.sequence,6);
  assert.equal(long.next.lastFundingAt,NOW-2*H+2);
  assert.ok(Math.abs(long.cashflowUsd+.02)<1e-8);
  assert.ok(Math.abs(long.next.open.fundingUsd+.02)<1e-8);
  assert.equal(long.proposals[0].transactionCommitted,false);
  assert.equal(long.databaseCommitted,false);
  assert.equal(long.fundingTimelineCompletelyVerified,false);
  const short=stageHelixPaperFunding(run("SHORT"),page([event()]));
  assert.equal(short.accepted,true);
  assert.ok(Math.abs(short.cashflowUsd-.02)<1e-8);
  assert.equal(short.databaseCommitted,false);
});
test("HELIX refuses fabricated, duplicate, stale and cross-symbol settlement",()=>{
  for(const obs of [
    {...event(),symbol:"SOL"},
    {...event(),eventId:"funding_invalid"},
    {...event(),actualAccountCashflow:true},
    {...event(),sourceIndependentlyAttested:true},
    {...event(),fundingRate:.05},
    {...event(),sourceObservedAt:NOW-10_000},
    {...event(),fundingTime:NOW-10_000},
  ]){
    const result=stageHelixPaperFunding(run(),page([obs]));
    assert.equal(result.accepted,false);
    assert.equal(result.next,null);
    assert.equal(result.proposals.length,0);
  }
});
test("HELIX marks failed settlement batch atomic, never partial output",()=>{
  const two=[event(NOW-3*H+2),event(NOW-2*H+2)];
  const bad=stageHelixPaperFunding(run(),page([two[0],two[0]]));
  assert.equal(bad.accepted,false);
  assert.equal(bad.proposals.length,0);
  assert.equal(bad.next,null);
  const good=stageHelixPaperFunding(run(),page(two));
  assert.equal(good.accepted,true);
  assert.equal(good.proposals.length,2);
  assert.equal(good.next.sequence,7);
});
test("HELIX refuses funding source older than four hours per modeled settlement",()=>{
  const res=stageHelixPaperFunding(run(),page([event(NOW-5*H)]));
  assert.equal(res.accepted,false);
  assert.equal(res.reason,"FUNDING_MODEL_REFUSED_SETTLEMENT");
});
test("HELIX cannot silently debit more funding than simulated capital",()=>{
  const low=run("LONG",{balanceUsd:0.001,
    open:{...run().open,quantity:1000}});
  const result=stageHelixPaperFunding(low,page([event()]));
  assert.equal(result.accepted,false);
  assert.equal(result.next,null);
});
test("HELIX empty funding source has no implied exchange account settlement",()=>{
  const out=stageHelixPaperFunding(run(),page([]));
  assert.equal(out.accepted,true);
  assert.equal(out.proposals.length,0);
  assert.equal(out.databaseCommitted,false);
  assert.equal(out.reason,"NO_FINALIZED_FUNDING_IN_SOURCE_PAGE");
});

test("HELIX staging refuses sequence overflow before any modeled proposal",()=>{
  const result=stageHelixPaperFunding(run("LONG",{sequence:Number.MAX_SAFE_INTEGER}),page([event()]));
  assert.equal(result.accepted,false);
  assert.equal(result.reason,"UNTRUSTED_FUNDING_SOURCE_OR_RUN");
  assert.equal(result.next,null);
  assert.equal(result.proposals.length,0);
});
test("HELIX staging refuses lost accumulated funding even when cash delta reconciles",()=>{
  const original=run("SHORT");
  const corrupted={...original,open:{...original.open,fundingUsd:1e20}};
  const result=stageHelixPaperFunding(corrupted,page([event()]));
  assert.equal(result.accepted,false);
  assert.equal(result.reason,"FUNDING_CASHFLOW_RECONCILIATION_FAILED");
  assert.equal(result.next,null);
  assert.equal(result.proposals.length,0);
});
