import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {classifyMemoryStoreFailure,publicMemoryFailureCode}
 from "../src/domain/veto-charts-v123-memory-readiness.ts";

test("V123 identifies only exact known PostgREST schema-missing errors",()=>{
 for(const table of ["veto_chart_prospective_receipts","veto_chart_prospective_outcomes"]){
  for(const suffix of ["","?select=receipt_id&limit=1"]){
   assert.equal(classifyMemoryStoreFailure(table+suffix,404,"PGRST205"),"MEMORY_SCHEMA_NOT_APPLIED");
   assert.equal(classifyMemoryStoreFailure(table+suffix,404,"42P01"),"MEMORY_SCHEMA_NOT_APPLIED");
  }
 }
});
test("V123 refuses to mislabel transient errors and unauthorized objects",()=>{
 for(const path of [
  "public.users","veto_chart_paper_agents",
  "../veto_chart_prospective_receipts","veto_chart_prospective_receipts_private",
  "veto_chart_prospective_receipts/../../admin",
 ]){
   assert.equal(classifyMemoryStoreFailure(path,404,"PGRST205"),"STORE_UNAVAILABLE");
 }
 for(const [status,code] of [[403,"PGRST205"],[500,"42P01"],[404,"PGRST116"],
  [404,null],[404,"Unauthorized"],[200,"PGRST205"]]){
  assert.equal(classifyMemoryStoreFailure("veto_chart_prospective_receipts?limit=1",status,code),
   "STORE_UNAVAILABLE");
 }
});
test("V123 public response hides internal DB states",()=>{
 assert.equal(publicMemoryFailureCode("MEMORY_SCHEMA_NOT_APPLIED"),"MEMORY_NOT_READY");
 assert.equal(publicMemoryFailureCode("NOT_CONFIGURED"),"MEMORY_NOT_READY");
 for(const unknown of ["STORE_UNAVAILABLE","RECEIPT_INTEGRITY_FAILED","AUTH_REQUIRED",null]){
  assert.equal(publicMemoryFailureCode(unknown),"MEMORY_UNAVAILABLE");
 }
});
test("V123 code wiring is owner-authenticated and fail-closed",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const storage=read("src/lib/chart-prospective-memory.server.ts");
 const memory=read("src/routes/api.charts-memory.ts");
 const evidence=read("src/routes/api.charts-decision-evidence.ts");
 const panel=read("src/components/charts/veto-charts-prospective-memory.tsx");
 const passport=read("src/components/charts/veto-charts-v122-evidence-passport.tsx");
 assert.match(storage,/classifyMemoryStoreFailure\(path,response\.status,code\)/);
 assert.match(storage,/body\.length<=1200/);
 assert.match(memory,/verifySupabaseUser\(request\)/);
 assert.match(memory,/publicMemoryFailureCode\(result\.status\)/);
 assert.match(evidence,/readOwnedChartDecisionEvidence\(user\.id,receiptId\)/);
 assert.match(evidence,/publicMemoryFailureCode\(result\.status\)/);
 assert.match(panel,/data-v123-memory-readiness/);
 assert.match(passport,/MEMORY_NOT_READY/);
 const qa=read("scripts/veto-charts-v123-owner-isolation-qa.mjs");
 assert.match(qa,/B cannot enumerate A receipt/);
 assert.match(qa,/Forged bearer is rejected/);
 assert.match(qa,/Duplicate receipt query rejected/);
 assert.match(qa,/No bearer token is rejected/);
 assert.match(qa,/No bearer token is rejected/);
 assert.ok(passport.indexOf("const subscription=supabase?.auth.onAuthStateChange")<
           passport.indexOf("void inspect();"),
   "must subscribe before awaiting the first private response");

 assert.doesNotMatch(evidence,/POST:|DELETE:/);
 assert.doesNotMatch(panel,/SERVICE_ROLE_KEY|ADMIN_JWT/);
});
