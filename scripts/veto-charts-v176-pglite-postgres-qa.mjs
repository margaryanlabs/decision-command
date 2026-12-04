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
 // Functional PostgreSQL trigger/queue checks with synthetic, BACKDATED
 // fixtures in this throwaway database ONLY. No actual V175 HMAC, user,
 // exchange source or investor outcome is created.
 const nowMs=Date.now(),H4=14_400_000;
 const closed=Math.floor(nowMs/H4)*H4-2*H4;
 const issued=closed+60_000;
 const owner="11111111-1111-4111-8111-111111111111";
 const anchorId="v175-"+"a".repeat(64);
 const signed={
  kind:"VETO_CHARTS_SERVER_PROSPECTIVE_ANCHOR_V175",
  anchorId,instrumentId:"HYPERLIQUID:PERP:BTC",
  provenance:"CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED",
  adaptiveTrendStatus:"NO_TRADE",adaptiveTrendReason:"NO_SETUP",
  confirmedBreakoutStatus:"NO_TRADE",
  confirmedBreakoutReason:"NO_BREAKOUT",
  storedInOwnerLedger:false,hasPaperLink:false,paperRunId:null,
  authorizesPaperOrder:false,authorizesLiveOrder:false,realizedPnlUsd:null,
 };
 await db.query(`INSERT INTO public.veto_chart_memory_decisions_v176
 (owner_user_id,anchor_id,instrument_id,decision_as_of_ms,
  reference_closed_at_ms,reference_close,issuer_at_ms,expires_at_ms,
  adaptive_trend_status,adaptive_trend_reason,
  confirmed_breakout_status,confirmed_breakout_reason,
  signed_anchor,recorded_at)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,
        to_timestamp($14::double precision/1000.0))`,[
 owner,anchorId,signed.instrumentId,closed+30_000,closed,20_000,
 issued,issued+1_209_600_000,"NO_TRADE","NO_SETUP",
 "NO_TRADE","NO_BREAKOUT",JSON.stringify(signed),issued,
 ]);
 const first=await db.query(
  "SELECT * FROM public.veto_chart_memory_claim_due_v176(6)");
 assertCheck(first.rows.length===1&&first.rows[0].owner_user_id===owner,
  "real PG atomically claims one synthetic due owner");
 const token=first.rows[0].lease_token;
 assertCheck(typeof token==="string"&&/^[a-f0-9-]{36}$/i.test(token),
  "real PG claim returns a server-side UUID lease token");
 const second=await db.query(
  "SELECT * FROM public.veto_chart_memory_claim_due_v176(6)");
 assertCheck(second.rows.length===0,
  "second server cannot claim same unexpired owner decision");
 const markSql=`INSERT INTO public.veto_chart_memory_marks_v176
  (owner_user_id,anchor_id,subsequent_closed_bars,source_closed_at_ms,
   source_close,price_move_pct,source_fetched_at_ms,mark_sha256,
   collection_mode,lease_token)
 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`;
 const mark=[
  owner,anchorId,1,closed+H4,21_000,5,nowMs,"b".repeat(64),
  "SCHEDULED_SERVER_SWEEP",token,
 ];
 const errorCode=async(fn)=>{
  try{await fn();return "NO_ERROR";}
  catch(e){return e?.cause?.code??e?.code??"PG_REJECTED";}
 };
 const stale=await errorCode(()=>db.query(markSql,[
  ...mark.slice(0,9),"22222222-2222-4222-8222-222222222222",
 ]));
 assertCheck(stale!=="NO_ERROR",
  "PG INSERT trigger rejects a foreign/stale scheduled lease token");
 await db.query(markSql,mark);
 const stored=await db.query(`SELECT count(*)::integer AS n
  FROM public.veto_chart_memory_marks_v176 WHERE owner_user_id=$1`,[owner]);
 assertCheck(stored.rows[0].n===1,
  "PG INSERT trigger accepts exact owner, token and first closed 4h mark");
 const invalidHorizon=await errorCode(()=>db.query(markSql,[
  ...mark.slice(0,2),6,closed+H4,21_000,5,nowMs,"c".repeat(64),
  "USER_REQUESTED_NOT_CONTINUOUS",null,
 ]));
 assertCheck(invalidHorizon!=="NO_ERROR",
  "PG rejects a timestamp falsely attributed to sixth closed 4h candle");
 const changed=await errorCode(()=>db.query(
  "UPDATE public.veto_chart_memory_marks_v176 SET source_close=22_000 WHERE owner_user_id=$1",[owner]));
 assertCheck(changed!=="NO_ERROR",
  "PG append-only trigger rejects rewriting original source price");
 const deleted=await errorCode(()=>db.query(
  "DELETE FROM public.veto_chart_memory_marks_v176 WHERE owner_user_id=$1",[owner]));
 assertCheck(deleted!=="NO_ERROR",
  "PG append-only trigger rejects deletion of source evidence");
 await db.exec("SET ROLE anon");
 const denied=await errorCode(()=>db.query(
  "SELECT * FROM public.veto_chart_memory_decisions_v176 LIMIT 1"));
 await db.exec("RESET ROLE");
 assertCheck(denied!=="NO_ERROR",
  "real PG anon cannot SELECT the synthetic owner's decision");
 console.log("PASS V176 disposable PG-WASM DDL + DML:",
  checks,"checks including lease fencing and immutable source outcomes",
  "(no Supabase DB, no user trades)");

}catch(error){
 console.error("FAIL V176 PostgreSQL-WASM QA:",
  error instanceof Error?error.message.slice(0,500):String(error).slice(0,200));
 process.exitCode=1;
}finally{
 await db.close();
}
