import test from "node:test";
import assert from "node:assert/strict";
import {createV170ResearchReceipt} from "../src/domain/veto-charts-v170-research-evidence.ts";
import {auditV171ResearchPaperRelationship} from "../src/domain/veto-charts-v171-research-paper-audit.ts";

const DAY=86_400_000,H4=14_400_000,START=Date.UTC(2025,0,1);
const RUN="11111111-1111-4111-8111-111111111111";
const candle=(openTime,close,volume=100)=>({
  openTime,open:close-.4,high:close+1.3,low:close-1.3,close,volume,
});
function input(instrumentId="HYPERLIQUID:PERP:BTC",symbol="BTC"){
 const daily=Array.from({length:230},(_,i)=>candle(START+i*DAY,100+i*.7,800+i));
 const fourHour=Array.from({length:90},(_,i)=>candle(START+215*DAY+i*H4,240+i*.10,120));
 const asOf=START+230*DAY;
 return {symbol,instrumentId,asOf,daily,fourHour,
   source:{instrumentId,observedAt:asOf,verifiedClosedBars:true}};
}
const paper=(overrides={})=>({
 kind:"VETO_CHARTS_PAPER_CHAIN_V140",
 paper_run_id:RUN,symbol:"BTC",strategy:"BREAKOUT",public_observer:false,
 has_chart_scenario_link:false,historical_backfill_performed:false,
 authorizes_real_trade:false,record_count:0,records:[],...overrides,
});
const compare=(localReceipt,rawPaperChain=paper(),
 expectedPaperRunId=RUN,publicObserver=false)=>
 auditV171ResearchPaperRelationship({localReceipt,rawPaperChain,expectedPaperRunId,publicObserver});

test("native BTC research and same-symbol server run remain explicitly UNLINKED",async()=>{
 const receipt=await createV170ResearchReceipt(input(),"CONFIRMED_BREAKOUT");
 assert.ok(receipt);
 const verdict=await compare(receipt);
 assert.equal(verdict.status,"UNLINKED_RESEARCH_AND_PAPER");
 assert.equal(verdict.identityCompatible,true);
 assert.equal(verdict.researchDecisionId,receipt.decisionId);
 assert.equal(verdict.paperRunId,RUN);
 assert.equal(verdict.paperStrategy,"BREAKOUT");
 assert.equal(verdict.hasPersistedDecisionPaperLink,false);
 assert.equal(verdict.paperExecutionId,null);
 assert.equal(verdict.paperOutcomeId,null);
 assert.equal(verdict.attributablePaperPnlUsd,null);
 assert.equal(verdict.claimedLiveOrderAuthority,false);
 assert.equal(verdict.claimedPaperOrderAuthority,false);
 assert.equal(verdict.ownerAttestationVerified,false);
});

test("Binance spot BTC never becomes equivalent to a Hyperliquid Paper BTC run",async()=>{
 const receipt=await createV170ResearchReceipt(input("BINANCE:SPOT:BTCUSDT"),"ADAPTIVE_TREND");
 assert.ok(receipt);
 const verdict=await compare(receipt);
 assert.equal(verdict.status,"DIFFERENT_VENUE");
 assert.equal(verdict.identityCompatible,false);
 assert.equal(verdict.paperExecutionId,null);
});

test("Binance USD-M BTC also never inherits Paper's venue or its PnL",async()=>{
 const receipt=await createV170ResearchReceipt(input("BINANCE:USDM:BTCUSDT"),"CONFIRMED_BREAKOUT");
 assert.ok(receipt);
 const verdict=await compare(receipt);
 assert.equal(verdict.status,"DIFFERENT_VENUE");
 assert.equal(verdict.attributablePaperPnlUsd,null);
});

test("different base symbol is not a defensible historical decision link",async()=>{
 const receipt=await createV170ResearchReceipt(input(),"ADAPTIVE_TREND");
 assert.ok(receipt);
 const verdict=await compare(receipt,paper({symbol:"ETH"}));
 assert.equal(verdict.status,"DIFFERENT_MARKET");
 assert.equal(verdict.identityCompatible,false);
});

test("no server record is NOT misreported as zero realized return",async()=>{
 const receipt=await createV170ResearchReceipt(input(),"CONFIRMED_BREAKOUT");
 assert.ok(receipt);
 const verdict=await compare(receipt,null);
 assert.equal(verdict.status,"SERVER_PAPER_CHAIN_UNAVAILABLE");
 assert.equal(verdict.paperRunId,null);
 assert.equal(verdict.attributablePaperPnlUsd,null);
});

test("invalid or tampered research JSON is rejected before inspecting a server chain",async()=>{
 const original=await createV170ResearchReceipt(input(),"CONFIRMED_BREAKOUT");
 assert.ok(original);
 const changed=JSON.parse(JSON.stringify(original));
 changed.input.fourHour[20].volume+=7;
 const verdict=await compare(changed);
 assert.equal(verdict.status,"INVALID_LOCAL_RESEARCH_RECEIPT");
 assert.equal(verdict.researchDecisionId,null);
});

test("server run IDs cannot be switched by a malicious client payload",async()=>{
 const receipt=await createV170ResearchReceipt(input(),"CONFIRMED_BREAKOUT");
 assert.ok(receipt);
 const verdict=await compare(receipt,paper({paper_run_id:"22222222-2222-4222-8222-222222222222"}));
 assert.equal(verdict.status,"INVALID_SERVER_PAPER_CHAIN");
 assert.equal(verdict.paperRunId,null);
});

test("claims to have a persisted Chart→Paper connection fail V140 contract",async()=>{
 const receipt=await createV170ResearchReceipt(input(),"CONFIRMED_BREAKOUT");
 assert.ok(receipt);
 const verdict=await compare(receipt,paper({has_chart_scenario_link:true}));
 assert.equal(verdict.status,"INVALID_SERVER_PAPER_CHAIN");
});

test("public/private owner mode mismatches are rejected by existing V140 parser",async()=>{
 const receipt=await createV170ResearchReceipt(input(),"ADAPTIVE_TREND");
 assert.ok(receipt);
 const verdict=await compare(receipt,paper({public_observer:true}));
 assert.equal(verdict.status,"INVALID_SERVER_PAPER_CHAIN");
});

test("a forged Paper outcome row cannot create attributed earnings",async()=>{
 const receipt=await createV170ResearchReceipt(input(),"CONFIRMED_BREAKOUT");
 assert.ok(receipt);
 const forged=paper({record_count:1,records:[{
   decision_id:"local-"+receipt.decisionId,
   paper_run_id:RUN,decision:"CLOSE",state:"CLOSED_MODELED_OUTCOME",
   realized_pnl_usd:99999,
 }]});
 const verdict=await compare(receipt,forged);
 assert.equal(verdict.status,"INVALID_SERVER_PAPER_CHAIN");
 assert.equal(verdict.attributablePaperPnlUsd,null);
});

test("unsupported server identity and malformed publicObserver are not accepted",async()=>{
 const receipt=await createV170ResearchReceipt(input(),"CONFIRMED_BREAKOUT");
 assert.ok(receipt);
 assert.equal((await compare(receipt,paper(),"invalid")).status,"INVALID_SERVER_PAPER_CHAIN");
 assert.equal((await compare(receipt,paper(),RUN,"wrong")).status,"INVALID_SERVER_PAPER_CHAIN");
});
