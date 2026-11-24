import test from "node:test";
import assert from "node:assert/strict";
import {readEyeAnnualSeries,compareEyeAnnual,fetchEyeAnnualSeries,eyeAnnualAvailability} from "../src/domain/eye-world-economy.ts";
const now=Date.parse("2026-11-24T18:00:00Z"),indicator="NY.GDP.MKTP.KD.ZG";
function raw(country="USA",iso="US",observations=[{year:2023,value:2},{year:2024,value:3}]){
  return {ok:true,view:"series",series:{country,indicator,source:"WORLD_BANK_WDI",sourceUrl:"https://data.worldbank.org/indicator/"+indicator+"?locations="+iso,retrievedAt:new Date(now).toISOString(),observations,latest:observations.at(-1)}};
}
test("same-year comparison ignores nonmatching latest observations",()=>{
  const a=readEyeAnnualSeries(raw(),"USA",indicator,now),b=readEyeAnnualSeries(raw("CHN","CN",[{year:2022,value:3},{year:2023,value:5}]),"CHN",indicator,now);
  const result=compareEyeAnnual(a,b);
  assert.deepEqual(result.latest,{year:2023,left:2,right:5});assert.equal(result.spread,-3);
});
test("reject wrong country, indicator, source and duplicate or future observations",()=>{
  assert.equal(readEyeAnnualSeries(raw(),"CHN",indicator,now),null);
  assert.equal(readEyeAnnualSeries(raw(),"USA","FP.CPI.TOTL.ZG",now),null);
  assert.equal(readEyeAnnualSeries(raw("USA","CN"),"USA",indicator,now),null);
  assert.equal(readEyeAnnualSeries(raw("USA","US",[{year:2024,value:2},{year:2024,value:3}]),"USA",indicator,now),null);
  assert.equal(readEyeAnnualSeries(raw("USA","US",[{year:2027,value:2}]),"USA",indicator,now),null);
});
test("reject stale retrieval and latest mismatch",()=>{
  const r=raw();r.series.retrievedAt="2026-11-23T00:00:00Z";assert.equal(readEyeAnnualSeries(r,"USA",indicator,now),null);
  const s=raw();s.series.latest={year:2024,value:99};assert.equal(readEyeAnnualSeries(s,"USA",indicator,now),null);
});
test("no common year and failed endpoint",async()=>{
  const a=readEyeAnnualSeries(raw(),"USA",indicator,now),b=readEyeAnnualSeries(raw("JPN","JP",[{year:2022,value:3}]),"JPN",indicator,now);
  assert.equal(compareEyeAnnual(a,b),null);
  let path;const result=await fetchEyeAnnualSeries("USA",indicator,new AbortController().signal,async p=>{path=p;return new Response("",{status:503});},()=>now);
  assert.equal(result,null);assert.equal(path,"/api/charts-world-macro?view=series&country=USA&indicator="+indicator);
});

test("partial annual source failure retains observed values without a comparison",()=>{
  const a=readEyeAnnualSeries(raw(),"USA",indicator,now);
  const partial=eyeAnnualAvailability(a,null);
  assert.equal(partial.status,"partial");assert.equal(partial.comparison,null);
  assert.deepEqual(partial.latest,[{year:2024,value:3},null]);
  const reversed=eyeAnnualAvailability(null,a);assert.equal(reversed.status,"partial");assert.deepEqual(reversed.latest,[null,{year:2024,value:3}]);
  assert.equal(eyeAnnualAvailability(null,null).status,"unavailable");
});
