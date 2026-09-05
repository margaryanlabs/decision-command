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

// These are architecture checkpoints, not a replacement for applying every migration.
for (const version of [33, 80, 81, 82, 83, 101, 191, 194, 195, 201]) {
  if (!versions.has(version)) fail(`critical migration checkpoint V${version} is missing`);
}

const duplicateNames = migrations.filter((name, index) => migrations.indexOf(name) !== index);
if (duplicateNames.length) fail(`duplicate migration names: ${duplicateNames.join(", ")}`);

const decisionMemory = migrations.find((name) => /_v201_decision_memory\.sql$/i.test(name));
if (!decisionMemory) fail("V201 decision-memory migration is missing");

if (!process.exitCode) {
  console.log(`SUPABASE_CONTRACT_OK migrations=${migrations.length} latest=${migrations.at(-1)}`);
  console.log("All repository migrations remain the source of truth; deploy them in filename order to a new Supabase project.");
  console.log("Browser contract is publishable-key only; worker execution remains DISABLED with kill switch engaged.");
}
