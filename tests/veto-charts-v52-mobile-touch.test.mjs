import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("a touch tap no longer triggers the full-chart keyboard focus rectangle", () => {
  const canvas = read("src/components/charts/veto-charts-canvas.tsx");
  const css = read("src/components/charts/veto-charts-v52-mobile-trading.css");
  assert.match(canvas, /event\.currentTarget\.dataset\["v52PointerInput"\]\s*=\s*\n\s*event\.pointerType === "touch" \? "touch" : "pointer"/);
  assert.match(canvas, /event\.currentTarget\.dataset\["v52PointerInput"\] = "keyboard"/);
  assert.match(css, /\.v10-chart\[data-v52-pointer-input="touch"\]:focus-visible\s*\{[^}]*outline:none!important/s);
  assert.match(canvas, /tabIndex=\{0\}/);
  assert.match(css, /\.v10-chart\s*\{[^}]*touch-action:none/s);
});

test("dragging diagonally or starting on an evidence line can pan rather than freeze", () => {
  const canvas = read("src/components/charts/veto-charts-canvas.tsx");
  assert.match(canvas, /\(drawingTool === "cursor" \|\| recoveryLayout\) &&\s*\(Math\.abs\(dx\) >= 3 \|\| recoveryLayout && Math\.abs\(dy\)>=3 \|\| drag\.timePanned \|\| drag\.pricePanned\)/);
  assert.doesNotMatch(canvas, /Math\.abs\(dx\) > Math\.abs\(dy\)/);
  assert.doesNotMatch(canvas, /onPointerDown: \(e: PointerEvent<SVGGElement>\) => e\.stopPropagation/);
  assert.match(canvas, /const timeTarget=chartTimePanTarget\(result\.rows,drag\.view,dx,drag\.plotCssWidth,!!drag\.timePanned\)/);
  assert.match(canvas, /if\(timeTarget\)\{drag\.timePanned=true;gestureFrames\.schedule\(timeTarget\);\}/);
  const helper=read("src/domain/veto-charts-v84-gesture-drawings.ts");
  const body=helper.match(/export function chartTimePanTarget\([^\n]+\)\:ChartViewport\|null\{\n([\s\S]*?)\n\}/)?.[1];
  assert.ok(body);
  const calls=[];
  const target=new Function("rows","origin","dx","plotWidth","alreadyPanned","panChartViewport",body);
  const origin={count:60,endTime:null}, rows=[];
  const pan=(r,v,b)=>{calls.push([r,v,b]);return {...v,endTime:123};};
  assert.equal(target(rows,origin,2,120,false,pan),null);
  assert.equal(target(rows,origin,2,120,true,pan),origin);
  assert.equal(target(rows,origin,NaN,120,true,pan),null);
  assert.equal(target(rows,origin,4,0,false,pan),null);
  assert.equal(target(rows,origin,24,120,false,pan).endTime,123);
  assert.deepEqual(calls,[[rows,origin,-12]]);
  assert.match(canvas, /gestureFrames\.flush\(\)/);
  assert.match(canvas, /if \(!suppressClick\.current\) choose\(object\)/);
  assert.match(canvas, /zoomChartViewportAt\(/);
});

test("all verified listed market rows have a symbol-scoped icon with honest fallback", () => {
  const picker = read("src/components/charts/veto-market-picker.tsx");
  const logo = read("src/components/charts/veto-crypto-logo.tsx");
  assert.match(picker, /<VetoCryptoLogo ticker=\{display\}/);
  assert.match(picker, /<VetoCryptoLogo ticker=\{market\.base\} compact\/>/);
  assert.match(logo, /const ICON_API = "https:\/\/api\.iconify\.design\/cryptocurrency-color\/"/);
  assert.match(logo, /\/\^\[A-Z0-9\]\{1,12\}\$\/\.test\(ticker\.toUpperCase\(\)\)/);
  assert.match(logo, /loading="lazy"/);
  assert.match(logo, /referrerPolicy="no-referrer"/);
  assert.match(logo, /onError=\{\(\) => setFailedCode\(code\)\}/);
  assert.match(logo, /v52-coin-fallback/);
  assert.doesNotMatch(logo, /Math\.random|placeholderLogo|coinGeckoKey/);
});

test("market summary uses only the existing verified VETO NOW evidence", () => {
  const experience = read("src/components/charts/veto-charts-experience.tsx");
  const css = read("src/components/charts/veto-charts-v52-mobile-trading.css");
  assert.match(experience, /buildVetoNow\(result, quickScenarios, !!replay, activeChartSliceKey\)/);
  assert.match(experience, /data-v52-market-read/);
  assert.match(experience, /marketRead\.state === "WITHHELD"/);
  assert.match(experience, /marketRead\.latestClose/);
  assert.match(experience, /marketRead\.nearest\.trigger/);
  assert.match(experience, /marketRead\.nearest\.distancePct\.toFixed\(2\)/);
  assert.match(experience, /onClick=\{\(\) => openTab\("overview"\)\}/);
  assert.match(css, /data-market-state="WITHHELD"/);
  assert.doesNotMatch(experience.slice(experience.indexOf('className="v52-market-read"'),experience.indexOf('data-veto-lens-stage')), /guaranteedProfit|fakeSignal|probability:0\.9/i);
});

test("V52 is additive to V46/V47 styles, source recovery and timeline controls", () => {
  const experience = read("src/components/charts/veto-charts-experience.tsx");
  assert.ok(experience.indexOf('import "./veto-charts-v52-mobile-trading.css"') >
    experience.indexOf('import "./veto-charts-v47-first-fold.css"'));
  assert.match(experience, /fetchCandles\(symbol, interval, 240, requestController\.signal\)/);
  assert.match(experience, /shouldRecheckCatalogAfterResume/);
  assert.match(experience, /closedAutoChartCandles/);
});
