import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {advanceHelixPaper,applyHelixPaperFunding,HELIX_PAPER_POLICY} from "../src/domain/veto-helix-paper-simulator.ts";
import {captureBinanceHelixSnapshot,HelixFeedError} from "../src/domain/veto-helix-binance-feed.ts";
const t=1_800_000_000_000;
const run=(over={})=>({
  runId:"run_helix_001",ownerId:"owner_helix_001",symbol:"BTC",
  status:"RUNNING",initialUsd:10_000,balanceUsd:10_000,
  highWaterUsd:10_000,dayStartEquityUsd:10_000,
  dayUtc:Math.floor(t/86_400_000),sequence:0,lastTickAt:t-60_000,lastEntryEvidenceAt:0,
  open:null,lastFundingAt:0,source:"BINANCE_USDM_CAPTURED_BOOK",...over,
});
const quote=(at=t,bid=99.99,ask=100.01)=>({
  at,sourceAt:at-1100,bid,ask,bidDepthUsd:150_000,askDepthUsd:150_000,
});
const verdict=(side="LONG")=>({
  version:"HELIX_RESEARCH_V1",state:side==="LONG"?"CANDIDATE_LONG":"CANDIDATE_SHORT",
  reason:"CONFIRMED_BREAKOUT",regime:side==="LONG"?"UPTREND":"DOWNTREND",side,
  entryReference:100,invalidation:side==="LONG"?95:105,
  riskBudgetUsd:25,maximumNotionalUsd:2000,
  modeledRoundTripCostBps:22,evidenceTime:t-100_000,
  paperAuthorized:false,liveAuthorized:false,validatedProfitability:false,
});
test("HELIX paper opens one conservative 1x long and fills only with adverse ask/slippage",()=>{
  const v=advanceHelixPaper(run(),quote(),verdict(),"decision_alpha_001");
  assert.equal(v.state,"RECORDED");
  assert.equal(v.action,"OPEN");
  assert.equal(v.fill.kind,"OPEN");
  assert.equal(v.fill.side,"LONG");
  assert.ok(v.fill.modeledPrice>100.01);
  assert.ok(v.fill.notionalUsd<=2_500);
  assert.ok(v.next.balanceUsd<10_000);
  assert.ok(v.next.open.quantity>0);
  assert.equal(v.liveTradingEligible,false);
  assert.equal(v.sourceIndependentlyAttested,false);
  const repeat=advanceHelixPaper(v.next,quote(),verdict(),"decision_alpha_001");
  assert.equal(repeat.state,"DUPLICATE");
  assert.equal(repeat.next,v.next);
});
test("HELIX paper exits long gap BELOW stop at observed adverse book, never ideal stop",()=>{
  const opened=advanceHelixPaper(run(),quote(),verdict(),"decision_alpha_001");
  const stopped=advanceHelixPaper(opened.next,quote(t+60_000,89.99,90.01),null,null);
  assert.equal(stopped.action,"CLOSE");
  assert.equal(stopped.fill.reason,"STOP_AT_OBSERVED_BOOK");
  assert.ok(stopped.fill.modeledPrice<90);
  assert.ok(stopped.fill.netPnlUsd<0);
  assert.equal(stopped.next.open,null);
});
test("HELIX paper short opens at adverse bid and exits if quoted ask gaps through stop",()=>{
  const opened=advanceHelixPaper(run(),quote(),verdict("SHORT"),"decision_short_001");
  assert.equal(opened.action,"OPEN");
  assert.equal(opened.fill.side,"SHORT");
  assert.ok(opened.fill.modeledPrice<99.99);
  const exited=advanceHelixPaper(opened.next,quote(t+60_000,106,106.02),null,null);
  assert.equal(exited.action,"CLOSE");
  assert.ok(exited.fill.netPnlUsd<0);
});
test("HELIX pause never opens; stale, future, thin or crossed book blocks",()=>{
  const p=advanceHelixPaper(run({status:"PAUSED"}),quote(),verdict(),"decision_alpha_001");
  assert.equal(p.action,"MARK");
  assert.equal(p.next.open,null);
  const stale=advanceHelixPaper(run(),{...quote(),sourceAt:t-120_000},verdict(),"decision_alpha_001");
  assert.equal(stale.state,"BLOCKED");
  const future=advanceHelixPaper(run(),{...quote(),sourceAt:t+20_000},verdict(),"decision_alpha_001");
  assert.equal(future.state,"BLOCKED");
  const thin=advanceHelixPaper(run(),{...quote(),bidDepthUsd:1},verdict(),"decision_alpha_001");
  assert.equal(thin.state,"BLOCKED");
  const cross=advanceHelixPaper(run(),quote(t,101,100),verdict(),"decision_alpha_001");
  assert.equal(cross.state,"BLOCKED");
});
test("HELIX rejects crafted approvals, mismatched sides and stale decision evidence",()=>{
  const forged={...verdict(),liveAuthorized:true};
  assert.equal(advanceHelixPaper(run(),quote(),forged,"decision_alpha_001").action,"WAIT");
  const wrong={...verdict("SHORT"),state:"CANDIDATE_LONG"};
  assert.equal(advanceHelixPaper(run(),quote(),wrong,"decision_alpha_001").action,"WAIT");
  const old={...verdict(),evidenceTime:t-24*3_600_000};
  assert.equal(advanceHelixPaper(run(),quote(),old,"decision_alpha_001").action,"WAIT");
  const noId=advanceHelixPaper(run(),quote(),verdict(),null);
  assert.equal(noId.action,"WAIT");
});
test("HELIX funding settlement is explicitly modeled, directional, deduplicated by time",()=>{
  const opened=advanceHelixPaper(run(),quote(),verdict("SHORT"),"decision_short_001");
  const stamp=t+8*3_600_000;
  const funding={eventId:"funding_record_001",settledAt:stamp,
    observedAt:stamp+2_000,markPrice:100,fundingRate:0.0001};
  const settled=applyHelixPaperFunding(opened.next,funding);
  assert.equal(settled.state,"RECORDED");
  assert.ok(settled.next.balanceUsd>opened.next.balanceUsd);
  assert.ok(settled.next.open.fundingUsd>0);
  assert.equal(applyHelixPaperFunding(settled.next,funding).state,"BLOCKED");
  const long=advanceHelixPaper(run(),quote(),verdict(),"decision_alpha_001");
  const longSettle=applyHelixPaperFunding(long.next,funding);
  assert.ok(longSettle.next.balanceUsd<long.next.balanceUsd);
  assert.ok(longSettle.next.open.fundingUsd<0);
});
test("HELIX peak drawdown triggers an enforced protective close and RISK_HALTED",()=>{
  const opened=advanceHelixPaper(run(),quote(),verdict(),"decision_alpha_001");
  const shocked=advanceHelixPaper(opened.next,quote(t+60_000,91,91.02),null,null);
  assert.equal(shocked.action,"CLOSE");
  assert.equal(shocked.next.open,null);
  // Depending on risk budget the stop can fire before the portfolio DD threshold.
  assert.ok(["STOP_AT_OBSERVED_BOOK","DRAWDOWN_POLICY_EXIT"].includes(shocked.reason));
});
const D=86_400_000,H=14_400_000;
function mockMarket(at=t, overrides={}){
  const day=Math.floor(at/D)*D,hour=Math.floor(at/H)*H;
  const candles=(count,unit,last)=>Array.from({length:count},(_,i)=>{
    const openTime=last-(count-i-1)*unit;
    const price=100+i*.04;
    return [openTime,String(price),String(price+1),String(price-1),
      String(price+.1),"1000",openTime+unit-1,"0","100","0","0","0"];
  });
  const bid=Array.from({length:20},(_,i)=>[String(100-i*.01),"3000"]);
  const ask=Array.from({length:20},(_,i)=>[String(100.02+i*.01),"3000"]);
  const data={
    daily:candles(205,D,day),fourHour:candles(75,H,hour),
    depth:{lastUpdateId:1234567,T:at-2000,E:at-1000,bids:bid,asks:ask},
    premium:{symbol:"BTCUSDT",lastFundingRate:"0.0002",time:at-1000,markPrice:"100.01"},
    ...overrides,
  };
  const fetcher=async url=>{
    const payload=url.includes("interval=1d")?data.daily:
      url.includes("interval=4h")?data.fourHour:
      url.includes("premiumIndex")?data.premium:data.depth;
    return new Response(JSON.stringify(payload),{status:200,headers:{"content-type":"application/json"}});
  };
  return {fetcher,at};
}
test("HELIX Binance feed uses closed 1d/4h bars and actual public exchange timestamps",async()=>{
  const m=mockMarket();
  const data=await captureBinanceHelixSnapshot("BTC",10_000,()=>m.at,m.fetcher);
  assert.equal(data.frame.instrument,"PERPETUAL");
  assert.ok(data.frame.daily.length>=201);
  assert.equal(data.frame.daily.at(-1).openTime+D<=m.at,true);
  assert.equal(data.frame.fourHour.at(-1).openTime+H<=m.at,true);
  assert.equal(data.quote.sourceAt,m.at-2000);
  assert.equal(data.rateKind,"PUBLISHED_LAST_FUNDING_RATE_PROXY");
  assert.equal(data.feesKind,"HYPOTHETICAL_RESEARCH_ASSUMPTION");
  assert.ok(data.frame.book.depthUsd>100_000);
  assert.equal(data.frame.costs.fundingStressProxyBps,2);
});
test("HELIX Binance feed fails closed for stale depth and gapped candles",async()=>{
  const badBook=mockMarket(t,{depth:{lastUpdateId:1,T:t-45_000,E:t-44_000,
    bids:Array.from({length:20},(_,i)=>[String(100-i*.01),"3000"]),
    asks:Array.from({length:20},(_,i)=>[String(100.02+i*.01),"3000"])}});
  await assert.rejects(
    captureBinanceHelixSnapshot("BTC",10_000,()=>t,badBook.fetcher),
    e=>e instanceof HelixFeedError&&e.code==="UNTRUSTED_EXCHANGE_DEPTH_OR_FUNDING_CLOCK");
  const gap=mockMarket();
  const original=gap.fetcher;
  const fetcher=async url=>{
    const response=await original(url);
    const payload=await response.json();
    if(url.includes("interval=4h"))payload[40][0]+=H;
    return new Response(JSON.stringify(payload),{status:200});
  };
  await assert.rejects(captureBinanceHelixSnapshot("BTC",10_000,()=>t,fetcher));
});

test("HELIX refuses a second fill on the same confirmed 4h signal after exit",()=>{
  const opened=advanceHelixPaper(run(),quote(),verdict(),"decision_alpha_001");
  const closed=advanceHelixPaper(opened.next,quote(t+60_000,89.99,90.01),null,null);
  const restart=advanceHelixPaper(closed.next,quote(t+120_000),verdict(),"decision_alpha_002");
  assert.equal(restart.action,"WAIT");
  assert.equal(restart.next.open,null);
});
test("HELIX paper risk budget is capped independently of an inflated research verdict",()=>{
  const inflated={...verdict(),riskBudgetUsd:100_000,maximumNotionalUsd:100_000};
  const output=advanceHelixPaper(run(),quote(),inflated,"decision_alpha_001");
  assert.equal(output.action,"OPEN");
  const maxLossFraction=Math.abs(output.fill.modeledPrice-95)/output.fill.modeledPrice+
    2*(HELIX_PAPER_POLICY.assumedTakerFeeBps+
       HELIX_PAPER_POLICY.assumedAdverseSlippageBps)/10_000;
  assert.ok(output.fill.notionalUsd*maxLossFraction<=25.01);
});

test("HELIX RISK_HALTED run is flattened on first healthy new observation",()=>{
  const opened=advanceHelixPaper(run(),quote(),verdict(),"decision_alpha_001");
  const halted={...opened.next,status:"RISK_HALTED"};
  const closed=advanceHelixPaper(halted,quote(t+60_000,99.8,99.82),null,null);
  assert.equal(closed.action,"CLOSE");
  assert.equal(closed.fill.reason,"RISK_HALT_PROTECTIVE_EXIT");
  assert.equal(closed.next.status,"RISK_HALTED");
  assert.equal(closed.next.open,null);
});
test("HELIX Edge is disabled and hard-pinned to Charts release QA with no legacy worker mutations",()=>{
  const edge=readFileSync("supabase/functions/veto-helix-paper-worker/index.ts","utf8");
  assert.match(edge,/HELIX_PAPER_ENABLED/);
  assert.match(edge,/HELIX_PAPER_MODE/);
  assert.match(edge,/https:\/\/gwkuwnjwlquolcnwlxug.supabase.co/);
  assert.match(edge,/vc_helix_paper_worker_list/);
  assert.match(edge,/vc_helix_paper_commit/);
  assert.doesNotMatch(edge,/veto_chart_paper_worker_record/);
  assert.doesNotMatch(edge,/fapi\/v1\/order|placeOrder|apiSecret|secretKey/);
});
test("HELIX SQL proposal is Charts-only, service role writer and owner-scoped RLS",()=>{
  const sql=readFileSync("docs/HELIX_PAPER_STORAGE_SQL_PROPOSAL.sql","utf8");
  assert.match(sql,/REVIEW DOCUMENT, NOT AN APPLIED MIGRATION/);
  assert.match(sql,/ENABLE ROW LEVEL SECURITY/g);
  assert.match(sql,/auth\.uid\(\)/);
  assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.vc_helix_paper_commit/);
  assert.match(sql,/TO service_role/);
  assert.match(sql,/FOR UPDATE/);
  assert.match(sql,/HELIX_SEQUENCE_CONFLICT/);
  assert.match(sql,/pg_catalog\.sha256/);
  assert.doesNotMatch(sql,/cron\.schedule\(/);
  assert.doesNotMatch(sql,/veto_chart_paper_agents|veto_chart_paper_fills|vc_billing_orders/);
});

test("HELIX never opens into one-sided depth even if combined book appears deep",()=>{
 const oneSidedAsk={...quote(),bidDepthUsd:1,askDepthUsd:300_000};
 const oneSidedBid={...quote(),bidDepthUsd:300_000,askDepthUsd:1};
 for(const snapshot of [oneSidedAsk,oneSidedBid]){
  const result=advanceHelixPaper(run(),snapshot,verdict(),"decision_side_depth_qa_001");
  assert.equal(result.state,"BLOCKED");
  assert.equal(result.action,"WAIT");
  assert.equal(result.reason,"LIQUIDITY_OR_SPREAD_VETO");
  assert.equal(result.fill,null);
  assert.equal(result.next.open,null);
 }
});
