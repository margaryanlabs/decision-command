import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const source = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const terminal = () => source("src/components/charts/veto-terminal-v18.tsx");
const design = () => source("src/components/charts/veto-charts-v47-first-fold.css");

test("V47 market context is opt-in on phones and embedded Intelligence, visible in full desktop terminal", () => {
  const js = terminal(), css = design();
  assert.match(js, /matchMedia\("\(max-width:900px\)"\)/);
  assert.match(js, /const contextVisible = \(!embedded && !compactReview\) \|\| moreContextOpen/);
  assert.match(js, /data-v47-embedded=\{embedded\?"true":undefined\}/);
  assert.match(js, /onClick=\{\(\) => setMoreContextOpen\(open => !open\)\}/);
  assert.match(js, /<strong>\{contextVisible \? \(ru \? "Свернуть" : "Collapse"\)/);
  assert.match(css, /\.v47-context-toggle\[data-v47-embedded="true"\]\s*\{\s*display:flex/);
  const expression=js.match(/const contextVisible = ([^;]+);/)?.[1];
  assert.ok(expression);
  const visible=new Function("embedded","compactReview","moreContextOpen","return "+expression);
  for(const embedded of [false,true])for(const compact of [false,true])for(const open of [false,true]){
    assert.equal(visible(embedded,compact,open),open||(!embedded&&!compact));
  }
  assert.match(js, /className="v47-context-toggle"/);
  assert.match(js, /aria-expanded=\{contextVisible\}/);
  assert.match(js, /aria-controls="v47-market-context-details"/);
  assert.match(js, /hidden=\{!contextVisible\}/);
  assert.match(css, /\.v47-context-details\[hidden\] \{ display:none; \}/);
  assert.match(css, /@media\(max-width:900px\)/);
  assert.match(css, /\.v47-context-toggle\s*\{\s*display:flex/);
});

test("the existing factual market data stays available through the disclosed region", () => {
  const js = terminal();
  const details = js.indexOf('className="v47-context-details"');
  const brief = js.indexOf('className="v19-research-brief"');
  const metrics = js.indexOf('className="v19-research-metrics"');
  const facts = js.indexOf('className="v18-insight-facts"');
  const conditionRail = js.indexOf('className="v18-conditional-rail"');
  const actions = js.indexOf('className="v18-insight-actions"');
  assert.ok(details > 0 && details < brief && brief < metrics && metrics < facts);
  assert.ok(facts < conditionRail && conditionRail < actions,
    "verified boundary and the evidence navigation must remain visible independent of the details disclosure");
  assert.match(js, /result\.rsi14/);
  assert.match(js, /result\.atr14/);
  assert.match(js, /result\.direction/);
  assert.match(js, /onFollowScenario\(followable\.scenario\)/);
  assert.doesNotMatch(design(), /mockCandles|fakePrediction|guaranteedProfit|Math\.random/);
});

test("mobile first-fold VETO NOW remains safe and concise", () => {
  const js = terminal(), css = design();
  assert.match(js, /buildVetoNow\(result, scenarios, replaying, sliceKey\)/);
  assert.match(js, /now\.state !== "LIVE" \|\| !followable/);
  assert.match(js, /now\.state === "LIVE"[\s\S]*?"VERIFIED CLOSED BARS"/);
  assert.match(js, /Confirmed by closed candles only/);
  assert.match(js, /CONDITIONS, NOT FORECAST/);
  assert.match(css, /\.v30-now-grid\s*\{\s*grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/);
  assert.match(css, /\.v30-now-bottom button\s*\{[^}]*min-height:43px/s);
  assert.match(css, /@media\(max-width:360px\)/);
});

test("V47 scenario cards localize conditionality, never pretend to forecast", () => {
  const cards = source("src/components/charts/veto-charts-scenario-lab.tsx");
  const css = design();
  assert.match(cards, /data-v47-scenario-status=\{item\.state\}/);
  assert.match(cards, /УСЛОВНЫЙ СЦЕНАРИЙ/);
  assert.match(cards, /ДАННЫХ НЕДОСТАТОЧНО/);
  assert.match(cards, /CONDITIONAL SCENARIO/);
  assert.match(cards, /INSUFFICIENT EVIDENCE/);
  assert.match(cards, /resolveChartScenarioWatchPrefill/);
  assert.match(cards, /disabled=\{!watchTarget\}/);
  assert.match(css, /\.v11-scenario-lab \.v10-scenario\s*\{[^}]*border-radius:14px/s);
  assert.match(css, /\.v12-scenario-details summary\s*\{[^}]*min-height:44px/s);
});

test("V47 mobile layout retains comfortable hit targets and dark/light tokens", () => {
  const main = source("src/components/charts/veto-charts-experience.tsx");
  const css = design();
  assert.ok(main.indexOf('import "./veto-charts-v47-first-fold.css"') >
    main.indexOf('import "./veto-charts-v46-mobile.css"'));
  assert.match(css, /\.v18-insight-actions button\s*\{[^}]*min-height:45px/s);
  assert.match(css, /\.v47-context-toggle\s*\{[^}]*min-height:47px/s);
  assert.match(css, /var\(--v19-text\)/);
  assert.match(css, /var\(--v19-muted\)/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});
