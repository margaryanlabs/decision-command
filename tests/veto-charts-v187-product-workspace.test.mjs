import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const workspace=read("src/components/charts/veto-charts-v187-product-workspace.tsx");
const account=read("src/components/charts/veto-charts-account.tsx");
const research=read("src/components/charts/veto-charts-v169-research-desk.tsx");
const css=read("src/components/charts/veto-charts-v187-product-workspace.css");

test("V187 offers real product entry points without inventing a trading result",()=>{
  assert.match(workspace,/data-v187-product-workspace/);
  assert.match(workspace,/to="\/veto-charts"/);
  assert.match(workspace,/href="\/veto-charts\?research=proof"/);
  for(const tool of ["Strategy Lab","Paper Bot","Watch Center","RESEARCH WORKSPACE","Наблюдение"])
    assert.ok(workspace.includes(tool),tool);
  assert.match(workspace,/onSection\(id\)/);
  assert.doesNotMatch(workspace,/onClick=\{[^}]*placeOrder/);
  assert.doesNotMatch(workspace,/\bguaranteed PnL\b/i);
});

test("V187 preserves existing owner-scoped Paper, journal, profile and pricing flows",()=>{
  assert.match(account,/VetoChartsV187ProductWorkspace/);
  assert.match(account,/data-v187-account-details/);
  assert.match(account,/data-v110-member-dashboard/);
  assert.match(account,/VetoAutoPaperLive/);
  assert.match(account,/VetoChartsPaperJournal/);
  assert.match(account,/VetoChartsBillingDashboard/);
  assert.match(account,/vetoChartsSupabase/);
});

test("V187 Strategy Proof link opens the existing gated source-bound research panel",()=>{
  assert.match(research,/get\("research"\)/);
  assert.match(research,/setExpanded\(true\)/);
  // V190 moves the same source-gated deep link next to the chart, not nested in secondary research.
  assert.match(research,/data-v190-chart-integrated/);
  assert.match(research,/data-v169-research-desk/);
  assert.match(research,/researchV169Identity/);
  assert.match(research,/!replaying&&!historicalViewport/);
});

test("V187 keeps brand scope and mobile accessibility",()=>{
  assert.match(css,/vc73-auth\.vc110-member-mode \.v187-workspace/);
  assert.match(css,/grid-template-columns:repeat\(2/);
  assert.match(css,/@media \(max-width:760px\)/);
  assert.match(css,/@media \(prefers-reduced-motion:reduce\)/);
  assert.match(css,/:focus-visible/);
  assert.doesNotMatch(css,/:root\s*\{/);
});
