import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
const source=readFileSync(new URL("../src/lib/veto-charts-auth.server.ts",import.meta.url),"utf8");
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
const id="11111111-1111-4111-8111-111111111111";
const request=new Request("https://fixture.invalid",{headers:{Authorization:"Bearer fixture"}});
function fixture(response){
 const exports={},calls=[];
 const env={VETO_CHARTS_SUPABASE_URL:"https://zomtqhwbkzvgbaxfzxvs.supabase.co",VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_fixture123456"};
 new Function("exports","require","process","fetch",compiled.outputText)(exports,name=>{assert.equal(name,"@tanstack/react-start/server-only");return {};},{env},async(url,init)=>{calls.push({url,init});return response;});
 return {verify:exports.verifyVetoChartsUser,calls};
}
test("identity lookup prohibits redirects and accepts bounded JSON",async()=>{
 const f=fixture(Response.json({id}));assert.deepEqual(await f.verify(request),{id});
 assert.equal(f.calls[0].init.redirect,"error");
 assert.equal(f.calls[0].init.cache,"no-store");
 assert.equal(f.calls[0].url,"https://zomtqhwbkzvgbaxfzxvs.supabase.co/auth/v1/user");
});
test("oversized streamed response without length fails closed",async()=>{
 const f=fixture(new Response(JSON.stringify({id,padding:"x".repeat(17000)}),{headers:{"Content-Type":"application/json"}}));
 await assert.rejects(()=>f.verify(request),/VETO_CHARTS_AUTH_INVALID/);
});
test("invalid response types, malformed length and malformed UTF8 rejected",async()=>{
 for(const r of [new Response(JSON.stringify({id})),new Response(JSON.stringify({id}),{headers:{"Content-Type":"application/json","Content-Length":"invalid"}}),new Response(Uint8Array.of(255),{headers:{"Content-Type":"application/json"}})]){
  await assert.rejects(()=>fixture(r).verify(request));
 }
});
test("auth denial and malformed identity remain closed",async()=>{
 assert.equal(await fixture(new Response(null,{status:401})).verify(request),null);
 assert.equal(await fixture(Response.json({id:"bad"})).verify(request),null);
});
