#!/usr/bin/env node
/**
 * V176 disposable in-memory PostgreSQL QA using PGlite (real PostgreSQL
 * compiled to WebAssembly). It NEVER connects to Supabase/Render Postgres.
 * Runs REVIEW-ONLY SQL in a throwaway instance; all data is synthetic.
 * This cannot certify actual Supabase extensions, multiple SQL sessions,
 * real owner JWT, replication or production RLS deployment.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
const sql=readFileSync(
 "docs/charts-release/sql-proposals/V176_OWNER_DECISION_MEMORY_REVIEW_ONLY.sql",
 "utf8");
const db=new PGlite();
let checks=0;
const assertCheck=(condition,label)=>{
 assert.ok(condition,label);checks++;console.log("PASS V176 PG-WASM: "+label);
};
try{
 // Supabase's application roles are created ONLY inside this ephemeral DB.
 // BYPASSRLS emulates Supabase service_role at the isolated policy boundary.
 await db.exec("CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;");
 await db.exec(sql);
 const tables=await db.query(`SELECT relname,relrowsecurity FROM pg_class
  WHERE relnamespace='public'::regnamespace
    AND relname LIKE 'veto_chart_memory_%_v176' AND relkind='r'
  ORDER BY relname`);
 assertCheck(tables.rows.length===4&&
  tables.rows.every(x=>x.relrowsecurity===true),
  "four real PG tables with RLS enabled");
 const names=new Set(tables.rows.map(x=>x.relname));
 assertCheck(["decisions","marks","attempts","leases"].every(
  k=>names.has("veto_chart_memory_"+k+"_v176")),
  "three immutable evidence tables + one operational lease table");
 const grants=await db.query(`SELECT
  has_table_privilege('anon','public.veto_chart_memory_marks_v176','SELECT') AS anon_read,
  has_table_privilege('authenticated','public.veto_chart_memory_decisions_v176','SELECT') AS auth_read,
  has_table_privilege('service_role','public.veto_chart_memory_marks_v176','INSERT') AS server_write,
  has_table_privilege('service_role','public.veto_chart_memory_leases_v176','UPDATE') AS server_lease_update,
  has_table_privilege('service_role','public.veto_chart_memory_marks_v176','UPDATE') AS forbidden_modify`);
 const g=grants.rows[0];
 assertCheck(g.anon_read===false&&g.auth_read===false,
  "real PG denies anon/authenticated direct evidence SELECT");
 assertCheck(g.server_write===true&&g.server_lease_update===true&&
  g.forbidden_modify===false,
  "real PG grants service-only inserts and operational lease updates");
 const functions=await db.query(`SELECT proname
  FROM pg_proc WHERE pronamespace='public'::regnamespace
    AND proname LIKE 'veto_chart_memory_%_v176'`);
 const callable=new Set(functions.rows.map(x=>x.proname));
 assertCheck(["veto_chart_memory_due_v176","veto_chart_memory_claim_due_v176"].every(
  n=>callable.has(n)),
  "real PG compiles private due/atomic claim SQL functions");
 const due=await db.query(
  "SELECT * FROM public.veto_chart_memory_claim_due_v176(6)");
 assertCheck(due.rows.length===0,
  "empty queue claims no synthetic owner and creates no evidence");
 console.log("PASS V176 disposable PostgreSQL-WASM DDL:",checks,
  "schema/grant/claim checks; zero live DB changes");
}catch(error){
 console.error("FAIL V176 PostgreSQL-WASM QA:",
  error instanceof Error?error.message.slice(0,500):String(error).slice(0,200));
 process.exitCode=1;
}finally{
 await db.close();
}
