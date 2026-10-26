#!/usr/bin/env node
/**
 * No-write, provider-independent build contract and loopback HTTP smoke.
 * This is NOT an authorization to deploy or a database/customer-data health proof.
 *
 * Run: node scripts/ops/selfhost-gate.mjs preflight
 *      node scripts/ops/selfhost-gate.mjs smoke http://127.0.0.1:3000/
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, dirname } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (path) => readFileSync(resolve(root, path), "utf8");
const fail = (message) => { console.error("SELFHOST GATE FAILED:", message); process.exitCode = 1; };
const task = process.argv[2] || "preflight";

if (task === "preflight") {
  const errors = [];
  const requireCheck = (check, message) => { if (!check) errors.push(message); };
  try {
    const pkg = JSON.parse(read("package.json"));
    const vite = read("vite.config.ts");
    const ignore = read(".dockerignore");
    const isPromptence = pkg.name === "promptence";
    const isVeto = pkg.name === "tanstack_start_ts";
    requireCheck(isPromptence || isVeto, "unknown target project");
    const docker = read(isPromptence ? "deploy/selfhost/Dockerfile" : "deploy/selfhost/Dockerfile.web");
    requireCheck(/from\s+node:22[^\n]*\s+as\s+runtime/i.test(docker), "requires isolated Node 22 runtime");
    requireCheck(/\bUSER node\b/.test(docker), "runtime must drop root privileges");
    requireCheck(docker.includes('CMD ["node", ".output/server/index.mjs"]'), "missing standalone Nitro server command");
    requireCheck(docker.includes("test -f .output/server/index.mjs"), "missing checked Nitro output");
    requireCheck(/NITRO_PRESET=node[-_]server/.test(docker), "standalone Nitro preset absent");
    requireCheck(vite.includes('from "nitro/vite"') && vite.includes("nitro()"), "Nitro Vite adapter absent");
    requireCheck(docker.includes("COPY --from=builder --chown=node:node /app/.output ./.output"), "must copy only bundled server into runtime");
    for (const term of [".git", "node_modules", ".env", ".env.*", "*.dump", "*.backup", "*.key", "**/.env", "**/.env.*", "**/*.dump", "**/*.backup", "**/*.key", "**/*.pem", "**/*.p12", "**/*.pfx"]) {
      requireCheck(ignore.split(/\r?\n/).some(line => line.trim() === term), `missing ignore policy: ${term}`);
    }
    const args = [...docker.matchAll(/^ARG\s+([A-Z0-9_]+)/gm)].map(match => match[1]);
    const allowed = isPromptence ? ["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"] : [];
    requireCheck(args.every(a => allowed.includes(a)), "secret or unreviewed Docker build ARG present");
    requireCheck(!/\b(?:SERVICE_ROLE_KEY|SECRET_KEY|OPENAI_API_KEY|DATABASE_URL|PGPASSWORD)\s*=/m.test(docker),
      "backend credential wired into Docker build");
    if (isPromptence) {
      requireCheck(docker.includes("bun install --frozen-lockfile"), "Promptence must use frozen Bun lock");
      requireCheck(docker.includes("bun run build"), "Promptence build gate missing");
      requireCheck(pkg.scripts.build.includes("migration-history:preflight") && pkg.scripts.build.includes("bun test") && pkg.scripts.build.includes("typecheck"),
        "Promptence build must preserve migration/test/type safety");
      requireCheck(read("src/lib/supabaseProjectIdentity.ts").includes("assertSupabaseProjectIdentity"),
        "canonical project identity guard missing");
    }
    if (isVeto) {
      requireCheck(docker.includes("npm ci"), "VETO must use locked npm install");
      requireCheck(docker.includes("npm run build"), "VETO build gate missing");
      for (const [key,value] of [
        ["VETO_EXECUTION_MODE","DISABLED"],
        ["VETO_EXECUTION_KILL_SWITCH","true"],
        ["VETO_BOT_KILL_SWITCH","true"],
        ["VETO_LIVE_EXECUTION_ENABLED","false"],
      ]) {
        requireCheck(docker.includes(key + "=" + value), "VETO staging runtime must default to " + key + "=" + value);
      }
      requireCheck(pkg.scripts.prebuild.includes("test:firewall") && pkg.scripts.prebuild.includes("test:worker-ingestion") &&
        pkg.scripts.prebuild.includes("test:institutional"), "VETO prebuild safety checks missing");
      requireCheck(!/RAILWAY_ENVIRONMENT\s*=|RAILWAY_SERVICE_ID\s*=/.test(docker), "cannot bypass checks through Railway environment");
    }
  } catch (error) {
    errors.push("unable to verify source: " + error.message);
  }
  if (errors.length) {
    for (const error of errors) console.error("- " + error);
    fail(`${errors.length} source contract failure(s)`);
  } else {
    console.log("SELFHOST SOURCE CONTRACT PASSED (not a full Docker build or a production readiness verdict)");
  }
} else if (task === "smoke") {
  const raw = process.argv[3] ?? "";
  let target;
  try {
    target = new URL(raw);
    if (target.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(target.hostname) ||
      target.username || target.password || target.hash || target.search || target.pathname !== "/")
      throw new Error("only plain loopback HTTP root URLs are supported");
  } catch (error) {
    fail("invalid smoke URL: " + error.message);
  }
  if (target) {
    try {
      const started = performance.now();
      const response = await fetch(target, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(6000),
        headers: { "Accept": "text/html" } });
      if (response.status < 200 || response.status >= 300) fail(`loopback / returned HTTP ${response.status}`);
      else console.log(JSON.stringify({ gate: "loopback-homepage", status: response.status,
        latencyMs: Math.round(performance.now() - started),
        note: "HTTP response only; database, Auth, payments and background jobs NOT verified" }));
      await response.body?.cancel();
    } catch (error) { fail("loopback GET failed: " + error.message); }
  }
} else {
  fail("usage: preflight | smoke http://127.0.0.1:3000/");
}
