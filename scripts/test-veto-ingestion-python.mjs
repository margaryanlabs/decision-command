/** Run the primary worker's scoped Python unit tests during Vercel preview.
 * No private database, Bybit connection, API key or trade execution required.
 * Install exact production Python dependencies in an isolated temporary venv.
 * A build fails closed on any missing dependency or failing regression test.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// Railway's Node/Railpack frontend builder ships Python but can omit
// python3-venv/ensurepip. The separate Python worker Docker image installs
// its own dependencies; these scoped tests run in Vercel preview CI.
// Never fail an unrelated web deployment just because its Node image cannot
// create a Python venv. This exemption is Railway-scoped only.
if (process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_SERVICE_ID) {
  console.log("SKIP: VETO Python worker regression in Railway Node frontend builder (python3-venv unavailable); Vercel preview remains a required check.");
  process.exit(0);
}

const venvRoot = mkdtempSync(join(tmpdir(), "veto-ingest-tests-"));
const root = resolve("services/veto_intelligence");
function exec(command, args, extra = {}) {
  const result = spawnSync(command, args, {
    encoding: "utf8",
    timeout: 150_000,
    env: {...process.env, PYTHONPATH: root, ...extra},
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error || result.status !== 0) {
    console.error("VETO scoped Python regression FAILED", result.error?.message ?? result.status);
    process.exitCode = 1;
    throw new Error("VETO scoped Python test step failed");
  }
}
try {
  exec("python3", ["-m", "venv", venvRoot]);
  const python = join(venvRoot, "bin", "python");
  exec(python, ["-m", "pip", "install", "--disable-pip-version-check", "--quiet",
    "asyncpg==0.30.0", "numpy==2.2.4", "pydantic==2.11.3",
    "websockets==15.0.1", "httpx==0.28.1"]);
  for (const suite of [
    "test_collector.py",
    "test_ingestion_checkpoint_serial.py",
    "test_engine_ingestion_boundary.py",
    "test_engine_scoring_stall_observability.py",
    "test_pipeline_incidents.py",
    "test_runtime_health.py",
    "test_deployment_health.py",
    "test_governed_paper_health.py",
    "test_paper_closed_loop_batch.py",
    "test_autonomy_paper_runner.py",
  ]) {
    console.log("VETO scoped Python suite:", suite);
    exec(python, ["-m", "unittest", "discover", "-s",
      resolve(root, "tests"), "-p", suite, "-v"]);
  }
  console.log("PASS: VETO scoped primary-ingestion Python regression suites");
} finally {
  rmSync(venvRoot, { recursive: true, force: true });
}
