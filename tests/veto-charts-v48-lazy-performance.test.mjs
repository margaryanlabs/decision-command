import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("review routes dynamically import chart runtime and bilingual legal pages", () => {
  const src = read("review/charts/main.tsx");
  assert.match(src, /lazy\(\(\) =>\s*import\("@\/components\/charts\/veto-charts-experience"\)/);
  assert.match(src, /lazy\(\(\) =>\s*import\("@\/components\/charts\/veto-charts-legal"\)/);
  assert.doesNotMatch(src, /import \{ VetoChartsExperience \} from /);
  assert.doesNotMatch(src, /import \{ VetoChartsLegalPage \} from /);
  assert.match(src, /<Suspense fallback=/);
  assert.match(src, /<Outlet \/><\/Suspense>/);
  // Router route declarations may format `path:"/"` without a space.
  // Check their semantics rather than a formatter-specific substring.
  const compact=src.replace(/\\s/g,"");
  for(const page of ["/", "/veto-charts", "/account", "/register", "/login",
    "/terms", "/privacy", "/risk-disclosure", "/support"]) {
    assert.ok(compact.includes('path:"' + page + '"'), "actual page route required " + page);
  }
});

test("Radar, Research and Prospective Memory import only when their workspace is requested", () => {
  const src = read("src/components/charts/veto-charts-context-panel.tsx");
  for(const [module, name] of [
    ["veto-charts-market-radar", "VetoChartsMarketRadar"],
    ["veto-charts-decision-delta", "VetoChartsDecisionDelta"],
    ["veto-charts-prospective-memory", "VetoChartsProspectiveMemory"],
  ]) {
    assert.ok(src.includes('import("./' + module + '").then('), module + " must remain code split");
    assert.match(src, new RegExp('<' + name));
    assert.doesNotMatch(src, new RegExp('import \\{ ' + name + ' \\} from'));
  }
  assert.match(src, /<Suspense fallback=\{<p className="v10-note" role="status">/);
  assert.match(src, /space === "radar"/);
  assert.match(src, /space === "research"/);
  assert.match(src, /space === "memory"/);
});

test("in-page Watch MUST stay eagerly mounted and continue checking new closed candles", () => {
  const src = read("src/components/charts/veto-charts-context-panel.tsx");
  assert.match(src, /import \{ VetoChartsScenarioWatch, type WatchPrefill \} from/);
  assert.doesNotMatch(src, /lazy\(\(\) =>\s*import\("\.\/veto-charts-scenario-watch"/);
  assert.match(src, /<VetoChartsScenarioWatch/);
  assert.match(src, /hidden=\{space !== "charts" \|\| tab !== "scenarios"\}/);
  assert.match(src, /onWatchEvents=\{onWatchEvents\}/);
  assert.match(read("src/components/charts/veto-charts-scenario-watch.tsx"),
    /window\.setInterval\(\(\) => void run\(\), 90_000\)/);
});

test("freshness and source safety guard remain independent of code splitting", () => {
  const src = read("src/components/charts/veto-charts-experience.tsx");
  const market = read("src/components/charts/veto-terminal-v18.tsx");
  assert.match(src, /isChartSourceFetchRecent\(current.fetchedAt, clock\)/);
  assert.match(src, /old.key === key/);
  assert.match(src, /fetchCandles\(symbol, interval, 240, requestController.signal\)/);
  assert.match(market, /buildChartSourceReceipt/);
  assert.match(market, /STALE DATA/);
  assert.match(market, /onClick=\{onRefresh\}/);
});
