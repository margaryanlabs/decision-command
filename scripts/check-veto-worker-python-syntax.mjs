/**
 * VETO critical worker syntax gate for frontend CI.
 *
 * Vercel's Node preview build already includes python3 (research tests run
 * there). Compile Python source without importing optional asyncpg/websockets
 * or connecting to private providers. Runtime integration tests remain a
 * separate, mandatory Python 3.12+ release check.
 */
import {spawnSync} from "node:child_process";
const paths = [
  "services/veto_intelligence/veto_intelligence/main.py",
  "services/veto_intelligence/veto_intelligence/health_server.py",
  "services/veto_intelligence/veto_intelligence/collector.py",
  "services/veto_intelligence/veto_intelligence/db.py",
  "services/veto_intelligence/veto_intelligence/runtime_health.py",
  "services/veto_intelligence/tests/test_collector.py",
  "services/veto_intelligence/tests/test_runtime_health.py",
  "services/veto_intelligence/tests/test_ingestion_checkpoint_serial.py",
];
const result = spawnSync("python3", ["-m", "py_compile", ...paths], {
  encoding: "utf8",
  timeout: 30_000,
});
if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
if (result.error || result.status !== 0) {
  console.error("VETO worker Python syntax gate FAILED.", result.error?.message ?? result.status);
  process.exit(1);
}
console.log("PASS: VETO worker ingestion/checkpoint/health Python syntax");
