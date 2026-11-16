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

test("V202 active charts PR bases must trigger exact-commit QA",()=>{
 for(const base of [
   '"feat/veto-charts-*"',
   '"integration/veto-charts-*"',
 ]){
   assert.ok(workflow.includes(base),"missing active staging PR base "+base);
 }
 // Keep the release/qa patterns; do not replace old protected release gates.
 assert.ok(workflow.includes('"release/veto-charts-*"'));
 assert.ok(workflow.includes('"qa/veto-charts-*"'));
});
test("V202 combined UX candidate cannot silently skip its eight regression suites",()=>{
 const pkg=JSON.parse(readFileSync(new URL("../package.json",import.meta.url),"utf8"));
 assert.match(pkg.scripts["test:charts-ux-staging"],/tests\/veto-charts-v201-overlay-mode\.test\.mjs/);
 assert.match(workflow,/npm run test:charts-ux-staging/);
 assert.doesNotMatch(workflow,/npm run test:charts-ux-staging\s*\|\|\s*true/);
 assert.match(workflow,/run:\s*npm run qa:charts:production/);
});

test("V203 actual Chromium hit-test must run for integrated Lens pointer changes",()=>{
 assert.match(workflow,/if \[\[ -f tests\/veto-charts-v203-lens-pointer-contract\.test\.mjs \]\]/);
 assert.match(workflow,/node --test tests\/veto-charts-v203-lens-pointer-browser\.test\.mjs/);
 assert.match(workflow,/run:\s*npx playwright install --with-deps chromium/);
 const browserIndex=workflow.indexOf("node --test tests/veto-charts-v203-lens-pointer-browser.test.mjs");
 const installIndex=workflow.indexOf("npx playwright install --with-deps chromium");
 assert.ok(browserIndex>installIndex,"V203 browser test must run after Chromium installation");
 assert.doesNotMatch(workflow,/node --test tests\/veto-charts-v203-lens-pointer-browser\.test\.mjs\s*\|\|\s*true/);
});

test("V204 built React Chromium suite must be a mandatory staging release step",()=>{
 assert.match(workflow,/if \[\[ -f tests\/veto-charts-v204-integrated-browser\.mjs \]\]/);
 assert.match(workflow,/npm run qa:charts-v204-staging/);
 assert.match(workflow,/run:\s*npm run qa:charts:production/);
 const chromium=workflow.indexOf("npx playwright install --with-deps chromium");
 const realReact=workflow.indexOf("npm run qa:charts-v204-staging");
 const fullGate=workflow.indexOf("npm run qa:charts:production");
 assert.ok(chromium>=0 && chromium<realReact && realReact<fullGate,
   "Browser install, integrated React QA, and full production QA must run in order");
 assert.match(workflow,/docs\/charts-v204-qa\/browser-results\.json/);
 assert.doesNotMatch(workflow,/npm run qa:charts-v204-staging\s*\|\|\s*true/);
});
