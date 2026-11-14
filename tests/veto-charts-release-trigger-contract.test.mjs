import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const workflow=readFileSync(new URL(
 "../.github/workflows/veto-charts-release-qa.yml",import.meta.url),"utf8");

test("consumer release and staging PR bases run the release gate",()=>{
 for(const base of [
  '"release/veto-charts-*"',
  '"release-candidate/veto-charts-*"',
  '"qa/veto-charts-*"',
 ]){
  assert.ok(workflow.includes(base),"missing release PR base "+base);
 }
 assert.match(workflow,/pull_request:\s*\n/);
});
test("security-sensitive changes trigger Charts QA",()=>{
 for(const pattern of [
  '"src/routes/api.charts-*"',
  '"src/routes/api.vc-billing.*"',
  '"src/routes/api.payments.now.*"',
  '"src/lib/veto-charts-*.ts"',
  '"scripts/veto-charts-*.mjs"',
  '"tests/veto-charts-*.mjs"',
  '"supabase/migrations/**"',
 ]){
  assert.ok(workflow.includes(pattern),"missing QA path "+pattern);
 }
});
test("research and Scanner modules are tested when integrated",()=>{
 assert.match(workflow,/if \[\[ -f src\/domain\/veto-opportunity-scanner.ts \]\]/);
 assert.match(workflow,/npm run test:charts-opportunity-scanner/);
 assert.match(workflow,/if \[\[ -f src\/domain\/veto-charts-v168-strategy-research.ts \]\]/);
 assert.match(workflow,/node --experimental-strip-types --test "\$\{suites\[@\]\}"/);
 assert.match(workflow,/V168 research module exists without tests/);
});
test("Chromium and full production gate must execute; cannot be informational",()=>{
 assert.match(workflow,/run:\s*npm run qa:charts:production/);
 assert.match(workflow,/run:\s*node --test tests\/veto-charts-branch-integration-gate.test.mjs/);
 assert.match(workflow,/run:\s*npx playwright install --with-deps chromium/);
});
