import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const src=(path)=>readFileSync(resolve(root,path),"utf8");

test("V204 preview route is the real lazily loaded React chart, not a static fixture",()=>{
  const entry=src("review/charts/main.tsx");
  const browser=src("tests/veto-charts-v204-integrated-browser.mjs");
  assert.match(entry,/import\("@\/components\/charts\/veto-charts-experience"\)/);
  assert.match(entry,/path:\s*"\/veto-charts"/);
  assert.match(browser,/page\.goto\(address\+"\/veto-charts\/",/);
  assert.match(browser,/node_modules\/vite\/bin\/vite\.js/);
  assert.doesNotMatch(browser,/page\.setContent\(/);
});

test("V204 source data are recorded bars, MID outage is disclosed, never fabricated live trading",()=>{
  const browser=src("tests/veto-charts-v204-integrated-browser.mjs");
  assert.match(browser,/charts-hyperliquid-btc-4h\.json/);
  assert.match(browser,/charts-hyperliquid-request\.json/);
  assert.match(browser,/recorded\.req\.endTime/);
  assert.match(browser,/if\(request\?\.type==="allMids"\)\{\s*fixtureCalls\.mid\+\+;\s*return route\.fulfill\(\{/);
  assert.match(browser,/status:503,body:"MID deliberately unavailable/);
  assert.match(browser,/data-v53-quote-kind="CLOSED"/);
  assert.match(browser,/data-v53-mid-state/);
  assert.match(browser,/row\.T===last&&row\.T<=recorded\.req\.endTime/);
  assert.doesNotMatch(browser,/placeOrder|submitOrder|paperFill|mockFill|createTrade/i);
});

test("V204 real React test visits phone, 700px breakpoint and desktop",()=>{
  const browser=src("tests/veto-charts-v204-integrated-browser.mjs");
  const widths = browser.match(/const widths=\[([\d,]+)\]/)?.[1]?.split(",").map(Number) ?? [];
  for (const required of [320, 390, 430, 700, 701, 820, 1440])
    assert.ok(widths.includes(required), "missing Chromium viewport " + required);
  assert.match(browser,/await lensTrigger\.tap\(\)/);
  assert.match(browser,/await modeTrigger\.tap\(\)/);
  assert.match(browser,/await moreTrigger\.tap\(\)/);
  assert.match(browser,/data-v198-action="history"/);
  assert.match(browser,/\.v10-timeline\.expanded/);
  assert.match(browser,/await hud\.locator\(":scope > summary"\)\.tap\(\)/);
  assert.match(browser,/data-v196-check/);
  assert.match(browser,/keyboard\.press\("Escape"\)/);
  assert.match(browser,/v204-charts-\$\{width\}\.png/);
  assert.match(browser,/page\.on\("pageerror"/);
});

test("V204 mandatory staging runs all regressions, Typescript and actual build before browser",()=>{
  const pkg=JSON.parse(src("package.json"));
  assert.match(pkg.scripts["qa:charts-v204-staging"],/^npm run test:charts-ux-staging && npm run typecheck:charts && npm run build:charts-review && npm run test:charts-v204-browser$/);
  assert.equal(pkg.scripts["test:charts-v204-browser"],"node tests/veto-charts-v204-integrated-browser.mjs");
  assert.ok(pkg.scripts["test:charts-ux-staging"].includes("tests/veto-charts-v204-staging-contract.test.mjs"));
  assert.ok(pkg.scripts.prebuild.includes("npm run test:charts-ux-staging"));
});

test("V204 release QA is fail-closed and retains full mandatory Chromium production gate",()=>{
  const yaml=src(".github/workflows/veto-charts-release-qa.yml");
  assert.match(yaml,/if \[\[ -f tests\/veto-charts-v204-integrated-browser\.mjs \]\]/);
  assert.match(yaml,/npm run qa:charts-v204-staging/);
  assert.match(yaml,/npm run qa:charts:production/);
  assert.match(yaml,/npx playwright install --with-deps chromium/);
  assert.ok(yaml.indexOf("npx playwright install --with-deps chromium")<
    yaml.indexOf("npm run qa:charts-v204-staging"));
  assert.ok(yaml.indexOf("npm run qa:charts-v204-staging")<
    yaml.indexOf("npm run qa:charts:production"));
  assert.match(yaml,/docs\/charts-v204-qa\/browser-results\.json/);
  assert.doesNotMatch(yaml,/npm run qa:charts-v204-staging\s*\|\|\s*true/);
});
