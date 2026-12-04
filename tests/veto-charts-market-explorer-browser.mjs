import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("../", import.meta.url));
const request = JSON.parse(readFileSync(root + "tests/fixtures/charts-hyperliquid-request.json", "utf8"));
const capture = request.req.endTime;
const btc = readFileSync(root + "tests/fixtures/charts-hyperliquid-btc-4h.json", "utf8");
const url = "http://127.0.0.1:4334";
const server = spawn(process.execPath, [root + "node_modules/vite/bin/vite.js", "preview",
  "--config", "review/charts/vite.config.ts", "--host", "127.0.0.1",
  "--port", "4334", "--strictPort"], {
  cwd: root, stdio: ["ignore", "pipe", "pipe"],
});
const serverErrors = [];
server.stderr.on("data", data => serverErrors.push(String(data)));
let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    try { ready = (await fetch(url)).ok; } catch { /* startup */ }
    if (ready) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(ready, "Chart review build starts: " + serverErrors.join(""));
  browser = await chromium.launch({
    executablePath: process.env.VETO_CHROMIUM_EXECUTABLE || undefined,
    headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  for (const width of [390, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 920 }, isMobile: width < 700,
      hasTouch: width < 700, reducedMotion: "reduce",
    });
    await context.addInitScript(now => {
      Date.now = () => now;
      localStorage.setItem("veto-locale", "en");
      localStorage.setItem("veto-charts-workspace-v10", JSON.stringify({
        symbol: "BTC", interval: "4h", views: { "BTC:4h": {
          mode: "intelligence", layers: ["levels", "structure"],
          viewport: { count: 84, endTime: null, futureBars: 18 },
          selectedId: null,
        } },
      }));
    }, capture);
    await context.route("https://data-api.binance.vision/api/v3/exchangeInfo", route =>
      route.fulfill({ status: 503, body: "No Binance Spot listings in this fixture" }));
    await context.route("https://fapi.binance.com/fapi/v1/exchangeInfo", route =>
      route.fulfill({ status: 451, body: "USD-M is restricted in this fixture" }));
    let unsupportedRequests = 0;
    let metaRequests = 0;
    await context.route("https://api.hyperliquid.xyz/info", route => {
      const body = route.request().postDataJSON();
      if (body?.type === "meta") {
        metaRequests++;
        return route.fulfill({ contentType: "application/json", body: JSON.stringify({
          universe: [
            ...["BTC","ETH","SOL","DOGE","HYPE"].map(name => ({ name })),
            ...Array.from({ length: 160 }, (_, i) =>
              ({ name: "T" + String(i).padStart(3, "0") })),
          ],
        }) });
      }
      if (body?.type === "perpDexs") return route.fulfill({
        contentType: "application/json", body: "[null]",
      });
      if (body?.type === "spotMeta") return route.fulfill({
        contentType: "application/json", body: JSON.stringify({
          tokens: [{ index: 0, name: "USDC" }, { index: 150, name: "HYPE" }],
          universe: [{ index: 107, name: "HYPE/USDC", tokens: [150, 0] }],
        }),
      });
      if (body?.type === "candleSnapshot" && body.req.coin === "BTC" &&
          body.req.interval === "4h")
        return route.fulfill({ contentType: "application/json", body: btc });
      unsupportedRequests++;
      return route.fulfill({ status: 503, body: "Recorded fixture has no candles for this market" });
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(url);
    await page.locator('[data-v27-source-state="ready"]').waitFor({ timeout: 9000 });
    const plot = page.locator(".v10-chart");
    const recordedBars = await plot.getAttribute("data-bars");
    assert.ok(Number(recordedBars) > 0);

    const toggle = page.locator("[data-v43-theme-toggle]");
    assert.equal(await toggle.count(), 1);
    assert.equal(await toggle.getAttribute("data-v43-theme-toggle"), "dark");
    await toggle.click();
    assert.equal(await toggle.getAttribute("data-v43-theme-toggle"), "light");
    assert.equal(await plot.getAttribute("data-bars"), recordedBars,
      "Theme preference may not change verified candle data");
    await toggle.click();
    assert.equal(await toggle.getAttribute("data-v43-theme-toggle"), "dark");

    const picker = page.locator("[data-v43-market-picker]");
    await page.waitForFunction(() =>
      document.querySelector(".v43-market-caption strong")?.textContent?.includes("/ 166"),
      null, { timeout: 9000 });
    await picker.locator("summary").click();
    await picker.locator("input").fill("T159");
    assert.equal(await picker.locator(".v43-market-row").count(), 1);
    await picker.locator(".v43-favorite-toggle").click();
    await picker.locator("input").fill("");
    await page.waitForFunction(() =>
      document.querySelector("[data-v43-market-results] .v43-market-row")?.textContent?.includes("T159"),
      null, { timeout: 9000 });
    assert.match(await picker.locator(".v43-market-row").first().innerText(), /T159/);
    assert.match(await picker.locator(".v43-market-limit").innerText(), /100 of 166/);
    await picker.locator(".v43-favorites-only").click();
    assert.equal(await picker.locator(".v43-market-row").count(), 1);
    await picker.locator(".v43-favorites-only").click();
    await picker.locator("input").fill("HYPE");
    await page.waitForFunction(() =>
      document.querySelectorAll("[data-v43-market-results] .v43-market-row").length === 2);
    const results = picker.locator(".v43-market-row");
    assert.match(await results.first().innerText(), /PERP/);
    assert.match(await results.last().innerText(), /SPOT/);
    // Nested "has" selectors must be relative to the row, not rooted
    // at the outer picker; otherwise Playwright matches zero despite
    // the real SPOT result being visible in the preceding assertion.
    const spotRow = picker.locator(".v43-market-row").filter({hasText: /SPOT/});
    assert.equal(await spotRow.count(), 1);
    await spotRow.locator(".v43-favorite-toggle").click();
    assert.equal(await spotRow.locator(".v43-favorite-toggle")
      .getAttribute("aria-pressed"), "true");
    await spotRow.locator(".v43-market-select").click();
    assert.match(await picker.locator(".v43-selected-label").innerText(), /HYPE.*USDC/s);
    await page.locator('[data-v27-source-state="error"]').waitFor({ timeout: 9000 });
    assert.ok(unsupportedRequests > 0,
      "An unavailable market is a source failure, never a fabricated candle series");
    // A source with no verified bars may correctly UNMOUNT the candle
    // canvas. Absence of chart is the safe fail-closed outcome; if a
    // canvas remains, it must never reuse the previous BTC bar count.
    const spotChartBars = (await plot.count()) > 0
      ? await plot.getAttribute("data-bars") : null;
    assert.notEqual(spotChartBars, recordedBars,
      "Invalid HYPE source must not display previous BTC candles as if they belonged to Spot");

    await picker.locator("summary").click();
    await picker.locator("input").fill("BTC");
    await picker.locator(".v43-market-row .v43-market-select").first().click();
    await page.locator('[data-v27-source-state="ready"]').waitFor({ timeout: 9000 });
    assert.equal(await plot.getAttribute("data-bars"), recordedBars,
      "Switching back to BTC restores exactly its real recorded candles");
    assert.ok(metaRequests >= 1, "Market list came from the exchange metadata endpoint");

    if (width < 700) {
      assert.equal(await page.locator("[data-v18-tabs]").isVisible(), false,
        "Mobile only has one primary navigation surface");
      await page.locator(".v10-mobile-dock")
        .getByRole("button", { name: "More", exact: true }).click();
      assert.equal(await page.locator(".v10-more-menu")
        .getByRole("button", { name: "Time Machine" }).count(), 1);
    } else {
      assert.equal(await page.locator("[data-v18-tabs]").isVisible(), true);
    }
    assert.deepEqual(errors, [], "React market switch must not throw");
    await context.close();
    console.log("PASS VETO V43 market explorer " + width + "px");
  }

  // A restored spot identifier cannot become a fictitious USD perpetual
  // when both exchange metadata endpoints are unavailable.
  const missingCatalog = await browser.newContext({
    viewport: { width: 390, height: 920 }, isMobile: true, hasTouch: true,
  });
  await missingCatalog.addInitScript(() => {
    localStorage.setItem("veto-locale", "en");
    localStorage.setItem("veto-charts-workspace-v10", JSON.stringify({
      symbol: "@107", interval: "4h", views: {},
    }));
  });
  await missingCatalog.route("https://data-api.binance.vision/api/v3/exchangeInfo", route =>
    route.fulfill({ status: 503, body: "Provider metadata unavailable" }));
  await missingCatalog.route("https://fapi.binance.com/fapi/v1/exchangeInfo", route =>
    route.fulfill({ status: 451, body: "USD-M is restricted in this fixture" }));
  await missingCatalog.route("https://api.hyperliquid.xyz/info", route =>
    route.fulfill({ status: 503, body: "Provider metadata unavailable" }));
  const restoredPage = await missingCatalog.newPage();
  await restoredPage.goto(url);
  await restoredPage.waitForFunction(() =>
    document.querySelector("[data-v43-market-picker] > summary")?.textContent?.includes("@107"));
  const restoredSummary = restoredPage.locator("[data-v43-market-picker] > summary");
  // Closed native <details> hides the caption; test visible degraded
  // source text only after opening the user-facing market picker.
  await restoredSummary.click();
  await restoredPage.locator(".v43-market-warning").getByText(
    /Hyperliquid Spot · unavailable/,
  ).waitFor({ timeout: 9000 });
  await restoredPage.waitForFunction(() =>
    document.querySelector("[data-v43-market-picker] > summary")?.textContent?.includes("MARKET UNVERIFIED"));
  assert.equal(await restoredSummary.getAttribute("data-market-verified"), "false");
  const unavailableText = await restoredSummary.innerText();
  assert.match(unavailableText, /@107/);
  assert.match(unavailableText, /MARKET UNVERIFIED/);
  assert.doesNotMatch(unavailableText, /USD|PERPETUAL|SPOT/,
    "Unverified restored spot cannot inherit a fallback perpetual/quote label");
  await missingCatalog.close();
  console.log("PASS VETO V44 unverified restored Spot market identity");
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
