import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const oldRoute=readFileSync("src/routes/api.charts-memory.ts","utf8");
const server=readFileSync("src/lib/veto-charts-v176-memory.server.ts","utf8");
const domain=readFileSync("src/domain/veto-charts-v176-memory-contract.ts","utf8");
const sweep=readFileSync("src/lib/veto-charts-v176-sweep.server.ts","utf8");
const cron=readFileSync("src/routes/api.charts-memory-sweep.ts","utf8");
const sql=readFileSync(
 "docs/charts-release/sql-proposals/V176_OWNER_DECISION_MEMORY_REVIEW_ONLY.sql","utf8");
const ui=readFileSync("src/components/charts/veto-charts-v176-decision-memory.tsx","utf8");
const parent=readFileSync("src/components/charts/veto-charts-v172-server-crosscheck.tsx","utf8");
const desk=readFileSync("src/components/charts/veto-charts-v169-research-desk.tsx","utf8");
const research=readFileSync("src/lib/veto-charts-v172-research.server.ts","utf8");
const followup=readFileSync("src/lib/veto-charts-v175-followup.server.ts","utf8");

test("V120 existing memory route remains intact, only adds optional owner-scoped V176 projection",()=>{
 assert.match(oldRoute,/issueProspectiveChartReceipt\(/);
 assert.match(oldRoute,/listProspectiveChartReceipts\(user\.id\)/);
 assert.match(oldRoute,/reviewProspectiveDecisionMemory\(result\.receipts\)/);
 assert.match(oldRoute,/createFileRoute\("\/api\/charts-memory"\)/);
 assert.match(oldRoute,/v176MemoryReadEnabled\(\)/);
 assert.match(oldRoute,/listV176OwnerMemory\(user\.id\)/);
 assert.match(oldRoute,/v176State:/);
 assert.match(oldRoute,/"Vary": "Authorization"/);
});

test("all V176 writes need two server flags and re-verified owner HMAC",()=>{
 assert.match(server,/VETO_CHARTS_V176_MEMORY_WRITE_ENABLED/);
 assert.match(server,/VETO_CHARTS_V176_MEMORY_SCHEMA_APPROVED/);
 assert.match(server,/VETO_CHARTS_AUTH_ORIGIN/);
 assert.match(server,/import "@tanstack\/react-start\/server-only"/);
 assert.match(server,/vetoChartsOwnerStorageConfig\(\)/);
 assert.match(server,/verifyV175OwnerProspectiveAnchor\(rawAnchor,ownerId\)/);
 assert.match(server,/verifyV175OwnerProspectiveAnchor\(stored,ownerId\)/);
 assert.match(server,/projectV176DecisionInsert\(ownerId,anchor\)/);
 assert.match(server,/projectV176ClosedMarks\(anchor,view\)/);
 assert.match(research,/registerV176ServerDecision\(ownerId,prospectiveAnchor\)/);
 assert.match(followup,/appendV176ServerMarks\(ownerId,anchor,view\)/);
 assert.doesNotMatch(server,/SUPABASE_SERVICE_ROLE_KEY\s*[:=]|INSTITUTIONAL_\w+|VITE_VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY/);
});

test("Append-only SQL is a proposal, grants direct clients no access and protects both owner keys",()=>{
 assert.match(sql,/REVIEW ONLY\. DO NOT APPLY/);
 assert.match(sql,/public\.veto_chart_memory_decisions_v176/);
 assert.match(sql,/public\.veto_chart_memory_marks_v176/);
 assert.match(sql,/public\.veto_chart_memory_attempts_v176/);
 assert.match(sql,/PRIMARY KEY\(owner_user_id,anchor_id\)/);
 assert.match(sql,/FOREIGN KEY\(owner_user_id,anchor_id\)/);
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/g);
 assert.match(sql,/REVOKE ALL ON TABLE public\.veto_chart_memory_decisions_v176/);
 assert.match(sql,/REVOKE ALL ON TABLE public\.veto_chart_memory_marks_v176/);
 assert.match(sql,/REVOKE ALL ON TABLE public\.veto_chart_memory_attempts_v176/);
 assert.doesNotMatch(sql,/GRANT SELECT[^;]*TO authenticated/);
 assert.doesNotMatch(sql,/SECURITY DEFINER/);
 assert.match(sql,/GRANT SELECT,INSERT ON TABLE public\.veto_chart_memory_decisions_v176/);
 assert.match(sql,/FOR EACH ROW EXECUTE FUNCTION public\.veto_chart_memory_v176_immutable/);
 assert.doesNotMatch(sql,/\bUPDATE\s+public\.veto_chart_memory/);
 assert.doesNotMatch(sql,/\bDELETE\s+FROM\s+public\.veto_chart_memory/);
});

test("Automatic source sweep is separate, off, bounded and fair under exchange outages",()=>{
 assert.match(cron,/createFileRoute\("\/api\/charts-memory-sweep"\)/);
 assert.match(cron,/const hex=\/\^\[0-9a-fA-F\]\{64\}\$\//);
 assert.match(cron,/timingSafeEqual\(Buffer\.from\(raw,"hex"\)/);
 assert.match(cron,/VETO_CHARTS_V176_CRON_ENABLED/);
 assert.doesNotMatch(cron,/\bGET\s*:/);
 assert.doesNotMatch(cron,/client\.from|request\.json\(|paper_control|sendOrder|placeOrder/);
 assert.match(sweep,/loadV176DueOwnerAnchors\(6\)/);
 assert.match(sweep,/createV176SourceBatch\(async\(coin:V176NativeCoin\)=>/);
 assert.match(sweep,/sharedSource\.get\(coin\)/);
 assert.match(sweep,/providerRequests:sharedSource\.requests\(\)/);
 assert.equal((sweep.match(/fetchCandles\(coin,"4h",200/g)||[]).length,1);
 assert.match(sweep,/appendV176SweepAttempt\(/);
 assert.match(sweep,/SCHEDULED_SERVER_SWEEP/);
 assert.match(sweep,/10\*60_000/);
 assert.match(sql,/a\.attempted_at > now\(\)-INTERVAL '60 minutes'/);
 assert.match(sql,/NOT EXISTS\(/);
 assert.match(sweep,/tradeOrdersCreated:0,paperRunsModified:0/);
});

test("Owner-only V176 history shares existing memory API and never alters Paper Bot",()=>{
 assert.match(ui,/fetch\("\/api\/charts-memory",\{/);
 assert.match(ui,/method:"GET"/);
 assert.match(ui,/client\.auth\.getUser\(\)/);
 assert.match(ui,/after\.data\.user\?\.id!==before\.data\.user\.id/);
 assert.match(ui,/item\.instrument_id===instrumentId/);
 assert.match(desk,/VetoV176DecisionMemory=lazy/);
 assert.match(parent,/state\.memory&&<small className="v176-memory-registered"/);
 assert.match(ui,/Market price change from the reference close/);
 assert.match(ui,/paperLinkEstablished===false&&v.tradePnlAvailable===false/);
 assert.doesNotMatch(ui,/client\.from\(|client\.rpc\(|localStorage|sendOrder|placeOrder/);
});

test("V176 source calculations always say price marks, NEVER profit or trade permission",()=>{
 for(const text of [
  "paperRunId:null","realizedPnlUsd:null","authorizesOrder:false",
  "sourceTrust","projectV176DecisionInsert","projectV176ClosedMarks",
 ])assert.ok(domain.includes(text),text);
 assert.match(server,/mark_sha256/);
 assert.match(server,/planV176MarkAppend\(wanted,prior\.data\)/);
 assert.match(server,/planV176MarkAppend\(wanted,raced\.data\)/);
 assert.match(server,/const write=await client\.from\(MARKS\)\.insert\(missing\)/);
 assert.doesNotMatch(server,/for\(const item of marks\)\s*\{[\s\S]*\.insert\(/);
 assert.match(server,/sameAnchor\(ownerId,existing\.data\.signed_anchor,anchor\)/);
 assert.match(server,/if\(!existing\.data\)return makeV176Ack\("NOT_REGISTERED"\)/);
 assert.doesNotMatch(server,/client\.from\([^)]*\)\.\s*(?:update|delete|upsert)\(/);
});

test("prospective owner decisions cannot be backfilled with a still-valid old signed anchor",()=>{
 assert.match(server,/const issueSkewMs=Math\.abs\(Date\.now\(\)-anchor\.issuedAtMs\)/);
 assert.match(server,/issueSkewMs>120_000/);
 assert.match(sql,/recorded_at BETWEEN/);
 assert.match(sql,/to_timestamp\(issuer_at_ms\/1000\.0\)-INTERVAL '2 minutes'/);
 assert.match(sql,/to_timestamp\(issuer_at_ms\/1000\.0\)\+INTERVAL '2 minutes'/);
});
