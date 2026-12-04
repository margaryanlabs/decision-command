import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
  v104ScenarioPlotVisibility, v104ReturnToLatestViewport,
} from "../src/domain/veto-charts-v104-scenario-viewport.ts";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("V104 distinguishes latest closed candle, older panned chart, and missing source",()=>{
  assert.equal(v104ScenarioPlotVisibility(99,100,true),"LATEST");
  assert.equal(v104ScenarioPlotVisibility(98,100,true),"HISTORICAL");
  assert.equal(v104ScenarioPlotVisibility(98,100,false),"UNAVAILABLE");
  for(const [end,count] of [[-1,100],[99,0],[100,100],[NaN,100],[99,NaN],[12.5,100]]){
    assert.equal(v104ScenarioPlotVisibility(end,count,true),"UNAVAILABLE");
  }
});

test("V104 jump to latest preserves user zoom, future padding, and does not synthesize candles",()=>{
  const p={count:76,endTime:1700000000000,futureBars:16};
  assert.deepEqual(v104ReturnToLatestViewport(p),{
    count:76,endTime:null,futureBars:16,
  });
  assert.deepEqual(p,{count:76,endTime:1700000000000,futureBars:16});
  assert.deepEqual(v104ReturnToLatestViewport({count:24,endTime:1700000100000}),{
    count:24,endTime:null,
  });
});

test("V104 shows an honest chart-history notice in collapsed and expanded scenarios",()=>{
  const panel=read("src/components/charts/veto-charts-v97-scenario-focus.tsx");
  const app=read("src/components/charts/veto-charts-experience.tsx");
  assert.match(panel,/chartShowingHistorical: boolean/);
  assert.match(panel,/onReturnToLatest: \(\) => void/);
  assert.match(panel,/data-v104-chart-view=\{chartShowingHistorical \? "historical" : "latest"\}/);
  assert.match(panel,/chartShowingHistorical && \(/);
  assert.match(panel,/data-v104-history-notice/);
  assert.match(panel,/График отмотан в прошлое/);
  assert.match(panel,/граница намеренно не рисуется/);
  assert.match(panel,/К последней свече/);
  assert.match(panel,/onClick=\{onReturnToLatest\}/);
  // Warning must not be inside V100's hidden full-only body.
  assert.ok(panel.indexOf('data-v104-history-notice') <
    panel.indexOf('data-v100-body hidden={mobile && !expanded}'));
  assert.match(app,/v104ScenarioPlotVisibility\(displayedWindow.end, result.rows.length, result.status === "READY"\)/);
  assert.match(app,/chartShowingHistorical=\{v104PlotVisibility === "HISTORICAL"\}/);
  assert.match(app,/onReturnToLatest=\{\(\) => setView\(\{/);
  assert.match(app,/viewport: v104ReturnToLatestViewport\(view.viewport\)/);
});

test("V104 draws the selected observed trigger visibly only at latest chart revision",()=>{
  const app=read("src/components/charts/veto-charts-experience.tsx");
  const canvas=read("src/components/charts/veto-charts-canvas.tsx");
  const style=read("src/components/charts/veto-charts-v104-scenario-visibility.css");
  assert.match(canvas,/const visibleScenario = g && g.end === result.rows.length - 1 \? scenario : null/);
  assert.match(canvas,/data-v104-current-slice-only="true"/);
  assert.match(canvas,/data-conditional-scenario=\{visibleScenario.id\}/);
  assert.match(canvas,/stroke=\{CHART_INK.conditionalSelected\}\s+strokeDasharray="8 5"/);
  assert.match(canvas,/strokeWidth=\{g.futureBars > 0 \? "2.4" : "2.2"\}/);
  assert.match(canvas,/opacity="\.96"/);
  assert.match(canvas,/data-v13-future-space="true"/);
  assert.match(style,/--v19-ink-conditional-selected:var\(--v105-red,#c35b63\)/);
  assert.match(style,/data-v104-current-slice-only/);
  assert.match(style,/min-height:44px/);
  assert.match(style,/@media\(max-width:700px\)/);
  assert.match(style,/prefers-reduced-motion:reduce/);
  assert.match(app,/import "\.\/veto-charts-v104-scenario-visibility.css"/);
  assert.match(app,/VETO CHARTS · RESEARCH/);
  // Chart source guard and conditional future rule remain intact.
  assert.match(canvas,/data-confirmation="TWO_FUTURE_CONSECUTIVE_CLOSES"/);
  assert.doesNotMatch(style,/--v19-ink-bull|--v19-ink-bear/);
});
