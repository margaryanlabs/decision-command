/**
 * Opt-in external provider smoke probe for isolated QA.
 * VETO_EYE_LIVE_PROVIDER_QA=1 enables read-only public HTTP requests.
 * No credentials, accounts, trades, private endpoints or payments.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {normalizeEyeMacroCalendar} from "../src/domain/eye-macro-calendar.ts";
import {normalizeEyeMacroStatistics} from "../src/domain/eye-macro-statistics.ts";
import {normalizeEyeRss} from "../src/domain/eye-lite-rss.ts";
const enabled=process.env.VETO_EYE_LIVE_PROVIDER_QA==="1";
const options={skip:!enabled};
async function fetchText(url,init={}){
  const response=await fetch(url,{
    ...init,
    cache:"no-store",signal:AbortSignal.timeout(10000),
    headers:{"user-agent":"VETO-EYE-Source-QA/1.0",accept:"*/*",...(init.headers??{})}
  });
  assert.equal(response.ok,true,url+": HTTP "+response.status);
  const raw=await response.text();
  assert.ok(raw.length>50&&raw.length<1_000_000,
    url+": invalid source content length "+raw.length);
  return raw;
}
test("LIVE / BLS iCalendar has current dated CPI/jobs/PPI events",options,async()=>{
  const raw=await fetchText("https://www.bls.gov/schedule/news_release/bls.ics");
  const calendar=normalizeEyeMacroCalendar(raw,Date.now());
  assert.notEqual(calendar.state,"UNAVAILABLE",
    "BLS calendar parser failed: inspect DTSTART and timezone");
  assert.ok(calendar.releases.length>=1,
    "BLS calendar: no relevant event in guarded window");
  assert.ok(calendar.releases.every(e=>e.timeBasis==="BLS_CALENDAR"));
  console.log("BLS_ICS_LIVE_OK",calendar.releases.length);
});
test("LIVE / BLS API V1 latest public CPI/jobs values normalize",options,async()=>{
  const raw=await fetchText("https://api.bls.gov/publicAPI/v1/timeseries/data/",{
    method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({seriesid:["CUUR0000SA0","LNS14000000","CES0000000001"]})
  });
  const x=JSON.parse(raw);
  assert.equal(x.status,"REQUEST_SUCCEEDED",
    "BLS API "+String(x.status)+" "+JSON.stringify(x.message??[]).slice(0,200));
  const result=normalizeEyeMacroStatistics(x,Date.now());
  assert.ok(result.metrics.length>=2,
    "BLS parser: fewer than 2 valid verified monthly series");
  assert.ok(result.metrics.every(m=>m.consensus===null&&m.surprise===null));
  console.log("BLS_V1_LIVE_OK",result.metrics.map(m=>m.id+"@"+m.period).join(","));
});
test("LIVE / official BLS CPI RSS remains source recognized",options,async()=>{
  const raw=await fetchText("https://www.bls.gov/feed/cpi.rss");
  assert.match(raw,/<(?:rss|rdf:RDF|feed)\b/i);
  // Official CPI Atom may have no new entry for >7 days. Probe the actual
  // latest publisher timestamp as the study clock, not today's news freshness.
  const dated=raw.match(/<published>([^<]+)<\/published>/i)?.[1];
  assert.ok(dated&&Number.isFinite(Date.parse(dated)));
  const studyAsOf=Math.min(Date.now(),Date.parse(dated)+2*86400000);
  const articles=normalizeEyeRss(raw,"BLS_CPI",studyAsOf);
  assert.ok(articles.length>=1);
  assert.ok(articles.every(a=>a.source.startsWith("US Bureau of Labor Statistics")));
  console.log("BLS_ATOM_LIVE_OK",articles.length);
});
test("LIVE / public Hyperliquid closed BTC hourly candles",options,async()=>{
  const now=Date.now(),hour=3_600_000;
  const raw=await fetchText("https://api.hyperliquid.xyz/info",{
    method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({type:"candleSnapshot",req:{
      coin:"BTC",interval:"1h",startTime:now-96*hour,endTime:now
    }})
  });
  const candles=JSON.parse(raw);
  assert.ok(Array.isArray(candles)&&candles.length>=24,
    "Hyperliquid public BTC hourly history too short");
  const closed=candles.filter(c=>c&&Number.isSafeInteger(c.t)&&
    Number.isSafeInteger(c.T)&&c.T<=now);
  assert.ok(closed.length>=24&&closed.every(c=>
    c.T-c.t===hour-1&&c.t%hour===0&&
    Number.isFinite(Number(c.c))&&Number(c.c)>0),
    "Hyperliquid returned malformed 1h history");
  console.log("HYPERLIQUID_1H_LIVE_OK",closed.length);
});
