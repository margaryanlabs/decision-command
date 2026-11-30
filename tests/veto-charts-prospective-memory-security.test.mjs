import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const migration = source("db/migrations/20261105_v210_chart_prospective_memory.sql");
const server = source("src/lib/chart-prospective-memory.server.ts");
const historical = source("src/lib/chart-historical-candles.server.ts");
const integrity = source("src/lib/chart-receipt-integrity.ts");
const captureApi = source("src/routes/api.charts-memory.ts");
const outcomeApi = source("src/routes/api.charts-memory-assess.ts");
const client = source("src/components/charts/veto-charts-prospective-memory.tsx");

test("SQL grants only service-role access, denies updates/deletes and enforces recorded time", () => {
  assert.match(migration, /enable row level security/);
  assert.match(migration, /revoke all on public\.veto_chart_prospective_receipts from public, anon, authenticated/);
  assert.match(migration, /revoke all on public\.veto_chart_prospective_outcomes from public, anon, authenticated/);
  assert.match(migration, /grant select, insert on public\.veto_chart_prospective_receipts to service_role/);
  assert.match(migration, /before update or delete on public\.veto_chart_prospective_receipts/);
  assert.match(migration, /before update or delete on public\.veto_chart_prospective_outcomes/);
  assert.match(migration, /recorded_at < observed_close_at/);
  assert.match(migration, /to_timestamp\(issued_at_ms/);
  assert.doesNotMatch(migration, /grant (?:insert|update|delete)[^\n]* to (?:anon|authenticated)/i);
});
test("server reconstructs source and outcome, not client-provided OHLCV/forecasts", () => {
  assert.match(server, /fetchCandles\(args\.symbol, args\.interval, 240/);
  assert.match(server, /const issuedAtMs = Date\.now\(\)/);
  assert.match(server, /buildChartIntelligence/);
  assert.match(server, /buildScenarioResearch/);
  assert.match(server, /prepareProspectiveSnapshot/);
  assert.match(server, /fetchHistoricalOutcomeWindow/);
  assert.match(historical, /SOURCE_REVISION_OR_WINDOW_GAP/);
  assert.match(historical, /startTime/);
  assert.match(server, /assessProspectiveHypothesis/);
  assert.match(server, /shaRecordSource\(snapshot\.sourceBars\)/);
  assert.match(server, /SUPABASE_SERVICE_ROLE_KEY/);
});
test("API performs authenticated owner-scoped access with bounded request data", () => {
  for (const route of [captureApi, outcomeApi]) {
    assert.match(route, /verifyVetoChartsUser\(request\)/);
    assert.match(route, /AUTH_REQUIRED/);
    assert.match(route, /received|total/);
    assert.doesNotMatch(route, /service_role|SERVICE_ROLE_KEY/);
  }
  assert.match(captureApi, /Object\.keys\(data\)\.length !== 2/);
  assert.match(outcomeApi, /Object\.keys\(input\)\.length !== 1/);
});
test("one receipt per candle and integrity-checked history retrieval", () => {
  assert.match(migration, /unique \(owner_id, symbol, timeframe, observed_close_at\)/);
  assert.doesNotMatch(migration,
    /unique \(owner_id, symbol, timeframe, observed_close_at, source_sha256\)/);
  assert.match(server, /function reconstructStoredSnapshot/);
  assert.match(server, /raw\.some\(\(row\) =>/);
  assert.match(server, /row\["owner_id"\] !== ownerId \|\| reconstructStoredSnapshot\(row\) === null/);
  assert.match(server, /RECEIPT_INTEGRITY_FAILED/);
  assert.match(server, /verifyRecordedReceipt/);
  assert.match(integrity, /timingSafeEqual/);
  assert.match(server, /shaRecordSource\(snapshot\.sourceBars\)/);
});
test("server auth and storage must share the exact verified Supabase project", () => {
  const chartsAuth = source("src/lib/veto-charts-auth.server.ts");
  assert.match(server,/vetoChartsOwnerStorageConfig/);
  assert.match(chartsAuth,/VETO_CHARTS_AUTH_ORIGIN/);
  assert.match(chartsAuth,/VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(chartsAuth,/u\.origin===VETO_CHARTS_AUTH_ORIGIN/);
  assert.doesNotMatch(chartsAuth,/resolvePublicSupabaseConfig/);
  assert.match(chartsAuth,/!u\.username/);
});
test("market memory stays read-only until the explicit server rollout gate is enabled", () => {
  assert.match(server, /VETO_CHART_MEMORY_WRITE_ENABLED/);
  assert.match(server, /if \(!prospectiveMemoryWritesEnabled\(args\.ownerId\)\) return/);
  assert.match(server, /VETO_CHART_MEMORY_PILOT_OWNERS/);
  assert.match(captureApi, /writeEnabled:\s*prospectiveMemoryWritesEnabled\(user\.id\)/);
  assert.match(client, /disabled=\{!writeEnabled \|\| busy/);
});
test("client never receives privileged database credentials", () => {
  // The shared client instance binds a verified owner to the session before
  // reading or mutating memory. Do not require the retired inline call.
  assert.match(client, /const client\s*=\s*vetoChartsSupabase\(\);/);
  assert.match(client, /const before\s*=\s*await client\?\.auth\.getUser\(\);/);
  assert.match(client, /const session\s*=\s*await client\?\.auth\.getSession\(\);/);
  assert.match(client, /session\?\.data\.session\?\.user\.id\s*!==\s*verifiedOwner/);
  assert.match(client, /ownerId !== undefined && verifiedOwner !== ownerId/);
  assert.match(client, /after\?\.data\.user\?\.id !== verifiedOwner/);
  assert.match(client, /const before=await client\.auth\.getUser\(\);/);
  assert.match(client, /const session=await client\.auth\.getSession\(\);/);
  assert.match(client, /session\.data\.session\?\.user\.id!==owner/);
  assert.match(client, /mutationCurrent\(epoch,owner\)/);
  assert.match(client, /\/api\/charts-memory-assess/);
  assert.doesNotMatch(client, /SERVICE_ROLE_KEY|SUPABASE_SECRET_KEY/);
});
