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
// This diagnostic fetches live public exchange endpoints. Never expose it as
// an unauthenticated GET that anyone can repeatedly invoke at the venue.
// Token remains only in the isolated QA Edge environment (not a VITE key).
const QA_TOKEN_ENV="HELIX_QA_SOURCE_SMOKE_TOKEN";
async function authorized(request:Request):Promise<boolean>{
 const configured=Deno.env.get(QA_TOKEN_ENV);
 const header=request.headers.get("authorization")??"";
 if(!configured||configured.length<32||configured.length>256||
    !header.startsWith("Bearer ")||header.length>300)return false;
 const presented=header.slice(7);
 if(presented.length<32||presented.length>256)return false;
 // SHA-256 makes both sides fixed length; byte compare has no early exit.
 const utf8=new TextEncoder();
 const [a,b]=await Promise.all([
  crypto.subtle.digest("SHA-256",utf8.encode(configured)),
  crypto.subtle.digest("SHA-256",utf8.encode(presented))
 ]);
 const left=new Uint8Array(a),right=new Uint8Array(b);let mismatch=0;
 for(let i=0;i<left.length;i++)mismatch|=left[i]!^right[i]!;
 return mismatch===0;
}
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
  if(!Deno.env.get(QA_TOKEN_ENV)||Deno.env.get(QA_TOKEN_ENV)!.length<32)
    return new Response("QA_OPERATOR_TOKEN_NOT_CONFIGURED",{
     status:503,headers:{"Cache-Control":"no-store"},
    });
  if(!await authorized(request))
    return new Response("UNAUTHORIZED",{
     status:401,headers:{"WWW-Authenticate":"Bearer","Cache-Control":"no-store"},
    });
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
