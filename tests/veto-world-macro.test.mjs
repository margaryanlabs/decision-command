import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  WORLD_MACRO_INDICATORS, parseWorldMacroCountries,
  parseWorldMacroSeries, compareWorldMacroSeries,
} from "../src/domain/veto-world-macro.ts";

const iso=(id,code,name,region="Europe & Central Asia")=>({
  id,iso2Code:code,name,region:{id:region==="Aggregates"?"NA":"ECS",value:region},
  incomeLevel:{id:"HIC",value:"High income"},
});
const directory=[{page:1,pages:1,total:4},[
  iso("USA","US","United States","North America"),
  iso("GEO","GE","Georgia"),iso("ARM","AM","Armenia"),
  iso("ECA","EC","Europe & Central Asia","Aggregates"),
]];
const records=(country,indicator,values)=>[{page:1,pages:1,total:values.length},
 values.map(([year,value])=>({
   countryiso3code:country,date:String(year),value,indicator:{id:indicator,value:"Metric"},
 }))];
const metric="NY.GDP.MKTP.KD.ZG";
test("WDI official country directory excludes aggregate and discovers economies",()=>{
  const found=parseWorldMacroCountries(directory);
  assert.deepEqual(found.map(x=>x.id),["ARM","GEO","USA"]);
  assert.equal(found[0].region,"Europe & Central Asia");
  assert.equal(Object.keys(WORLD_MACRO_INDICATORS).length,4);
});
test("Annual observations sorted, missing years never interpolated and negative growth preserved",()=>{
  const country=parseWorldMacroCountries(directory).find(x=>x.id==="GEO");
  const data=parseWorldMacroSeries(records("GEO",metric,[
    [2025,6],[2023,null],[2024,-2.25],[2022,0],
  ]),country,metric,2026);
  assert.deepEqual(data.observations,[
    {year:2022,value:0},{year:2024,value:-2.25},{year:2025,value:6},
  ]);
  assert.equal(data.latest.year,2025);
  assert.equal(data.source,"WORLD_BANK_WDI");
});
test("Country comparison uses same published year and correct pp difference",()=>{
  const countries=parseWorldMacroCountries(directory);
  const a=parseWorldMacroSeries(records("USA",metric,[[2024,3],[2025,1.5]]),
    countries.find(x=>x.id==="USA"),metric,2026);
  const b=parseWorldMacroSeries(records("ARM",metric,[[2023,4],[2024,2],[2025,null]]),
    countries.find(x=>x.id==="ARM"),metric,2026);
  assert.deepEqual(compareWorldMacroSeries(a,b),{year:2024,left:3,right:2,difference:1});
  assert.equal(compareWorldMacroSeries(a,a),null);
});
test("Mismatched country/indicator, pagination truncation and duplicate years fail closed",()=>{
  const usa=parseWorldMacroCountries(directory).find(x=>x.id==="USA");
  assert.throws(()=>parseWorldMacroSeries(records("GEO",metric,[[2025,3]]),usa,metric,2026),
    /WDI_SOURCE_MISMATCH/);
  assert.throws(()=>parseWorldMacroSeries(records("USA",metric,[[2025,3],[2025,4]]),usa,metric,2026),
    /WDI_DUPLICATE_YEAR/);
  assert.throws(()=>parseWorldMacroSeries([{page:1,pages:2,total:99},[]],usa,metric,2026),
    /WDI_INCOMPLETE_RESPONSE/);
  assert.throws(()=>parseWorldMacroCountries([{page:1,pages:2,total:1000},[]]),
    /WDI_INCOMPLETE_RESPONSE/);
  assert.throws(()=>parseWorldMacroSeries(records("USA",metric,[[2027,3]]),usa,metric,2026),
    /WDI_INVALID_YEAR/);
});
test("Read-only endpoint, required provenance, independent route, not existing Eye or Scalp",()=>{
  const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const api=read("src/routes/api.charts-world-macro.ts");
  const server=read("src/lib/veto-world-macro.server.ts");
  const route=read("src/routes/_shell.world-macro.tsx");
  assert.match(api,/GET:/);
  assert.doesNotMatch(api,/POST:|sendOrder|executeTrade|apiKey/i);
  assert.match(server,/https:\/\/api\.worldbank\.org\/v2/);
  assert.match(route,/World Development Indicators/);
  assert.match(route,/\/api\/charts-world-macro/);
  assert.match(route,/CC BY 4\.0/);
  assert.match(read("src/routes/_shell.tsx"), /isPublicResearchWorkspace\(pathname\)/);
  assert.match(read("src/domain/veto-charts-workspaces.ts"), /"\/world-macro"/);
});
