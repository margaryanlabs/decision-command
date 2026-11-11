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
