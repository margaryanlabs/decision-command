import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const read = (path) => readFileSync(resolve(root, path), "utf8");
const fail = (message) => {
  console.error(`SUPABASE_CONTRACT_FAIL: ${message}`);
  process.exitCode = 1;
};

const frontendEnv = read(".env.example");
const workerEnv = read("services/veto_intelligence/.env.example");

for (const required of ["VITE_SUPABASE_URL=", "VITE_SUPABASE_PUBLISHABLE_KEY="]) {
  if (!frontendEnv.includes(required)) fail(`missing browser-safe env contract: ${required}`);
}

for (const forbidden of [
  "VITE_SUPABASE_SECRET_KEY",
  "VITE_SUPABASE_SERVICE_ROLE_KEY",
  "VITE_SERVICE_ROLE_KEY",
]) {
  if (frontendEnv.includes(forbidden)) fail(`server secret must never be exposed to Vite: ${forbidden}`);
}

if (!workerEnv.includes("VETO_DB_URL=")) fail("worker is missing the server-only Postgres DSN contract");
if (!workerEnv.includes("VETO_EXECUTION_MODE=DISABLED")) fail("worker example must default execution to DISABLED");
if (!workerEnv.includes("VETO_EXECUTION_KILL_SWITCH=true")) fail("worker example must default kill switch to true");

const migrationDir = resolve(root, "db/migrations");
const migrations = readdirSync(migrationDir)
  .filter((name) => name.endsWith(".sql"))
  .sort();

if (migrations.length === 0) fail("no SQL migrations found");

const versions = new Set(
  migrations
    .map((name) => name.match(/_v(\d+)(?:_|\.)/i)?.[1])
    .filter(Boolean)
    .map(Number),
);

// Architecture checkpoints. Every migration still has to be applied in filename order.
for (const version of [1, 2, 7, 17, 33, 80, 81, 82, 83, 101, 191, 194, 195, 200, 201]) {
  if (!versions.has(version)) fail(`critical migration checkpoint V${version} is missing`);
}

const requiredMigrationFiles = [
  "20260810_v1_core_foundation_recovered.sql",
  "20260811_v2_v6_research_core_recovered.sql",
  "20260811_v7_v16_governed_research_runtime_recovered.sql",
  "20260811_v17_v32_incidents_market_state_trust_recovered.sql",
  "20260812_v33_governance_readmodels.sql",
  "20260812_v39_user_workspace_cloud_memory_recovered.sql",
  "20260814_v80_data_plane_split.sql",
  "20260814_v80zz_legacy_name_bridge.sql",
  "20260814_v81_decision_data_core.sql",
  "20260827_v111_fund_behavioral_intelligence.sql",
  "20260827_v111_fund_m_behavioral_risk_bridge.sql",
  "20260827_v111_fund_risk.sql",
  "20260829_v174_observed_capital_legacy_bridge.sql",
  "20260829_v175_capital_governor.sql",
  "20260901_v200_decision_memory_legacy_bridge.sql",
  "20260901_v201_decision_memory.sql",
  "20260905_supabase_pro_performance_hardening.sql",
  "20260905_supabase_pro_security_hardening.sql",
  "20260905_user_decision_memory_contract.sql",
];

for (const name of requiredMigrationFiles) {
  if (!migrations.includes(name)) fail(`required greenfield migration is missing: ${name}`);
}

const assertBefore = (a, b) => {
  const ai = migrations.indexOf(a);
  const bi = migrations.indexOf(b);
  if (ai < 0 || bi < 0 || ai >= bi) fail(`migration order invariant failed: ${a} must precede ${b}`);
};

assertBefore("20260811_v17_v32_incidents_market_state_trust_recovered.sql", "20260812_v33_governance_readmodels.sql");
assertBefore("20260814_v80_data_plane_split.sql", "20260814_v80zz_legacy_name_bridge.sql");
assertBefore("20260814_v80zz_legacy_name_bridge.sql", "20260814_v81_decision_data_core.sql");
assertBefore("20260827_v111_fund_behavioral_intelligence.sql", "20260827_v111_fund_m_behavioral_risk_bridge.sql");
assertBefore("20260827_v111_fund_m_behavioral_risk_bridge.sql", "20260827_v111_fund_risk.sql");
assertBefore("20260829_v174_observed_capital_legacy_bridge.sql", "20260829_v175_capital_governor.sql");
assertBefore("20260901_v200_decision_memory_legacy_bridge.sql", "20260901_v201_decision_memory.sql");
assertBefore("20260901_v201_decision_memory.sql", "20260905_supabase_pro_performance_hardening.sql");
assertBefore("20260901_v201_decision_memory.sql", "20260905_supabase_pro_security_hardening.sql");
assertBefore("20260905_supabase_pro_performance_hardening.sql", "20260905_user_decision_memory_contract.sql");
assertBefore("20260901_v201_decision_memory.sql", "20260905_user_decision_memory_contract.sql");

const duplicateNames = migrations.filter((name, index) => migrations.indexOf(name) !== index);
if (duplicateNames.length) fail(`duplicate migration names: ${duplicateNames.join(", ")}`);

const decisionMemory = migrations.find((name) => /_v201_decision_memory\.sql$/i.test(name));
if (!decisionMemory) fail("V201 decision-memory migration is missing");

const v33 = read("db/migrations/20260812_v33_governance_readmodels.sql");
for (const view of [
  "public.veto_shadow_enrollments_latest",
  "public.veto_shadow_review_packs_latest",
  "public.veto_promotion_reviews_latest",
  "public.veto_comparison_sessions_latest",
]) {
  if (!v33.includes(`drop view if exists ${view}`)) fail(`V33 must drop legacy view before table transition: ${view}`);
}

const v200 = read("db/migrations/20260901_v200_decision_memory_legacy_bridge.sql");
if (!v200.includes("veto_user_decision_memory")) {
  fail("V200 must preserve user-scoped cloud memory under veto_user_decision_memory");
}
const cloudMemoryClient = read("src/lib/decision-memory-cloud.ts");
if (!cloudMemoryClient.includes('USER_DECISION_MEMORY_TABLE = "veto_user_decision_memory"')) {
  fail("frontend cloud memory must target veto_user_decision_memory, never the V201 descriptive-memory table");
}

const perfHardening = read("db/migrations/20260905_supabase_pro_performance_hardening.sql");
for (const required of [
  "drop index if exists public.veto_decision_memory_user_created_idx",
  "user_id = (select auth.uid())",
  'drop policy if exists "authenticated can read research candidate projection"',
  "drop policy if exists runtime_all on veto.regime_snapshots",
]) {
  if (!perfHardening.includes(required)) fail(`Supabase performance hardening invariant missing: ${required}`);
}

const expectedSupabaseUrl = "https://iabqsmenoiksrnyoxabz.supabase.co";
const expectedPublishableKeySha256 = "0e6812e1b230f694869274d90827b43f351c07d6a401327a0e8e5cf9aa1a9228";
const publicConfig = read("src/lib/supabase-public-config.ts");
const browserClient = read("src/lib/supabase.ts");
const serverAuth = read("src/lib/supabase-auth.server.ts");
const vercelGuard = read("scripts/validate-vercel-production-env.mjs");

if (!publicConfig.includes(expectedSupabaseUrl)) {
  fail("verified public Supabase fallback must target the VETO Supabase Pro project");
}
const publishableKeyMatch = publicConfig.match(/"(sb_publishable_[^"]+)"/);
if (!publishableKeyMatch) {
  fail("verified public Supabase fallback must use a modern sb_publishable_ key");
} else {
  const actualFingerprint = createHash("sha256").update(publishableKeyMatch[1]).digest("hex");
  if (actualFingerprint !== expectedPublishableKeySha256) {
    fail("verified public Supabase fallback publishable-key fingerprint does not match production");
  }
}

if (!browserClient.includes("resolvePublicSupabaseConfig")) {
  fail("browser Supabase client must resolve through the verified public production fallback");
}
if (!serverAuth.includes("resolvePublicSupabaseConfig")) {
  fail("server Supabase auth must resolve through the same verified public production fallback");
}
for (const required of [
  expectedSupabaseUrl,
  expectedPublishableKeySha256,
  "VITE_SUPABASE_URL",
  "SUPABASE_URL",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_PUBLISHABLE_KEY",
]) {
  if (!vercelGuard.includes(required)) fail(`Vercel production guard invariant missing: ${required}`);
}
if (!vercelGuard.includes("if (!value) continue")) {
  fail("Vercel production guard must permit missing public env overrides so the verified fallback can be used");
}

if (!process.exitCode) {
  console.log(`SUPABASE_CONTRACT_OK migrations=${migrations.length} latest=${migrations.at(-1)}`);
  console.log("Greenfield bootstrap V1-V32 and all known collision bridges are present in filename order.");
  console.log("User cloud memory and V201 descriptive memory are separate contracts.");
  console.log("Verified Supabase security/performance hardening remains part of the deploy chain.");
  console.log("Browser and server auth share the verified Supabase Pro public fallback; env values are optional validated overrides.");
  console.log("Browser contract is publishable-key only; worker execution remains DISABLED with kill switch engaged.");
}
