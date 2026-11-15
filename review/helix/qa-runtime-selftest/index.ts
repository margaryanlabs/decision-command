/**
 * HELIX / ISOLATED QA RUNTIME SELFTEST
 * SAFE: NO DATABASE, NO BINANCE NETWORK, NO ORDERS, NO SCHEDULER.
 * Tests imported production TS modules with deterministic synthetic values.
 * A QA-only GET endpoint; never deploy in Render Charts or production Supabase.
 */
import {advanceHelixPaper,applyHelixPaperFunding} from "./veto-helix-paper-simulator.ts";
import {parseHelixBoundRisk} from "./veto-helix-runtime-risk.ts";
import {HELIX_RISK_PRESETS,createHelixRiskSelection,assessHelixRiskMandate}
  from "./veto-helix-risk-mandate.ts";
import {stageHelixPaperFunding} from "./veto-helix-funding-staging.ts";
import {captureBinanceHelixSnapshot} from "./veto-helix-binance-feed.ts";
import {captureHelixSettledFunding} from "./veto-helix-funding-feed.ts";
import type {HelixPaperRun,HelixPaperQuote,HelixPaperRiskBounds}
  from "./veto-helix-paper-simulator.ts";
import type {HelixResearchVerdict} from "./veto-helix-research.ts";
import type {HelixFundingHistoryResult} from "./veto-helix-funding-feed.ts";

const QA_ORIGIN="https://gwkuwnjwlquolcnwlxug.supabase.co";
const T=1800000000000,H=3600000;
function check(v:unknown,message:string):void{if(!v)throw Error(message);}
function eq(a:unknown,b:unknown,message:string):void{if(a!==b)throw Error(message+" got="+String(a)+" expected="+String(b));}
const run=(patch:Partial<HelixPaperRun>={}):HelixPaperRun=>({
  runId:"a0000000-0000-4000-8000-000000000131",
  ownerId:"90000000-0000-4000-8000-000000000131",symbol:"BTC",
  status:"RUNNING",source:"BINANCE_USDM_CAPTURED_BOOK",
  initialUsd:10000,balanceUsd:10000,highWaterUsd:10000,dayStartEquityUsd:10000,
  dayUtc:Math.floor(T/86400000),sequence:0,lastTickAt:T-60000,
  lastEntryEvidenceAt:0,lastFundingAt:0,open:null,...patch
});
const quote=(patch:Partial<HelixPaperQuote>={}):HelixPaperQuote=>({
  at:T,sourceAt:T-1500,bid:99.99,ask:100.01,
  bidDepthUsd:150000,askDepthUsd:150000,...patch
});
const verdict=(side:"LONG"|"SHORT"="LONG"):HelixResearchVerdict=>({
  version:"HELIX_RESEARCH_V1",state:side==="LONG"?"CANDIDATE_LONG":"CANDIDATE_SHORT",
  reason:"QA_DETERMINISTIC_EVIDENCE",regime:side==="LONG"?"UPTREND":"DOWNTREND",
  side,entryReference:100,invalidation:side==="LONG"?95:105,
  riskBudgetUsd:25,maximumNotionalUsd:2000,modeledRoundTripCostBps:20,
  evidenceTime:T-4000,paperAuthorized:false,liveAuthorized:false,
  validatedProfitability:false
});
function raw(mode:"CAPITAL_GUARD"|"BALANCED"|"DYNAMIC"="BALANCED",extra:Record<string,unknown>={}):Record<string,unknown>{
  const p=HELIX_RISK_PRESETS[mode];
  return {run_id:run().runId,owner_user_id:run().ownerId,protocol_version:1,
    mode,risk_per_trade_pct:p.maxRiskPerTradePct,
    daily_stop_pct:p.maxDailyStopPct,
    gross_exposure_pct:p.maxGrossExposurePct,
    symbols:["BTC"],direction:"BOTH",
    peak_drawdown_pct:p.maxPeakDrawdownPct,
    max_trades_per_day:p.maxTradesPerDay,
    maximum_holding_hours:p.maxHoldingHours,
    maximum_spread_bps:p.maxSpreadBps,
    minimum_book_depth_usd:p.minBookDepthUsd,
    paper_only:true,leverage:1,...extra};
}
const bound=(mode:"CAPITAL_GUARD"|"BALANCED"|"DYNAMIC"="BALANCED"):HelixPaperRiskBounds=>{
  const parsed=parseHelixBoundRisk(raw(mode),run());
  check(parsed!==null,"bound snapshot must be trusted");
  return parsed!;
};
const openPosition=(side:"LONG"|"SHORT"="LONG")=>({
  decisionId:"decision_open_qa_001",side,openedAt:T-3*H,
  entry:100,quantity:1,stop:side==="LONG"?99:105,
  entryFeeUsd:0.07,fundingUsd:0
});
function fundingPage(side:"LONG"|"SHORT"):HelixFundingHistoryResult{
  const event=T-2*H+2;
  return {symbol:"BTC",observedAt:T,
    source:"BINANCE_USDM_PUBLIC_FUNDING_HISTORY",
    pageExhaustedWithoutTruncation:true,
    settlementScheduleVerified:false,actualAccountCashflow:false,
    settled:[{eventId:"helix_funding_BTC_"+event,
      source:"BINANCE_USDM_PUBLIC_FUNDING_HISTORY",symbol:"BTC",
      fundingTime:event,sourceObservedAt:T,fundingRate:0.0001,
      markPrice:100,rateType:"Regular",sourceIndependentlyAttested:false,
      actualAccountCashflow:false}]
  };
}
async function runChecks():Promise<{total:number;passed:number;failures:{name:string;reason:string}[]}>{
  const cases:[string,()=>void|Promise<void>][]= [
    ["public-book-closed-candle-clock",async()=>{
      const DAY=86400000,H4=14400000;
      const mkBars=(n:number,p:number,end:number)=>Array.from({length:n},(_,i)=>{
        const opening=end-(n-i-1)*p,price=100+i*0.04;
        return [opening,String(price),String(price+1),String(price-1),
          String(price+0.1),"1000",opening+p-1,"0","100","0","0","0"];
      });
      const bids=Array.from({length:20},(_,i)=>[String(100-i*0.01),"3000"]);
      const asks=Array.from({length:20},(_,i)=>[String(100.02+i*0.01),"3000"]);
      const fetcher=async(url:string)=>new Response(JSON.stringify(
        url.includes("interval=1d")?mkBars(205,DAY,Math.floor(T/DAY)*DAY):
        url.includes("interval=4h")?mkBars(75,H4,Math.floor(T/H4)*H4):
        url.includes("premiumIndex")?
          {symbol:"BTCUSDT",lastFundingRate:"0.0002",time:T-1000,markPrice:"100.01"}:
          {lastUpdateId:1234567,T:T-2000,E:T-1000,bids,asks}
      ),{status:200,headers:{"content-type":"application/json"}});
      const book=await captureBinanceHelixSnapshot("BTC",10000,()=>T,fetcher);
      eq(book.frame.daily.length,204,"forming daily candle excluded");
      check(book.frame.fourHour.length>=73&&book.frame.fourHour.length<=74,
        "all unfinished 4h bars removed");
      check((book.frame.fourHour.at(-1)?.openTime??0)+H4<=T-1500,
        "last 4h bar must have completed before capture safety buffer");
      eq(book.quote.sourceAt,T-2000,"exchange market clock");
      eq(book.feesKind,"HYPOTHETICAL_RESEARCH_ASSUMPTION","fee disclosure");
      eq(book.rateKind,"PUBLISHED_LAST_FUNDING_RATE_PROXY","no settlement confusion");
    }],
    ["settled-funding-public-ms-offset",async()=>{
      const fundingTime=T-2*H+2;
      const fetcher=async()=>new Response(JSON.stringify([{
        symbol:"BTCUSDT",fundingTime,fundingRate:"0.0001",
        markPrice:"100",rateType:"Regular"
      }]),{status:200});
      const result=await captureHelixSettledFunding("BTC",T-4*H,()=>T,fetcher);
      eq(result.settled.length,1,"one valid settled funding");
      eq(result.settled[0]?.fundingTime,fundingTime,"ms offset retained");
      eq(result.settlementScheduleVerified,false,"not full verified schedule");
      eq(result.actualAccountCashflow,false,"not real account cash");
    }],
    ["settled-funding-special-rate-refused",async()=>{
      const fundingTime=T-2*H;
      const fetcher=async()=>new Response(JSON.stringify([{
        symbol:"BTCUSDT",fundingTime,fundingRate:"0.0001",
        markPrice:"100",rateType:"Special"
      }]),{status:200});
      let rejected=false;
      try{await captureHelixSettledFunding("BTC",T-4*H,()=>T,fetcher);}
      catch(e){rejected=String(e).includes("PUBLIC_FUNDING_ROW_INVALID");}
      check(rejected,"unverified Special rate refused");
    }],
    ["settled-funding-full-page-truncated",async()=>{
      const fetcher=async()=>new Response(JSON.stringify(
        Array.from({length:100},(_,i)=>({
          symbol:"BTCUSDT",fundingTime:T-4*H+1000*(i+1),
          fundingRate:"0.0001",markPrice:"100",rateType:"Regular"
        }))
      ),{status:200});
      let rejected=false;
      try{await captureHelixSettledFunding("BTC",T-5*H,()=>T,fetcher);}
      catch(e){rejected=String(e).includes("PUBLIC_FUNDING_HISTORY_PAGINATION_REQUIRED");}
      check(rejected,"truncated page cannot claim complete source");
    }],
    ["profile-preview-guard",()=>{
      for(const mode of ["CAPITAL_GUARD","BALANCED","DYNAMIC"] as const){
        const x=assessHelixRiskMandate(createHelixRiskSelection(mode),10000,2);
        eq(x.accepted,true,"preview accepted");eq(x.liveOrdersAllowed,false,"no live order");
        eq(x.mandate?.savedToAccount,false,"not saved");
        eq(x.mandate?.leverage,1,"leverage fixed");
      }
    }],
    ["profile-max-exposure-cap",()=>{
      for(const mode of ["CAPITAL_GUARD","BALANCED","DYNAMIC"] as const){
        const s=createHelixRiskSelection(mode);
        eq(assessHelixRiskMandate({...s,grossExposurePct:50},10000,2).accepted,false,"over cap");
      }
    }],
    ["invalid-capital-rejected",()=>{
      const s=createHelixRiskSelection("BALANCED");
      eq(assessHelixRiskMandate(s,NaN,2).accepted,false,"non-finite");
      eq(assessHelixRiskMandate(s,10000,0).accepted,false,"zero stop");
    }],
    ["trusted-run-owner-binding",()=>{
      eq(parseHelixBoundRisk(raw(),run())!==null,true,"accepted");
      eq(parseHelixBoundRisk(raw("BALANCED",{owner_user_id:"90000000-0000-4000-8000-000000000132"}),run()),null,"owner spoof");
      eq(parseHelixBoundRisk(raw("BALANCED",{symbols:["SOL"]}),run()),null,"symbol mismatch");
    }],
    ["trusted-risk-ceiling",()=>{
      eq(parseHelixBoundRisk(raw("BALANCED",{risk_per_trade_pct:0.25}),run()),null,"risk bypass");
      eq(parseHelixBoundRisk(raw("BALANCED",{leverage:3}),run()),null,"leverage bypass");
      eq(parseHelixBoundRisk(raw("BALANCED",{paper_only:false}),run()),null,"live bypass");
    }],
    ["three-profiles-model-different-size",()=>{
      const result=(["CAPITAL_GUARD","BALANCED","DYNAMIC"] as const)
        .map(m=>advanceHelixPaper(run(),quote(),verdict(),"decision_size_qa_001",bound(m)));
      for(const r of result)eq(r.action,"OPEN","Paper entry");
      check((result[0]!.fill?.notionalUsd??0)<(result[1]!.fill?.notionalUsd??0),"guard balanced size");
      check((result[1]!.fill?.notionalUsd??0)<(result[2]!.fill?.notionalUsd??0),"balanced dynamic size");
      check((result[2]!.fill?.notionalUsd??0)<=2500,"hard notional");
    }],
    ["no-forged-side",()=>{
      const b={...bound(),direction:"LONG_ONLY" as const};
      const x=advanceHelixPaper(run(),quote(),verdict("SHORT"),"decision_side_qa_001",b);
      eq(x.action,"WAIT","must wait");eq(x.reason,"OWNER_DIRECTION_FILTER","filter");
    }],
    ["no-new-entry-on-thin-wide-book",()=>{
      const q=quote({bid:97,ask:98.5,bidDepthUsd:1,askDepthUsd:1});
      const x=advanceHelixPaper(run(),q,verdict(),"decision_thin_qa_001",bound());
      eq(x.state,"BLOCKED","thin entry forbidden");eq(x.reason,"LIQUIDITY_OR_SPREAD_VETO","market veto");
    }],
    ["protective-exit-refuses-unfillable-book",()=>{
      const q=quote({bid:97,ask:98.5,bidDepthUsd:1,askDepthUsd:1});
      const original=run({open:openPosition()});
      const x=advanceHelixPaper(original,q,null,null,bound());
      eq(x.state,"BLOCKED","no fictional fill");
      eq(x.action,"RISK_HALT","operator must be alerted");
      eq(x.reason,"PROTECTIVE_EXIT_UNFILLABLE_DEPTH","source depth insufficient");
      eq(x.fill,null,"no modeled fill");
      eq(x.next,original,"position stays open");
    }],
    ["protective-close-on-wide-spread-with-covered-book",()=>{
      const q=quote({bid:97,ask:98.5,bidDepthUsd:500,askDepthUsd:500});
      const x=advanceHelixPaper(run({open:openPosition()}),q,null,null,bound());
      eq(x.action,"CLOSE","protective exit");
      eq(x.reason,"STOP_AT_OBSERVED_BOOK","stop reason");
      check((x.fill?.modeledPrice??100)<q.bid,"adverse modeled exit price");
      eq(x.next.open,null,"position removed only on modeled fill");
    }],
    ["long-exit-requires-bid-side-depth-not-ask",()=>{
      const q=quote({bid:97,ask:97.1,bidDepthUsd:1,askDepthUsd:100000});
      const x=advanceHelixPaper(run({open:openPosition()}),q,null,null,bound());
      eq(x.state,"BLOCKED","cannot sell into illiquid bid book");
      eq(x.reason,"PROTECTIVE_EXIT_UNFILLABLE_DEPTH","only bid capacity counts");
      eq(x.fill,null,"no phantom long fill");
    }],
    ["short-exit-requires-ask-side-depth-not-bid",()=>{
      const q=quote({bid:108,ask:108.5,bidDepthUsd:100000,askDepthUsd:1});
      const x=advanceHelixPaper(run({open:openPosition("SHORT")}),q,null,null,bound());
      eq(x.state,"BLOCKED","cannot buy back into illiquid ask book");
      eq(x.reason,"PROTECTIVE_EXIT_UNFILLABLE_DEPTH","only ask capacity counts");
      eq(x.fill,null,"no phantom short fill");
    }],
    ["halted-position-closes-when-book-side-depth-recovers",()=>{
      const halted=run({status:"RISK_HALTED",open:openPosition()});
      const thin=quote({bid:97,ask:98.5,bidDepthUsd:1,askDepthUsd:500});
      const pending=advanceHelixPaper(halted,thin,null,null,bound());
      eq(pending.state,"BLOCKED","blocked until depth recovers");
      eq(pending.next.open,halted.open,"do not erase position");
      const recovered=quote({
        at:T+60000,sourceAt:T+59000,bid:96,ask:96.5,
        bidDepthUsd:500,askDepthUsd:500
      });
      const outcome=advanceHelixPaper(halted,recovered,null,null,bound());
      eq(outcome.action,"CLOSE","protective modeled close after recovery");
      eq(outcome.next.status,"RISK_HALTED","operator halt stays latched");
      eq(outcome.next.open,null,"position closed only after covered book");
    }],
    ["stale-book-blocks-protective-close",()=>{
      const q=quote({bid:97,ask:98.5,bidDepthUsd:1,askDepthUsd:1,sourceAt:T-100000});
      const x=advanceHelixPaper(run({open:openPosition()}),q,null,null,bound());
      eq(x.state,"BLOCKED","stale quote");eq(x.reason,"UNTRUSTED_OR_STALE_BOOK","source");
    }],
    ["stop-gap-long-models-adverse-fill",()=>{
      const x=advanceHelixPaper(run({open:openPosition()}),
        quote({bid:85,ask:85.5}),null,null,bound());
      eq(x.action,"CLOSE","long gap exit");check((x.fill?.modeledPrice??100)<85,"adverse long");
    }],
    ["stop-gap-short-models-adverse-fill",()=>{
      const x=advanceHelixPaper(run({open:openPosition("SHORT")}),
        quote({bid:108,ask:108.5}),null,null,bound());
      eq(x.action,"CLOSE","short gap exit");check((x.fill?.modeledPrice??0)>108.5,"adverse short");
    }],
    ["corrupt-profile-denies-new-entry",()=>{
      const x=advanceHelixPaper(run(),quote(),verdict(),"decision_corrupt_qa_001",
        {...bound(),riskPerTradePct:50});
      eq(x.action,"WAIT","deny corrupted");eq(x.reason,"INVALID_BOUND_RISK_MANDATE","guard");
    }],
    ["corrupt-profile-allows-stop-close",()=>{
      const x=advanceHelixPaper(run({open:openPosition()}),quote({bid:98.5,ask:98.7}),
        null,null,{...bound(),riskPerTradePct:50});
      eq(x.action,"CLOSE","protective close despite bad profile");
    }],
    ["unverified-funding-schedule-never-authorizes-cash-ledger",()=>{
      const position=run({open:{...openPosition(),openedAt:T-5*H,quantity:2}});
      const withOne=stageHelixPaperFunding(position,fundingPage("LONG"));
      eq(withOne.accepted,true,"raw settlement model can be staged");
      eq(withOne.proposals.length,1,"one hypothetical cashflow");
      eq(withOne.fundingTimelineCompletelyVerified,false,
        "one settlement is not independently complete history");
      eq(withOne.databaseCommitted,false,"staged is never a journal write");
      const emptyPage={...fundingPage("LONG"),settled:[]};
      const withoutAny=stageHelixPaperFunding(position,emptyPage);
      eq(withoutAny.fundingTimelineCompletelyVerified,false,
        "empty public page is not independent schedule attestation");
      eq(withoutAny.databaseCommitted,false,"no commit on empty page");
    }],
    ["paper-funding-not-exchange-cash-long",()=>{
      const r=run({open:{...openPosition(),openedAt:T-5*H,stop:95,quantity:2}});
      const staged=stageHelixPaperFunding(r,fundingPage("LONG"));
      eq(staged.accepted,true,"staging accepted");
      eq(staged.databaseCommitted,false,"not DB committed");
      eq(staged.fundingTimelineCompletelyVerified,false,"not full history");
      check(Math.abs((staged.cashflowUsd??0)+0.02)<1e-8,"long modeled debit");
    }],
    ["paper-funding-short-receives",()=>{
      const r=run({open:{...openPosition("SHORT"),openedAt:T-5*H,quantity:2}});
      const staged=stageHelixPaperFunding(r,fundingPage("SHORT"));
      eq(staged.accepted,true,"staging accepted");
      check(Math.abs((staged.cashflowUsd??0)-0.02)<1e-8,"short modeled credit");
    }],
    ["duplicate-funding-rejected",()=>{
      const r=run({open:{...openPosition(),openedAt:T-5*H,quantity:2}});
      const page=fundingPage("LONG");
      const invalid={...page,settled:[page.settled[0]!,page.settled[0]!]};
      const staged=stageHelixPaperFunding(r,invalid);
      eq(staged.accepted,false,"must refuse duplicate");eq(staged.proposals.length,0,"atomic reject");
    }],
    ["stale-funding-rejected",()=>{
      const r=run({open:{...openPosition(),openedAt:T-12*H,quantity:2}});
      const page=fundingPage("LONG");
      const old=T-5*H;
      const event={...page.settled[0]!,fundingTime:old,eventId:"helix_funding_BTC_"+old};
      const staged=stageHelixPaperFunding(r,{...page,settled:[event]});
      eq(staged.accepted,false,"stale settlement rejected");
    }]
  ];
  const failures:{name:string;reason:string}[]=[];
  for(const [name,run] of cases)try{await run()}catch(e){failures.push({name,reason:String(e).slice(0,240)});}
  return {total:cases.length,passed:cases.length-failures.length,failures};
}
Deno.serve(async request=>{
  const url=new URL(request.url);
  if(request.method!=="GET"||!url.pathname.endsWith("/veto-helix-runtime-selftest-qa"))
    return new Response("METHOD_NOT_ALLOWED",{status:405});
  if(Deno.env.get("SUPABASE_URL")!==QA_ORIGIN)
    return new Response("QA_ORIGIN_MISMATCH",{status:503});
  const outcome=await runChecks();
  return new Response(JSON.stringify({
    protocol:"HELIX_QA_PURE_TS_SELFTEST_V2",scope:"NO_DB_NO_MARKET_NO_ORDERS",
    ...outcome,
    result:outcome.failures.length===0?"PASS":"FAIL"
  }),{status:outcome.failures.length===0?200:207,
    headers:{"content-type":"application/json","cache-control":"no-store"}});
});
