import test from "node:test";
import assert from "node:assert/strict";
import {readEyeWorkerReceipt,runEyeResearch,validateEyeResearchInput} from "../src/domain/eye-research-run.ts";
const now=Date.parse("2026-11-24T00:00:00Z"), input={country:"ARM",pair:"EURUSD",ticker:"AAPL",year:2026};
const at=new Date(now).toISOString();
const fx={ok:true,series:{source:"ECB_REFERENCE",kind:"REFERENCE_CLOSE",symbol:"EURUSD",interval:"1day",sourceUrl:"https://data.ecb.europa.eu/data/datasets/EXR",retrievedAt:at},readout:{lastClose:1.1,latestDate:"2026-11-23"}};
test("exact FX source, dates, and identifier",()=>{
  assert.equal(readEyeWorkerReceipt("FX",fx,input,now).value,1.1);
  assert.equal(readEyeWorkerReceipt("FX",{...fx,series:{...fx.series,symbol:"USDJPY"}},input,now).status,"UNAVAILABLE");
  assert.equal(readEyeWorkerReceipt("FX",{...fx,readout:{...fx.readout,latestDate:"2026-11-25"}},input,now).status,"UNAVAILABLE");
  assert.equal(readEyeWorkerReceipt("FX",{...fx,series:{...fx.series,sourceUrl:"https://data.ecb.europa.eu.evil.com/"}},input,now).status,"UNAVAILABLE");
});
test("parallel workers, isolated failures, no trade decision",async()=>{
  const calls=[];
  const run=await runEyeResearch(input,new AbortController().signal,async path=>{
    calls.push(path);
    if(path.includes("multi-asset"))return Response.json(fx);
    if(path.includes("world-macro"))return Response.json({ok:true,view:"series",series:{source:"WORLD_BANK_WDI",country:"ARM",indicator:"NY.GDP.MKTP.KD.ZG",latest:{year:2024,value:5.9},sourceUrl:"https://data.worldbank.org/indicator/NY.GDP.MKTP.KD.ZG",retrievedAt:at}});
    throw Error("upstream unavailable");
  },()=>now);
  assert.equal(calls.length,4);assert.equal(run.observed,2);assert.equal(run.requested,4);assert.equal(run.decision,"WAIT");
  assert.ok(run.limitations.includes("INCOMPLETE_SOURCE_COVERAGE"));
});
test("optional issuer, invalid input, and cancellation",async()=>{
  assert.equal(validateEyeResearchInput({...input,country:"../../"},now),false);
  const run=await runEyeResearch({...input,ticker:""},new AbortController().signal,async()=>Response.json({ok:false}),()=>now);
  assert.equal(run.requested,3);assert.equal(run.receipts[3].status,"NOT_REQUESTED");
  const c=new AbortController();c.abort();
  await assert.rejects(runEyeResearch(input,c.signal,async()=>{throw Error("unexpected fetch")},()=>now),/RESEARCH_CANCELLED/);
});
test("treasury and issuer exact identity",()=>{
  const treasury={ok:true,rates:{source:"US_TREASURY_PAR",year:2026,latest:{date:"2026-11-23",yields:{"10Y":4.25}},sourceUrl:"https://home.treasury.gov/resource-center",retrievedAt:at}};
  assert.equal(readEyeWorkerReceipt("RATES",treasury,input,now).value,4.25);
  const sec={ok:true,sourceUrl:"https://www.sec.gov/files/company_tickers.json",issuers:[{symbol:"AAPL",cik:320193,name:"Apple Inc."}]};
  assert.equal(readEyeWorkerReceipt("ISSUER",sec,input,now).status,"OBSERVED");
  assert.equal(readEyeWorkerReceipt("ISSUER",{...sec,issuers:[{...sec.issuers[0],symbol:"MSFT"}]},input,now).status,"UNAVAILABLE");
});

test("old daily observations and stale retrieval cannot appear as current context",()=>{
  assert.equal(readEyeWorkerReceipt("FX",{...fx,readout:{...fx.readout,latestDate:"2026-11-01"}},input,now).status,"UNAVAILABLE");
  assert.equal(readEyeWorkerReceipt("FX",{...fx,series:{...fx.series,retrievedAt:"2026-11-23T00:00:00Z"}},input,now).status,"UNAVAILABLE");
  const treasury={ok:true,rates:{source:"US_TREASURY_PAR",year:2026,latest:{date:"2026-11-01",yields:{"10Y":4.25}},sourceUrl:"https://home.treasury.gov/resource-center",retrievedAt:at}};
  assert.equal(readEyeWorkerReceipt("RATES",treasury,input,now).status,"UNAVAILABLE");
  assert.equal(readEyeWorkerReceipt("RATES",{...treasury,rates:{...treasury.rates,year:2025,latest:{date:"2025-12-31",yields:{"10Y":4.25}}}},{...input,year:2025},now).status,"OBSERVED");
});
