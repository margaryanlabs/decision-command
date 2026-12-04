import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");
const sql=read("../docs/charts-release/sql-proposals/V199_ATOMIC_EXCHANGE_KEY_REVOCATION.sql");
const bridge=read("../src/lib/veto-charts-live-execution.server.ts");
const route=read("../src/routes/api.charts-live.ts");
const ui=read("../src/components/charts/veto-charts-live-trading-lab.tsx");

test("V199 erases encrypted keys in ONE locked transaction only after PAUSE",()=>{
 assert.match(sql,/vc_live_revoke_exchange_account/);
 assert.match(sql,/for update/);
 assert.match(sql,/a\.status not in \('PAUSED','LIVE_PENDING'\)/);
 assert.match(sql,/if exists \([\s\S]*?vc_live_order_intents/);
 assert.match(sql,/if exists \([\s\S]*?vc_live_exchange_incidents/);
 assert.match(sql,/and i\.resolved_at is null/);
 assert.match(sql,/and o\.state in \('RESERVED','DISPATCHING','ACKNOWLEDGED'/);
 assert.match(sql,/set status='REVOKED',encrypted_credentials=null/);
 assert.match(sql,/return 'KEY_ERASED_AUDIT_RETAINED'/);
 assert.doesNotMatch(sql,/delete\s+from\s+public\.vc_live_order_intents/i);
 assert.doesNotMatch(sql,/delete\s+from\s+public\.vc_live_exchange_incidents/i);
});

test("V199 API invokes server-only RPC rather than racing unlocked read/update",()=>{
 assert.match(bridge,/pauseChartsExchange\(ownerId,accountId\)/);
 assert.match(bridge,/db\(\)\.rpc\("vc_live_revoke_exchange_account"/);
 assert.doesNotMatch(bridge,/\.update\(\{status:"REVOKED",encrypted_credentials:null/);
 assert.match(route,/action==="revoke"/);
 assert.match(route,/verifyVetoChartsUser\(request\)/);
 assert.match(ui,/UNRESOLVED_INCIDENT_REQUIRES_REVIEW/);
});

test("V199 SQL RPC grants exclusively service role",()=>{
 assert.match(sql,/language plpgsql security invoker set search_path=''/);
 assert.match(sql,/revoke all on function public\.vc_live_revoke_exchange_account\([\s\S]*?from public,anon,authenticated/);
 assert.match(sql,/grant execute on function public\.vc_live_revoke_exchange_account\([\s\S]*?to service_role/);
 assert.doesNotMatch(sql,/security definer/i);
});
