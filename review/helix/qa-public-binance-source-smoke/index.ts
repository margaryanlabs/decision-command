/**
 * HELIX / QA READ-ONLY LIVE PUBLIC BINANCE SOURCE CONNECTIVITY SMOKE.
 * No user accounts, no credentials, no exchange orders, no DB, no scheduler.
 * Exactly five documented public GET requests at most per invocation.
 * This is NOT a market-data SLA or evidence of profitable/tradeable alpha.
 * Deploy only in charts RELEASE QA, then restrict the invocation.
 */
import {captureBinanceHelixSnapshot}
  from "./veto-helix-binance-feed.ts";
import {captureHelixSettledFunding}
  from "./veto-helix-funding-feed.ts";
const QA="https://gwkuwnjwlquolcnwlxug.supabase.co";
const hours=26*3600000;
function code(e:unknown):string{
  if(e instanceof Error){
    return (/^[A-Z_0-9]+$/.test(e.message)?e.message:"PUBLIC_SOURCE_UNAVAILABLE");
  }
  return "PUBLIC_SOURCE_UNAVAILABLE";
}
Deno.serve(async(request)=>{
  const url=new URL(request.url);
  if(request.method!=="GET"||
    !url.pathname.endsWith("/veto-helix-public-source-smoke-qa"))
    return new Response("METHOD_NOT_ALLOWED",{status:405});
  if(Deno.env.get("SUPABASE_URL")!==QA)
    return new Response("QA_ENVIRONMENT_MISMATCH",{status:503});
  const started=Date.now();
  const [book,funding]=await Promise.allSettled([
    captureBinanceHelixSnapshot("BTC",10000,()=>Date.now()),
    captureHelixSettledFunding("BTC",Date.now()-hours,()=>Date.now())
  ]);
  const summary={
    protocol:"HELIX_QA_PUBLIC_BINANCE_READ_ONLY_SMOKE_V1",
    environment:"Charts release QA, NOT production",
    proofScope:"PUBLIC_GET_ONLY_NO_ORDER_NO_ACCOUNT_NO_FUNDING_CASH",
    candleAndBook:book.status==="fulfilled"?{
      status:"OK",symbol:book.value.frame.symbol,
      instrument:book.value.frame.instrument,
      dailyClosed:book.value.frame.daily.length,
      fourHourClosed:book.value.frame.fourHour.length,
      bidBookPresent:book.value.quote.bidDepthUsd>0,
      askBookPresent:book.value.quote.askDepthUsd>0,
      marketTimeOffsetMs:book.value.quote.at-book.value.quote.sourceAt,
      fundingProxyOnly:book.value.rateKind==="PUBLISHED_LAST_FUNDING_RATE_PROXY",
    }:{status:"UNAVAILABLE",reason:code(book.reason)},
    settledFunding:funding.status==="fulfilled"?{
      status:"OK",settledEventCount:funding.value.settled.length,
      settlementTimelineVerified:funding.value.settlementScheduleVerified,
      actualAccountCashflow:funding.value.actualAccountCashflow,
    }:{status:"UNAVAILABLE",reason:code(funding.reason)},
    totalDurationMs:Date.now()-started,
    tradingEnabled:false,
  };
  return new Response(JSON.stringify(summary),{
    status:200,headers:{
      "content-type":"application/json","cache-control":"no-store",
      "x-content-type-options":"nosniff",
    }
  });
});
