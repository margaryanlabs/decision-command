import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("V189 derivatives recover automatically and offer an explicit manual retry",()=>{
  const panel=source("src/components/charts/veto-derivatives-panel.tsx");
  const collector=source("src/data/market/veto-derivatives-context.ts");
  assert.match(panel,/setRefreshKey\(value => value \+ 1\)/);
  assert.match(panel,/\[symbol, eligible, refreshKey\]/);
  assert.match(panel,/collectVetoDerivatives\(symbol, Date\.now\(\), fetch, \["Hyperliquid"\]\)/);
  assert.match(panel,/parseDerivativesEnvelope\(state\.result, symbol, clock\)/);
  assert.match(collector,/\[502, 503, 504\]/);
  assert.match(collector,/Do not retry 429/);
  assert.match(collector,/setTimeout\(resolve, 200\)/);
});
test("V189 does not claim all venues are available without server rights",()=>{
  const route=source("src/routes/api.charts-derivatives.ts");
  const panel=source("src/components/charts/veto-derivatives-panel.tsx");
  assert.match(route,/VETO_CHART_DERIVATIVES_MULTIVENUE_ENABLED/);
  assert.match(panel,/result\.unavailable\.join\(", "\)/);
  assert.match(panel,/<details className="v67-derivatives-sources">/);
  assert.match(panel,/row\.timeProvenance/);
  assert.match(panel,/row\.source/);
  assert.doesNotMatch(panel,/Нет подтверждённых данных:/);
});
test("V189 observational passport does not counterfeit an attached decision engine",()=>{
  const panel=source("src/components/charts/veto-charts-v72-decision-passport.tsx");
  const protocol=source("src/domain/veto-charts-v72-decision-passport.ts");
  assert.match(panel,/data-v189-observation-ledger/);
  assert.match(panel,/v72-passport-technical/);
  assert.match(panel,/passport\.state==="OBSERVED"/);
  assert.doesNotMatch(panel,/НЕ ПОДКЛЮЧЕНО/);
  assert.match(protocol,/decisionEngine: "NOT_CONNECTED"/);
  assert.match(protocol,/tradeAuthorized: false/);
});
test("V189 benchmark displays evidence denominators before any low-sample rates",()=>{
  const panel=source("src/components/charts/veto-level-benchmark-panel.tsx");
  const algorithm=source("src/domain/veto-charts-v69-level-benchmark.ts");
  assert.match(panel,/sampleReadout\(stats,ru\)/);
  assert.match(panel,/LEVEL_BENCHMARK_MIN_HOLDOUT_TOUCHES/);
  assert.match(panel,/data-v189-sample-state/);
  assert.match(algorithm,/stats\.resolvedReactionShare = resolved \? stats\.reacted \/ resolved : null/);
  assert.match(algorithm,/tradingAuthorized: false/);
});

test("V189 Paper Bot empty state is actionable and retains owner-only server checks",()=>{
  const dock=source("src/components/charts/veto-charts-v129-paper-dock.tsx");
  assert.match(dock,/data-v189-paper-start[\s\S]{0,650}href="\/charts-bots"/);
  assert.match(dock,/const href=run\?paperDockOwnerRunLink\(run\.id\):null/);
  assert.match(dock,/\{href&&<a href=\{href\}/);
  assert.match(dock,/veto_chart_paper_dashboard/);
  assert.match(dock,/verify\.data\.user\?\.id!==ownerId/);
  assert.doesNotMatch(dock,/Для этого рынка личный Paper-бот не найден/);
});
