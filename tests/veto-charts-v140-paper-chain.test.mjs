import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseV140PaperDecisionChain} from "../src/domain/veto-charts-v140-paper-chain.ts";
const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");
const RUN="0b78941c-c8d0-4562-8dd0-82c2eb646a40";
const EXEC="205f8cdf-89a4-4b28-904b-5a1742bb9001";
const slot="2026-11-12T09:05:00+00:00";
const rec=(state="CLOSED_MODELED_OUTCOME")=>({
 decision_id:RUN+"/20261112T090500.000000Z",paper_run_id:RUN,
 slot,observed_at:slot,recorded_at:"2026-11-12T09:05:01+00:00",
 decision:state==="OPEN_NO_REALIZED_OUTCOME"?"BUY":"CLOSE",market_price:76123.7,
 execution_id:EXEC,execution:state==="OPEN_NO_REALIZED_OUTCOME"?"BUY":"CLOSE",
 execution_recorded_at:"2026-11-12T09:05:01+00:00",modeled_price:76124,
 fee_usd:0.25,
 outcome_id:state==="CLOSED_MODELED_OUTCOME"?EXEC:null,
 realized_pnl_usd:state==="CLOSED_MODELED_OUTCOME"?-1.45:null,state,
 audit_record_status:"V117_AUDIT_RECORDS_PRESENT",
 decision_audit_hash:"1".repeat(64),execution_audit_hash:"2".repeat(64),
});
const envelope=(record=rec())=>({
 kind:"VETO_CHARTS_PAPER_CHAIN_V140",schema_version:1,
 paper_run_id:RUN,symbol:"BTC",strategy:"VETO_GUARDED",public_observer:true,
 has_chart_scenario_link:false,historical_backfill_performed:false,
 authorizes_real_trade:false,records:[record],record_count:1,
});

test("V140 accepts actual-model close outcomes linked to persisted server row identities",()=>{
 const parsed=parseV140PaperDecisionChain(envelope(),RUN,true);
 assert.ok(parsed);
 assert.equal(parsed.records[0].decision,"CLOSE");
 assert.equal(parsed.records[0].state,"CLOSED_MODELED_OUTCOME");
 assert.equal(parsed.records[0].realized_pnl_usd,-1.45);
 assert.equal(parsed.records[0].outcome_id,EXEC);
 assert.equal(parsed.has_chart_scenario_link,false);
 assert.equal(parsed.authorizes_real_trade,false);
});

test("V140 never treats entry or missing fill as a realized outcome",()=>{
 const open=parseV140PaperDecisionChain(envelope(rec("OPEN_NO_REALIZED_OUTCOME")),RUN,true);
 assert.ok(open);
 assert.equal(open.records[0].outcome_id,null);
 assert.equal(open.records[0].realized_pnl_usd,null);
 const fake=envelope({...rec("OPEN_NO_REALIZED_OUTCOME"),outcome_id:EXEC});
 assert.equal(parseV140PaperDecisionChain(fake,RUN,true),null);
 assert.equal(parseV140PaperDecisionChain(envelope({...rec(),realized_pnl_usd:null}),RUN,true),null);
 assert.equal(parseV140PaperDecisionChain(envelope({...rec(),execution:"BUY"}),RUN,true),null);
});

test("V140 rejects source forgery, owner switches, invalid audit and fake linkage",()=>{
 assert.equal(parseV140PaperDecisionChain(envelope(),RUN,false),null);
 assert.equal(parseV140PaperDecisionChain(envelope(),"00000000-0000-0000-0000-000000000001",true),null);
 assert.equal(parseV140PaperDecisionChain({...envelope(),has_chart_scenario_link:true},RUN,true),null);
 assert.equal(parseV140PaperDecisionChain({...envelope(),authorizes_real_trade:true},RUN,true),null);
 assert.equal(parseV140PaperDecisionChain(envelope({...rec(),execution_audit_hash:null}),RUN,true),null);
 assert.equal(parseV140PaperDecisionChain({...envelope(),records:Array(41).fill(rec()),record_count:41},RUN,true),null);
});

test("V140 SQL is strictly read-only, owner-scoped with public observers and bounded",()=>{
 const sql=read("../supabase/migrations/20261112091342_veto_charts_v140_read_only_paper_decision_chain.sql");
 assert.match(sql,/SECURITY DEFINER/);
 assert.match(sql,/SET search_path TO ''/);
 assert.match(sql,/SELECT auth\.uid\(\)/);
 assert.match(sql,/a\.public_observer IS TRUE/);
 assert.match(sql,/a\.owner_user_id=v_uid/);
 assert.match(sql,/p_limit>40/);
 assert.match(sql,/t\.run_id=p_run_id/);
 assert.match(sql,/f\.run_id=t\.run_id AND f\.slot=t\.slot/);
 assert.match(sql,/r\.decision='CLOSE' AND r\.fill_action='CLOSE'/);
 assert.match(sql,/FROM PUBLIC,anon,authenticated/);
 assert.match(sql,/TO anon,authenticated/);
 assert.match(sql,/'has_chart_scenario_link',false/);
 assert.doesNotMatch(sql,/\b(?:INSERT INTO|DELETE FROM|UPDATE public\.|CREATE TRIGGER|ALTER TABLE)\b/i);
});

test("V140 UI reads only through Charts RPC and revokes stale owner records",()=>{
 const src=read("../src/components/charts/veto-charts-v140-paper-chain.tsx");
 const paper=read("../src/components/charts/veto-auto-paper-live.tsx");
 assert.match(src,/vetoChartsSupabase\(\)/);
 assert.match(src,/client\.rpc\("veto_chart_paper_decision_chain_v140"/);
 assert.match(src,/first\.data\.user\.id!==ownerId/);
 assert.match(src,/second\.data\.user\?\.id!==firstOwner/);
 assert.match(src,/parseV140PaperDecisionChain\(data,runId,publicObserver\)/);
 assert.match(src,/generation\.current\+\+/);
 assert.match(src,/data-v140-paper-chain/);
 assert.match(src,/data-v140-record-state/);
 assert.match(paper,/VetoChartsV140PaperDecisionChain/);
 assert.match(paper,/key=\{run\.id\+"\:"\+authRevision/);
 assert.doesNotMatch(src,/veto_chart_paper_control|\.from\(|localStorage|submitOrder|placeOrder/);
});


test("V176 shows historical HALT/BUY contradictory fill as a mismatch, never as an open outcome",()=>{
 const bad={...rec("OPEN_NO_REALIZED_OUTCOME"),
  decision:"HALT",state:"JOIN_MISSING_OR_MISMATCH"};
 const parsed=parseV140PaperDecisionChain(envelope(bad),RUN,true);
 assert.ok(parsed);
 assert.equal(parsed.records[0].decision,"HALT");
 assert.equal(parsed.records[0].execution,"BUY");
 assert.equal(parsed.records[0].state,"JOIN_MISSING_OR_MISMATCH");
 assert.equal(parsed.records[0].realized_pnl_usd,null);
 assert.equal(parsed.records[0].outcome_id,null);
});
test("V176 never converts HALT discrepancy into verified open/close trade",()=>{
 const bad={...rec("OPEN_NO_REALIZED_OUTCOME"),
  decision:"HALT",state:"JOIN_MISSING_OR_MISMATCH"};
 assert.equal(parseV140PaperDecisionChain(envelope({...bad,state:"OPEN_NO_REALIZED_OUTCOME"}),RUN,true),null);
 assert.equal(parseV140PaperDecisionChain(envelope({...bad,state:"CLOSED_MODELED_OUTCOME"}),RUN,true),null);
 assert.equal(parseV140PaperDecisionChain(envelope({...bad,execution_id:null}),RUN,true),null);
 assert.equal(parseV140PaperDecisionChain(envelope({...bad,execution:null}),RUN,true),null);
 assert.equal(parseV140PaperDecisionChain(envelope({...bad,realized_pnl_usd:12}),RUN,true),null);
 assert.equal(parseV140PaperDecisionChain(envelope({...bad,outcome_id:EXEC}),RUN,true),null);
 assert.equal(parseV140PaperDecisionChain(envelope({...bad,decision:"WAIT"}),RUN,true),null);
});
test("V176 SQL proposal restores visibility without relaxing owner scope or writing to ledger",()=>{
 const sql=read("../docs/charts-release/sql-proposals/V176_V140_HALT_FILL_VISIBILITY_STAGING_ONLY.sql");
 assert.match(sql,/NOT EXECUTED, NOT A MIGRATION/);
 assert.match(sql,/t\.decision='HALT' AND f\.id IS NOT NULL/);
 assert.match(sql,/a\.owner_user_id=v_uid/);
 assert.match(sql,/a\.public_observer IS TRUE/);
 assert.match(sql,/p_limit>40/);
 assert.match(sql,/WHEN r\.fill_id IS NULL OR r\.decision IS DISTINCT FROM r\.fill_action/);
 assert.match(sql,/'authorizes_real_trade',false/);
 assert.doesNotMatch(sql,/\bINSERT INTO\b|\bDELETE FROM\b|\bUPDATE public\./i);
});
