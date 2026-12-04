import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const sql=readFileSync("docs/charts-release/sql-proposals/V176_OWNER_DECISION_MEMORY_REVIEW_ONLY.sql","utf8");
const server=readFileSync("src/lib/veto-charts-v176-memory.server.ts","utf8");
const sweep=readFileSync("src/lib/veto-charts-v176-sweep.server.ts","utf8");
const markTypes=readFileSync("src/domain/veto-charts-v176-memory-contract.ts","utf8");
const lease=readFileSync("src/domain/veto-charts-v176-lease-protocol.ts","utf8");
const route=readFileSync("src/routes/api.charts-memory-sweep.ts","utf8");

test("scheduled workers claim leases atomically through privileged RPC, never read-only queue",()=>{
 assert.match(server,/client\.rpc\("veto_chart_memory_claim_due_v176"/);
 assert.doesNotMatch(server,/client\.rpc\("veto_chart_memory_due_v176"/);
 assert.match(server,/validateV176LeasedDue\(row,Date\.now\(\)\)/);
 assert.match(server,/verifyV175OwnerProspectiveAnchor\(/);
 assert.match(sql,/ON CONFLICT\(owner_user_id,anchor_id\)/);
 assert.match(sql,/DO UPDATE SET lease_token=EXCLUDED\.lease_token/);
 assert.match(sql,/lease_expires_at<=now\(\)/);
});
test("only mutable operational lease records may UPDATE; decision and market evidence stay immutable",()=>{
 assert.match(sql,/CREATE TABLE public\.veto_chart_memory_leases_v176\(/);
 assert.match(sql,/GRANT SELECT,INSERT,UPDATE ON TABLE public\.veto_chart_memory_leases_v176/);
 assert.doesNotMatch(sql,/GRANT SELECT,INSERT,UPDATE ON TABLE public\.veto_chart_memory_(?:decisions|marks|attempts)_v176/);
 assert.match(sql,/ALTER TABLE public\.veto_chart_memory_leases_v176 ENABLE ROW LEVEL SECURITY/);
 assert.match(sql,/REVOKE ALL ON TABLE public\.veto_chart_memory_leases_v176\s+FROM PUBLIC,anon,authenticated/);
 assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.veto_chart_memory_claim_due_v176\(integer\)\s+TO service_role/);
 assert.doesNotMatch(sql,/SECURITY DEFINER/);
});
test("a stale replica cannot write an immutable scheduled price outcome",()=>{
 assert.match(server,/lease_token:leaseToken/);
 assert.match(server,/leaseToken\?\?null/);
 assert.match(server,/scheduled&&\(!leaseToken\|\|!uuid\.test\(leaseToken\)\)/);
 assert.match(markTypes,/lease_token:string\|null/);
 assert.match(sql,/active_lease IS DISTINCT FROM NEW\.lease_token/);
 assert.match(sql,/V176_STALE_SOURCE_LEASE/);
 assert.match(sql,/SELECT l\.lease_token INTO active_lease/);
 assert.match(sql,/FOR SHARE/);
 assert.match(sql,/collection_mode='SCHEDULED_SERVER_SWEEP' AND lease_token IS NOT NULL/);
 assert.match(sql,/collection_mode='USER_REQUESTED_NOT_CONTINUOUS' AND lease_token IS NULL/);
});
test("stale worker cannot impose retry backoff on another owner",()=>{
 assert.match(sweep,/appendV176SweepAttempt\(/);
 assert.match(sweep,/attemptedStatus,attemptedReason,item\.lease_token/);
 assert.match(server,/lease_token:leaseToken/);
 assert.match(sql,/CREATE FUNCTION public\.veto_chart_memory_v176_validate_attempt\(\)/);
 assert.match(sql,/l\.lease_token=NEW\.lease_token/);
 assert.match(sql,/V176_STALE_ATTEMPT_LEASE/);
 assert.match(sql,/l\.lease_expires_at>clock_timestamp\(\)/);
});
test("bounded cron never fetches an expired lease or reads client-submitted owner prices",()=>{
 assert.match(sweep,/Date\.now\(\)>=item\.lease_expires_at_ms/);
 assert.match(sweep,/item\.owner_user_id,item\.signed_anchor,result,item\.lease_token/);
 assert.match(sweep,/createV176SourceBatch\(/);
 assert.match(sweep,/tradeOrdersCreated:0,paperRunsModified:0/);
 assert.match(lease,/V176_CLAIM_TTL_MS=180_000/);
 assert.match(lease,/V176_CLAIM_MAX=6/);
 assert.match(route,/VETO_CHARTS_V176_CRON_SECRET_HEX/);
 assert.match(route,/timingSafeEqual\(/);
 assert.doesNotMatch(route,/request\.json\(|sendOrder|placeOrder|VITE_/);
});
test("SQL remains one BEGIN/COMMIT transaction after lease hardening",()=>{
 assert.equal((sql.match(/^BEGIN;$/gm)||[]).length,1);
 assert.equal((sql.match(/^COMMIT;$/gm)||[]).length,1);
 assert.equal((sql.match(/CREATE TABLE public\.veto_chart_memory_leases_v176\(/g)||[]).length,1);
 assert.equal((sql.match(/CREATE FUNCTION public\.veto_chart_memory_claim_due_v176\(/g)||[]).length,1);
 assert.match(sql,/reason text NOT NULL CHECK\(reason ~ '\^\[A-Z_\]\{3,80\}\$'\)/);
});
