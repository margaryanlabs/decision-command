import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const sql=readFileSync(new URL(
 "../docs/charts-release/sql-proposals/V175_RISK_HALTED_FORWARD_EXIT_STAGING_ONLY.sql",
 import.meta.url),"utf8");
const workflow=readFileSync(new URL(
 "../.github/workflows/veto-charts-release-qa.yml",import.meta.url),"utf8");

test("staging design is isolated from production and not a migration",()=>{
 assert.match(sql,/STAGING ONLY/);
 assert.match(sql,/NOT EXECUTED/);
 assert.match(sql,/NOT IN supabase\/migrations/);
 assert.match(sql,/begin;/i);
 assert.match(sql,/commit;/i);
});
test("worker schedules halted virtual exposure before normal entries",()=>{
 assert.match(sql,/status in \('PAUSED','RISK_HALTED'\) and qty>0/);
 assert.match(sql,/when status='RISK_HALTED' then 0/);
 assert.match(sql,/when status='PAUSED' then 1/);
});
test("halted worker never re-opens a long and uses fresh source exit",()=>{
 assert.match(sql,/r\.status in \('PAUSED','RISK_HALTED'\) and r\.qty>0/);
 assert.match(sql,/if r\.status='RISK_HALTED' then\s+v_signal:='SELL'/);
 assert.match(sql,/HALTED_OPEN_POSITION_EXIT/);
 assert.match(sql,/p_at<v_now-interval '40 seconds'/);
 assert.match(sql,/v_price:=p_price\*\(1-\.0002\)/);
 assert.match(sql,/v_fee:=v_notional\*\.0007/);
 assert.match(sql,/v_status:=r\.status/);
});
test("risk-halted modeled CLOSE keeps matching tick and audit event",()=>{
 assert.match(sql,/if v_decision<>'CLOSE' then v_decision:='HALT'; end if/);
 assert.match(sql,/v_decision in \('BUY','CLOSE'\)/);
 assert.match(sql,/values\(r\.id,slot,p_at,p_price,v_decision/);
});
test("proposal changes are included in review QA without applying SQL",()=>{
 assert.match(workflow,/"docs\/charts-release\/sql-proposals\/\*\*"/);
 assert.match(workflow,/tests\/veto-charts-v175-risk-halt-sql-contract\.test\.mjs/);
 assert.doesNotMatch(workflow,/psql.*V175_RISK_HALTED_FORWARD_EXIT/);
});
