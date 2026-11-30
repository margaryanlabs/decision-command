import test from "node:test";
import assert from "node:assert/strict";
import {EYE_SOURCE_REGISTRY} from "../src/domain/eye-lite-context.ts";
import {probeEyeSources} from "../scripts/veto-eye-live-source-probe.mjs";
const now=Date.parse("2026-11-24T18:00:00Z"),clock=()=>now;
test("live source gate rejects a non-local target before network access",async()=>{
  let called=false;
  await assert.rejects(probeEyeSources("https://vetointelligence.com",{clock,fetcher:async()=>{called=true;return Response.json({});}}),/LOCAL_BUILD_REQUIRED/);
  assert.equal(called,false);
});
test("HTTP 200 with empty payload never passes, licensed calls opt-in only",async()=>{
  const paths=[];
  const result=await probeEyeSources("http://127.0.0.1:44981",{clock,fetcher:async url=>{paths.push(url.pathname+url.search);return Response.json({ok:true});}});
  assert.equal(result.passed,false);assert.equal(result.equityGate,"NOT_REQUESTED");
  assert.equal(paths.length,9);assert.ok(paths.every(p=>!p.includes("SPY")&&!p.includes("QQQ")));
  assert.ok(result.results.every(r=>r.status!=="OBSERVED"));
});
test("required equity coverage checks both ETFs; errors never pass",async()=>{
  const paths=[];
  const result=await probeEyeSources("http://127.0.0.1:44981",{clock,requireEquities:true,fetcher:async url=>{paths.push(url.search);return new Response("",{status:503});}});
  assert.equal(result.passed,false);assert.equal(result.equityGate,"REQUIRED");
  assert.equal(paths.length,11);assert.ok(paths.some(p=>p.includes("SPY")));assert.ok(paths.some(p=>p.includes("QQQ")));
});

test("valid complete source observations and matched history pass the local release gate",async()=>{
  const at=new Date(now).toISOString();
  const history=Array.from({length:45},(_,i)=>({date:new Date(now-(45-i)*86400000).toISOString().slice(0,10),close:100+i+(i%3)}));
  const last=history.at(-1);
  const fetcher=async url=>{
    if(url.pathname==="/api/eye-lite-context")return Response.json({asOf:now,collectionStartedAt:now-1000,sources:{news:"READY"},news:[{id:"fixture",timestampBasis:"PUBLISHER_PUBLISHED",publishedAt:now-60000,ingestedAt:now,sourceAdapterId:"FEDERAL_RESERVE"}],sourceReceipts:Object.keys(EYE_SOURCE_REGISTRY).map(id=>({id,status:id==="FEDERAL_RESERVE"?"READY":"UNAVAILABLE",startedAt:now-1000,checkedAt:now,acceptedCount:id==="FEDERAL_RESERVE"?1:null,licensing:"REVIEW_REQUIRED"}))});
    if(url.pathname==="/api/charts-world-macro"){
      const country=url.searchParams.get("country"),indicator=url.searchParams.get("indicator");
      const iso2=country==="USA"?"US":"CN";
      return Response.json({ok:true,view:"series",series:{country,indicator,source:"WORLD_BANK_WDI",sourceUrl:"https://data.worldbank.org/indicator/"+indicator+"?locations="+iso2,retrievedAt:at,observations:[{year:2024,value:2},{year:2025,value:3}],latest:{year:2025,value:3}}});
    }
    if(url.pathname==="/api/charts-us-treasury-rates")return Response.json({ok:true,rates:{source:"US_TREASURY_PAR",year:2026,latest:{date:last.date,yields:{"10Y":4.2}},sourceUrl:"https://home.treasury.gov/resource-center",retrievedAt:at}});
    if(url.pathname==="/api/charts-multi-asset"){
      const symbol=url.searchParams.get("symbol");
      return Response.json({ok:true,series:{source:"ECB_REFERENCE",kind:"REFERENCE_CLOSE",symbol,interval:"1day",sourceUrl:"https://data.ecb.europa.eu/data/datasets/EXR",retrievedAt:at,points:history},readout:{lastClose:last.close,latestDate:last.date}});
    }
    const symbol=url.searchParams.get("symbol"),ids={WTI:"DCOILWTICO",BRENT:"DCOILBRENTEU",NATGAS:"DHHNGSP"};
    return Response.json({ok:true,symbol,history,receipts:[{id:"ENERGY_SPOT",status:"OBSERVED",source:"EIA via FRED",sourceUrl:"https://fred.stlouisfed.org/series/"+ids[symbol],period:last.date,retrievedAt:at,value:last.close,unit:symbol==="NATGAS"?"USD/MMBtu":"USD/barrel",detail:symbol},{id:"ENERGY_RETURN20"},{id:"ENERGY_RANGE20"}]});
  };
  const result=await probeEyeSources("http://127.0.0.1:44981",{clock,fetcher});
  assert.equal(result.passed,true,JSON.stringify(result));
  assert.equal(result.results.length,10);assert.ok(result.results.every(r=>r.status==="OBSERVED"));
  assert.equal(result.results.at(-1).samples,20);
});
