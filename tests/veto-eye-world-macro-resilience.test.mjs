import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import * as domain from "../src/domain/veto-world-macro.ts";
const metric="NY.GDP.MKTP.KD.ZG";
function load(){
  const source=readFileSync(new URL("../src/lib/veto-world-macro.server.ts",import.meta.url),"utf8");
  const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const exports={};new Function("exports","require",compiled.outputText)(exports,k=>{
    if(k==="@tanstack/react-start/server-only")return {};
    if(k==="../domain/veto-world-macro")return domain;
    throw Error(k);
  });return exports.worldMacroResearch;
}
const directory=[{page:1,pages:1},["ARM","GEO"].map((id,i)=>({id,iso2Code:i?"GE":"AM",name:id,region:{id:"ECS",value:"Europe"},incomeLevel:{value:"Income"}}))];
const payload=id=>[{page:1,pages:1},[{countryiso3code:id,date:"2025",value:7,indicator:{id:metric}}]];
test("concurrent country and series requests share one upstream operation",async()=>{
  const research=load();let dirs=0,series=0;
  const fetcher=async url=>{if(url.includes("/country?")){dirs++;return Response.json(directory);}series++;return Response.json(payload("ARM"));};
  const results=await Promise.all(Array.from({length:8},()=>research("series","ARM",metric,fetcher)));
  assert.ok(results.every(x=>x.ok&&x.series.latest.value===7));assert.equal(dirs,1);assert.equal(series,1);
});
test("fast 503 is retried once; rate-limit and invalid source data are not retried",async()=>{
  const research=load();let calls=0;
  const fetcher=async url=>{if(url.includes("/country?"))return Response.json(directory);calls++;return calls===1?new Response("",{status:503}):Response.json(payload("ARM"));};
  assert.equal((await research("series","ARM",metric,fetcher)).ok,true);assert.equal(calls,2);
  let limited=0;const limit=async()=>{limited++;return new Response("",{status:429});};
  assert.deepEqual(await research("series","GEO",metric,limit),{ok:false,code:"WDI_RATE_LIMIT"});assert.equal(limited,1);
  let invalid=0;const wrong=async()=>{invalid++;return Response.json(payload("ARM"));};
  assert.deepEqual(await research("series","GEO",metric,wrong),{ok:false,code:"WDI_SOURCE_MISMATCH"});assert.equal(invalid,1);
});
test("failed requests release their pending slot and never fabricate data",async()=>{
  const research=load();let calls=0;
  const fetcher=async url=>{if(url.includes("/country?"))return Response.json(directory);calls++;return new Response("",{status:503});};
  assert.equal((await research("series","ARM",metric,fetcher)).ok,false);assert.equal(calls,2);
  assert.equal((await research("series","ARM",metric,async()=>Response.json(payload("ARM")))).ok,true);
});
