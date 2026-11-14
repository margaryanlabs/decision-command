/**
 * Guardrail for the V176 REVIEW-ONLY SQL. The previous draft accidentally
 * contained a truncated CHECK constraint; source-pattern tests missed it.
 * This scanner validates SQL quoting, PL/pgSQL dollar bodies, balanced
 * parentheses, statement boundaries and critical write-isolation clauses.
 * It is NOT PostgreSQL execution, parsing or a successful migration.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const path="docs/charts-release/sql-proposals/V176_OWNER_DECISION_MEMORY_REVIEW_ONLY.sql";
const sql=readFileSync(path,"utf8");

function analyze(source){
 const statements=[];
 let state="normal",depth=0,current="",dollar="";
 for(let i=0;i<source.length;i++){
  const ch=source[i],next=source[i+1];
  if(state==="line"){
   if(ch==="\n"){state="normal";current+="\n";}
   continue;
  }
  if(state==="block"){
   if(ch==="*"&&next==="/"){state="normal";i++;}
   continue;
  }
  if(state==="single"){
   current+=ch;
   if(ch==="'"&&next==="'"){current+=next;i++;}
   else if(ch==="'")state="normal";
   continue;
  }
  if(state==="double"){
   current+=ch;
   if(ch==='"'&&next==='"'){current+=next;i++;}
   else if(ch==='"')state="normal";
   continue;
  }
  if(state==="dollar"){
   if(source.startsWith(dollar,i)){
    current+=dollar;i+=dollar.length-1;state="normal";
   }else current+=ch;
   continue;
  }
  if(ch==="-"&&next==="-"){state="line";i++;continue;}
  if(ch==="/"&&next==="*"){state="block";i++;continue;}
  if(ch==="'"){state="single";current+=ch;continue;}
  if(ch==='"'){state="double";current+=ch;continue;}
  if(ch==="$"){
   const found=/^\$[A-Za-z0-9_]*\$/.exec(source.slice(i));
   if(found){dollar=found[0];state="dollar";current+=dollar;
    i+=dollar.length-1;continue;}
  }
  if(ch==="(")depth++;
  else if(ch===")")depth--;
  if(depth<0)throw Error("Unexpected SQL closing parenthesis at "+i);
  if(ch===";"&&depth===0){
   if(current.trim())statements.push(current.trim());
   current="";continue;
  }
  current+=ch;
 }
 if(state!=="normal"&&state!=="line")
  throw Error("Unterminated SQL quote/comment/dollar body: "+state);
 if(depth!==0)throw Error("Unbalanced SQL parentheses: "+depth);
 if(current.trim())throw Error("SQL lacks final semicolon: "+current.slice(-80));
 return statements;
}
const statements=analyze(sql);
const normalized=statements.join(";\n");

test("all SQL remains syntactically bounded at the source level",()=>{
 assert.ok(statements.length>=20,statements.length);
 assert.equal(statements[0],"BEGIN");
 assert.equal(statements.at(-1),"COMMIT");
 assert.doesNotMatch(sql,/\\n--/); // literal escaped newlines corrupt reviews
 assert.doesNotMatch(normalized,/CHECK\s*\(\s*reason\s*~[^;]*CREATE\s+FUNCTION/i);
});
test("all three append-only entities have complete checks and foreign keys",()=>{
 const tables=statements.filter(s=>/^CREATE TABLE public\.veto_chart_memory_(?:decisions|marks|attempts)_v176\s*\(/.test(s));
 assert.equal(tables.length,3);
 for(const s of tables){
  assert.match(s,/\)\s*$/);
  assert.match(s,/owner_user_id uuid NOT NULL/);
  assert.match(s,/anchor_id text NOT NULL/);
 }
 const attempts=tables.find(s=>s.includes("attempts_v176"));
 assert.ok(attempts);
 assert.match(attempts,/reason text NOT NULL CHECK\(reason ~ '\^\[A-Z_\]\{3,80\}\$'\)/);
 assert.match(attempts,/FOREIGN KEY\(owner_user_id,anchor_id\)/);
 assert.match(normalized,/CREATE INDEX veto_chart_memory_attempts_v176_fairness/);
});
test("no authenticated client write/read privilege on new tables",()=>{
 assert.doesNotMatch(normalized,/\bGRANT\s+(?:SELECT|INSERT|UPDATE|DELETE)[^;]+\bTO\s+authenticated\b/i);
 assert.doesNotMatch(normalized,/\bCREATE\s+POLICY\b/i);
 for(const table of ["decisions","marks","attempts"]){
  assert.match(normalized,new RegExp(
   "ALTER TABLE public\\.veto_chart_memory_"+table+"_v176 ENABLE ROW LEVEL SECURITY"));
  assert.match(normalized,new RegExp(
   "REVOKE ALL ON TABLE public\\.veto_chart_memory_"+table+"_v176"));
  assert.match(normalized,new RegExp(
   "GRANT SELECT,INSERT ON TABLE public\\.veto_chart_memory_"+table+"_v176"));
 }
});
test("immutable trigger gates update/delete and no DML modifies old price records",()=>{
 for(const table of ["decisions","marks","attempts"])
  assert.match(normalized,new RegExp(
   "BEFORE UPDATE OR DELETE ON public\\.veto_chart_memory_"+table+"_v176"));
 assert.doesNotMatch(normalized,/\bUPDATE\s+public\.veto_chart_memory_\w+/i);
 assert.doesNotMatch(normalized,/\bDELETE\s+FROM\s+public\.veto_chart_memory_\w+/i);
 assert.match(normalized,/RAISE EXCEPTION 'V176_APPEND_ONLY_RECORD'/);
});
test("source retry fairness and private bounded queue stay intact",()=>{
 assert.match(normalized,/a\.attempted_at > now\(\)-INTERVAL '60 minutes'/);
 assert.match(normalized,/GRANT EXECUTE ON FUNCTION public\.veto_chart_memory_due_v176\(integer\)\s+TO service_role/);
 assert.doesNotMatch(normalized,/\bSECURITY\s+DEFINER\b/i);
 assert.match(normalized,/LIMIT GREATEST\(0,LEAST\(p_limit,12\)\)/);
});
test("signed source and outcomes carry explicit not-trade invariants",()=>{
 assert.match(normalized,/signed_anchor->'authorizesLiveOrder'='false'::jsonb/);
 assert.match(normalized,/CHECK\(realized_pnl_usd IS NULL\)/);
 assert.match(normalized,/CHECK\(net_trading_return_pct IS NULL\)/);
 assert.match(normalized,/collection_mode text NOT NULL CHECK/);
 assert.match(normalized,/SCHEDULED_SERVER_SWEEP/);
 assert.match(normalized,/CHECK\(source_closed_at_ms % 14400000=0\)/);
});

test("Postgres independently verifies every closed 4h mark against its original owner decision",()=>{
 assert.match(normalized,/CREATE FUNCTION public\\.veto_chart_memory_v176_validate_mark\\(\\)/);
 assert.match(normalized,/BEFORE INSERT ON public\\.veto_chart_memory_marks_v176/);
 assert.match(normalized,/WHERE d\\.owner_user_id=NEW\\.owner_user_id/);
 assert.match(normalized,/d\\.anchor_id=NEW\\.anchor_id/);
 assert.match(normalized,/origin_closed_ms\\+NEW\\.subsequent_closed_bars\\*14400000/);
 assert.match(normalized,/NEW\\.source_closed_at_ms<=origin_issued_ms/);
 assert.match(normalized,/abs\\(NEW\\.price_move_pct-expected_move\\)>0\\.000001/);
 assert.match(normalized,/REVOKE ALL ON FUNCTION public\\.veto_chart_memory_v176_validate_mark\\(\\)/);
 assert.doesNotMatch(normalized,/CREATE FUNCTION public\\.veto_chart_memory_v176_validate_mark\\(\\)[\\s\\S]*?SECURITY DEFINER/i);
});
