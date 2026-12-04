/**
 * V177 offline release integration checks.
 * No network, auth tokens, databases, provider HTTP or invented proof.
 */
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync,readdirSync} from "node:fs";
import {resolve,dirname,extname,join} from "node:path";
import {fileURLToPath} from "node:url";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>readFileSync(join(root,p),"utf8");
const paths=[
 "src/components/charts/veto-charts-v169-research-desk.tsx",
 "src/components/charts/veto-charts-v172-server-crosscheck.tsx",
 "src/components/charts/veto-charts-v174-outcome-desk.tsx",
 "src/components/charts/veto-charts-v175-server-followup.tsx",
 "src/components/charts/veto-charts-v176-decision-memory.tsx",
 "src/domain/veto-charts-v175-server-price-path.ts",
 "src/domain/veto-charts-v176-memory-contract.ts",
 "src/lib/veto-charts-v172-research.server.ts",
 "src/lib/veto-charts-v175-anchor.server.ts",
 "src/lib/veto-charts-v175-followup.server.ts",
 "src/lib/veto-charts-v176-memory.server.ts",
 "src/lib/veto-charts-v176-sweep.server.ts",
 "src/routes/api.charts-followup.ts",
 "src/routes/api.charts-memory-sweep.ts",
 "src/routes/api.charts-memory.ts",
 "src/routes/api.charts-research.ts",
];
const localSpecifier=s=>s.startsWith("@/")||s.startsWith("./")||s.startsWith("../");
function resolveSpecifier(file,spec){
 const base=spec.startsWith("@/")?resolve(root,"src",spec.slice(2)):
  resolve(root,dirname(file),spec);
 const candidates=[base,...[".ts",".tsx",".js",".mjs",".css",".json"].map(e=>base+e),
  ...["index.ts","index.tsx","index.js"].map(e=>join(base,e))];
 return candidates.some(existsSync);
}

test("combined #805/#807 audit plus #806 V176 forward-port has no missing static module imports",()=>{
 let inspected=0;
 for(const file of paths){
  const source=read(file);
  const specs=[...source.matchAll(/(?:from\s*|import\s*\(\s*)["']([^"']+)["']/g)]
   .map(m=>m[1]).filter(localSpecifier);
  for(const spec of specs){
   assert.ok(resolveSpecifier(file,spec),"missing "+file+" -> "+spec);
   inspected++;
  }
 }
 assert.ok(inspected>=30,"expected nontrivial cross-branch import graph");
});

test("newer V175/V176 UI is wired into existing on-demand research chain, not global landing",()=>{
 const terminal=read("src/components/charts/veto-charts-experience.tsx");
 const research=read("src/components/charts/veto-charts-v169-research-desk.tsx");
 const cross=read("src/components/charts/veto-charts-v172-server-crosscheck.tsx");
 assert.match(terminal,/lazy\(\(\) =>\s*import\("\.\/veto-charts-v169-research-desk"\)/);
 assert.match(research,/veto-charts-v172-server-crosscheck/);
 assert.match(research,/veto-charts-v174-outcome-desk/);
 assert.match(cross,/veto-charts-v175-server-followup/);
 assert.match(research,/veto-charts-v176-decision-memory/);
});

test("V175/V176 server research and memory remain guarded until configuration approval",()=>{
 const anchor=read("src/lib/veto-charts-v175-anchor.server.ts");
 const follow=read("src/lib/veto-charts-v175-followup.server.ts");
 const memory=read("src/lib/veto-charts-v176-memory.server.ts");
 const sweep=read("src/lib/veto-charts-v176-sweep.server.ts");
 const cronRoute=read("src/routes/api.charts-memory-sweep.ts");
 for(const s of [anchor,follow,memory,sweep])
  assert.match(s,/@tanstack\/react-start\/server-only/);
 assert.match(anchor,/VETO_CHARTS_V175_ANCHOR_KEY_HEX/);
 assert.match(follow,/VETO_CHARTS_V175_FOLLOWUP_ENABLED/);
 assert.match(memory,/VETO_CHARTS_V176_MEMORY_SCHEMA_APPROVED/);
 assert.match(sweep,/VETO_CHARTS_V176_CRON_ENABLED/);
 assert.match(cronRoute,/timingSafeEqual/);
 assert.match(cronRoute,/VETO_CHARTS_V176_CRON_SECRET_HEX/);
});

test("no Paper risk-halt or owner-memory SQL proposal is installed as a migration",()=>{
 const proposals=[
 "docs/charts-release/sql-proposals/V175_RISK_HALTED_FORWARD_EXIT_STAGING_ONLY.sql",
 "docs/charts-release/sql-proposals/V176_V140_HALT_FILL_VISIBILITY_STAGING_ONLY.sql",
 "docs/charts-release/sql-proposals/V176_OWNER_DECISION_MEMORY_REVIEW_ONLY.sql",
 "docs/charts-release/sql-proposals/V180_PAPER_FREE_TRIAL_PRO_GUARD_STAGING_ONLY.sql",
 ];
 for(const p of proposals)assert.ok(existsSync(join(root,p)),p);
 const migrations=readdirSync(join(root,"supabase/migrations"));
 assert.ok(!migrations.some(p=>/v175_risk_halted|v176_v140_halt|v176_owner_decision_memory|v180_paper_free_trial/i.test(p)));
});

test("all V177 QA scripts cover research, Paper, production and remain fail-closed",()=>{
 const pkg=JSON.parse(read("package.json"));
 const qa=pkg.scripts["qa:charts-v177-integrated"];
 assert.match(qa,/npm run qa:charts-integration-v174/);
 assert.match(qa,/npm run test:charts-v177-research-forward/);
 assert.match(qa,/npm run test:charts-v177-safety/);
 assert.match(qa,/npm run test:charts-v180-paper/);
 assert.match(qa,/npm run qa:charts:production/);
 for(const name of ["test:charts-v177-research-forward","test:charts-v177-safety"]){
  const cmd=pkg.scripts[name];
  assert.match(cmd,/node --experimental-strip-types --test/);
  const tests=[...cmd.matchAll(/\btests\/[A-Za-z0-9._/-]+\.test\.mjs\b/g)]
   .map(m=>m[0]);
  assert.ok(tests.length>=8,"missing suites in "+name);
  for(const path of tests)assert.ok(existsSync(join(root,path)),"missing "+path);
 }
 const workflow=read(".github/workflows/veto-charts-release-qa.yml");
 assert.match(workflow,/qa:charts:production/);
 assert.match(workflow,/test:charts-v177-research-forward/);
 assert.match(workflow,/npm run test:charts-v180-paper/);
 assert.match(workflow,/tests\/veto-charts-v177-unified-integration\.test\.mjs/);
});
