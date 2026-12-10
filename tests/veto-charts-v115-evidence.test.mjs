import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const sql=read("supabase/migrations/20261110122000_veto_chart_paper_v115_history_evidence.sql");
const component=read("src/components/charts/veto-charts-v115-evidence.tsx");
const lab=read("src/components/charts/veto-charts-v112-trading-lab.tsx");

test("V115 read-only RPC is not executable by anonymous guests",()=>{
 assert.match(sql,/CREATE OR REPLACE FUNCTION public\.veto_chart_paper_evidence/);
 assert.match(sql,/SECURITY DEFINER/);
 assert.match(sql,/SET search_path = ''/);
 assert.match(sql,/IF v_user IS NULL THEN/);
 assert.match(sql,/REVOKE ALL ON FUNCTION public\.veto_chart_paper_evidence\(uuid,timestamptz,integer\)\s+FROM PUBLIC,anon,authenticated/);
 assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.veto_chart_paper_evidence\(uuid,timestamptz,integer\)\s+TO authenticated/);
});
test("V115 checks ownership before reading fills and observes public-only boundary",()=>{
 assert.match(sql,/owner_user_id=v_user AND public_observer=false/);
 assert.match(sql,/public_observer=true OR \(owner_user_id=v_user AND public_observer=false\)/);
 assert.match(sql,/PAPER_RUN_NOT_FOUND/);
 assert.match(sql,/run_id=p_run_id/g);
 assert.match(sql,/p_page_limit < 1 OR p_page_limit > 60/);
 assert.doesNotMatch(sql,/\b(?:INSERT INTO|DELETE FROM|UPDATE public\.)\b/i);
});
test("V115 retains whole-run tick and fill counts and uses stable cursor pagination",()=>{
 assert.match(sql,/count\(\*\) FILTER \(WHERE action='CLOSE'\)/);
 assert.match(sql,/row_number\(\) OVER \(ORDER BY slot\)/);
 assert.match(sql,/max\(equity_usd\) OVER/);
 assert.match(sql,/slot<p_before/);
 assert.match(sql,/ORDER BY slot DESC LIMIT p_page_limit/);
 assert.match(sql,/SELECT exists\(/);
 assert.match(sql,/v_oldest_slot/);
 assert.match(sql,/'has_more',v_has_more/);
 assert.match(sql,/'next_before',CASE WHEN v_has_more THEN v_oldest_slot ELSE NULL END/);
});
test("V115 never equates descriptive sample gates to certified real trading",()=>{
 assert.match(sql,/'eligible_for_real_trading',false/);
 assert.match(sql,/'independent_performance_proof',false/);
 assert.match(sql,/'No external tamper-evident audit\/immutable archival'/);
 assert.match(sql,/v_observed_days>=30/);
 assert.match(sql,/v_close_count>=100/);
 assert.match(sql,/coalesce\(v_coverage,0\)>=95/);
});
test("V115 owner journal and public Strategy Lab consume only gated evidence RPC",()=>{
 assert.match(lab,/VetoChartsPaperEvidence/);
 assert.match(lab,/publicObserver=\{false\}/);
 assert.match(lab,/publicObserver=\{true\}/);
 assert.match(lab,/data-v115-public-proof/);
 assert.match(component,/data-v115-paper-evidence/);
 assert.match(component,/client\.rpc\("veto_chart_paper_evidence"/);
 assert.match(component,/decode\(raw,runId,publicObserver\)/);
 assert.match(component,/p_page_limit:40/);
 assert.match(component,/ids=new Set\(prev\.fills\.map/);
 assert.match(component,/setData\(prev=>/);
 assert.match(component,/has_more&&data\.next_before/);
 assert.match(component,/eligible_for_real_trading!==false/);
 assert.match(component,/independent_performance_proof!==false/);
 assert.doesNotMatch(component,/sendOrder|orderSend|privateKey|apiSecret/);
});
test("V115 chart samples are historical equity and do not invent future points",()=>{
 assert.match(component,/samples\.map\(s=>\(\{at:Date\.parse\(s\.at\),v:s\.equity\}\)\)/);
 assert.match(component,/data-v115-equity-chart/);
 assert.match(component,/samples\.length<2/);
 assert.match(component,/Math\.max\(\.\.\.values,baseline\)/);
 assert.match(component,/Реальная торговля|Real Trading/);
});


test("V115 history is verified before and after RPC and retired on owner change",async()=>{
 const body=component.match(/const fetchPage=useCallback\(async\(cursor:string\|null,replace:boolean\)=>\{\n([\s\S]*?)\n \},\[runId,publicObserver\]\);/)?.[1];
 assert.ok(body);
 const execute=new Function("cursor","replace","epoch","verifiedOwner","client","runId","publicObserver","withPaperReadDeadline","decode","setLoading","setError","setData","setMoreBusy","return (async()=>{"+body+"})();");
 for(const mode of ["same","changed","signedout","retired","unverified","pagination-other","transport-error"]){
  const replace=mode!=="pagination-other",epoch={current:0},owner={current:replace?null:"old"};
  let data={fills:[{id:"old"}]},error="",reads=0,rpcs=0,decoded=0;
  const record={fills:[{id:"new"}]};
  const user=id=>({error:null,data:{user:id?{id}:null}});
  const client={auth:{getUser:async()=>{
   reads++;
   if(reads===1)return user(mode==="unverified"?null:"a");
   return user(mode==="changed"?"b":mode==="signedout"?null:"a");
  }},rpc:(name,args)=>{
   assert.equal(name,"veto_chart_paper_evidence");
   assert.equal(args.p_page_limit,40);rpcs++;
   return {abortSignal:async()=>{
    if(mode==="retired"){epoch.current++;owner.current=null;data=null;}
    if(mode==="transport-error")return {data:null,error:"sensitive backend detail"};
    return {data:record,error:null};
   }};
  }};
  await execute(null,replace,epoch,owner,client,"run",false,async fn=>fn({aborted:false}),raw=>{decoded++;return raw;},
   ()=>{},value=>{error=value;},value=>{data=typeof value==="function"?value(data):value;},()=>{});
  assert.equal(rpcs,["unverified","pagination-other"].includes(mode)?0:1);
  assert.equal(decoded,mode==="same"?1:0);
  assert.deepEqual(data,mode==="same"?record:null);
  assert.equal(owner.current,mode==="same"?"a":null);
  assert.equal(error.includes("sensitive backend detail"),false);
  if(!["same","retired"].includes(mode))assert.match(error,/История недоступна/);
 }
});

test("V115 auth event revokes the loaded ledger and invalidates pending pages",()=>{
 const body=component.match(/onAuthStateChange\(\(event,session\)=>\{\n([\s\S]*?)\n  \}\);/)?.[1];
 assert.ok(body);
 const change=new Function("event","session","epoch","verifiedOwner","setData","setLoading","setMoreBusy","setError",body);
 for(const [event,incoming,kept] of [["INITIAL_SESSION","b",true],["TOKEN_REFRESHED","a",true],["USER_UPDATED","a",true],["SIGNED_IN","b",false],["SIGNED_OUT","a",false],["TOKEN_REFRESHED",null,false]]){
  const epoch={current:1},owner={current:"a"};
  let data={id:"private"},loading=true,more=true,error="";
  change(event,incoming?{user:{id:incoming}}:null,epoch,owner,v=>data=v,v=>loading=v,v=>more=v,v=>error=v);
  assert.equal(epoch.current,kept?1:2);
  assert.equal(owner.current,kept?"a":null);
  assert.equal(!!data,kept);
  assert.equal(loading,kept);
  assert.equal(more,kept);
  assert.equal(!!error,!kept);
 }
 assert.match(component,/subscription\?\.data.subscription.unsubscribe\(\)/);
});

import {validPaperEvidencePage} from "../src/domain/veto-paper-evidence-page.ts";
test("V115 rejects damaged rows and ambiguous cursor pages instead of silently filtering",()=>{
 const at="2026-11-02T12:00:00Z",before="2026-11-02T11:59:00Z";
 const fill={id:"a",slot:at,action:"CLOSE",symbol:"BTC",modeled_price:100,market_price:100,
  notional_usd:100,fee_usd:1,pnl_usd:-2,reason:"QA",recorded_at:at};
 const second={...fill,id:"b",slot:before};
 const good={symbol:"BTC",tick_count:10,full_fill_count:3,full_closed_count:2,full_profitable_closed_count:1,
  equity_samples:[{at:before,equity:1000},{at,equity:999}],fills:[fill,second],has_more:true,next_before:before};
 assert.equal(validPaperEvidencePage(good),true);
 assert.equal(validPaperEvidencePage({...good,fills:[],has_more:false,next_before:null}),true);
 for(const bad of [
  {...good,equity_samples:[{at:"invalid",equity:1000}]},
  {...good,equity_samples:[...good.equity_samples].reverse()},
  {...good,equity_samples:[{at,equity:-1}]},
  {...good,fills:[fill,{...second,id:fill.id}]},
  {...good,fills:[second,fill]},
  {...good,fills:[fill,{...second,slot:at}]},
  {...good,fills:[{...fill,symbol:"ETH"},second]},
  {...good,fills:[{...fill,market_price:0},second]},
  {...good,fills:[{...fill,fee_usd:-1},second]},
  {...good,full_closed_count:4},
  {...good,full_profitable_closed_count:3},
  {...good,tick_count:1},
  {...good,next_before:at},
  {...good,has_more:false},
  {...good,fills:[]}
 ])assert.equal(validPaperEvidencePage(bad),false);
});
