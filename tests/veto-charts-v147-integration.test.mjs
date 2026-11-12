import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/**
 * v147 isolated Charts integration contract.
 * Deliberately inspects entrypoints rather than claiming that payment, auth,
 * feeds, Playwright or a production deployment have been exercised.
 */
const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const entry = read("review/charts/main.tsx");
const published = read("scripts/prepare-charts-render-preview.mjs");
const html = read("review/charts/index.html");
const root = read("src/routes/__root.tsx");
const glass = read("src/components/charts/veto-charts-obsidian-glass.css");

test("Chart, Community, Eye Lite, Pricing, Academy and Account are all static routes", () => {
  const routes = ["/veto-charts", "/community", "/eye-lite", "/pricing", "/academy", "/account"];
  for (const path of routes) {
    assert.ok(
      entry.includes('path: "' + path + '"') || entry.includes('path:"' + path + '"'),
      "missing isolated Vite route " + path,
    );
    assert.ok(published.includes('"' + path.slice(1) + '"'), "missing static deep-link rewrite for " + path);
  }
  for (const symbol of [
    "VetoChartsExperience", "VetoChartsCommunity", "VetoEyeLitePage",
    "VetoChartsMembership", "AcademyHome", "VetoChartsAccountPage",
  ]) assert.ok(entry.includes(symbol), "entrypoint missing " + symbol);
});

test("premium product style is isolated and responsive for both build entrypoints", () => {
  assert.match(html, /data-veto-charts-glass="true"/);
  assert.match(entry, /import "@\/components\/charts\/veto-charts-obsidian-glass.css"/);
  assert.match(root, /data-veto-charts-glass=\{chartsProductSite \? "true" : undefined\}/);
  assert.match(glass, /html\[data-veto-charts-glass="true"\]/);
  assert.match(glass, /prefers-reduced-transparency: reduce/);
  assert.match(glass, /prefers-reduced-motion: reduce/);
  for (const forbidden of ["--v19-plot:", "--v19-bull:", "--v19-bear:", "--v19-grid:"]) {
    assert.ok(!glass.includes(forbidden), "glass changes market renderer palette: " + forbidden);
  }
});

test("RU/EN modules and Academy v146 remain in the merged tree", () => {
  const landing = read("src/components/charts/veto-charts-v86-landing.tsx");
  const community = read("src/components/charts/veto-charts-community.tsx");
  const membership = read("src/components/charts/veto-charts-membership.tsx");
  const eye = read("src/components/charts/veto-eye-lite.tsx");
  const academy = read("src/routes/academy.tsx");
  assert.match(landing, /to="\/community"/);
  assert.match(landing, /to="\/pricing"/);
  assert.match(landing, /Сообщество/);
  assert.match(landing, /Тарифы/);
  for (const [name, text] of [["Community", community], ["Membership", membership], ["Eye Lite", eye]]) {
    assert.ok(text.includes('"ru"') && text.includes('"en"'), name + " RU/EN controls missing");
  }
  assert.match(academy, /ACADEMY_LAB_IDS/);
  read("src/components/academy/academy-practice-cards.tsx");
  read("src/components/academy/academy-lab-checkpoint.tsx");
});

test("Paper v140 keeps the no-real-trade and no-historical-backfill contracts", () => {
  const source = read("src/domain/veto-charts-v140-paper-chain.ts");
  read("src/components/charts/veto-charts-v140-paper-chain.tsx");
  assert.match(source, /historical_backfill_performed:false/);
  assert.match(source, /authorizes_real_trade:false/);
  assert.match(source, /VETO_CHARTS_PAPER_CHAIN_V140/);
});

test("payment and commerce safety tests are in the candidate, not implicitly enabled", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.match(pkg.scripts["test:charts-commerce"], /veto-charts-payment-security.test.mjs/);
  assert.match(pkg.scripts["test:charts-commerce"], /veto-charts-payment-protocol.test.mjs/);
  for (const path of [
    "src/routes/api.payments.now.ipn.ts",
    "src/routes/api.payments.now.status.ts",
    "src/lib/veto-charts-payments.server.ts",
    "tests/veto-charts-payment-security.test.mjs",
    "tests/payment-identity-safety.test.mjs",
  ]) read(path);
  assert.match(read("src/components/charts/veto-charts-membership.tsx"), /Paid access is not active/);
});
