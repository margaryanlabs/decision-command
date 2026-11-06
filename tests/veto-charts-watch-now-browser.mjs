import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

/** Real VETO Charts React bundle; one recorded Hyperliquid response; frozen
 * observation clock. No synthetic candles, fake orders or price predictions.
 * Requires build:charts-review and local Playwright Chromium installation. */
const root = fileURLToPath(new URL("../", import.meta.url));
const original = JSON.parse(readFileSync(root + "tests/fixtures/charts-hyperliquid-request.json", "utf8"));
const capture = original.req.endTime;
const raw = readFileSync(root + "tests/fixtures/charts-hyperliquid-btc-4h.json", "utf8");
const host = "http://127.0.0.1:4333";
const key = "veto-charts-scenario-watches-v1";
const server = spawn(process.execPath, [root + "node_modules/vite/bin/vite.js", "preview",
  "--config", "review/charts/vite.config.ts",
  "--host", "127.0.0.1", "--port", "4333", "--strictPort"], {
  cwd: root, stdio: ["ignore", "pipe", "pipe"],
});
const logs = [];
server.stderr.on("data", data => logs.push(String(data)));
const errors = [];
let browser;
try {
  let available = false;
  for (let retry = 0; retry < 60; retry++) {
    try { available = (await fetch(host)).ok; } catch { /* starting */ }
    if (available) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(available, "Real VETO Charts review bundle must start. " + logs.join(""));
  browser = await chromium.launch({
    executablePath: process.env.VETO_CHROMIUM_EXECUTABLE || undefined,
    headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });

  for (const width of [390, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 960 },
      isMobile: width < 700, hasTouch: width < 700,
      reducedMotion: "reduce",
    });
    await context.addInitScript(now => {
      Date.now = () => now;
      localStorage.setItem("veto-locale", "en");
    }, capture);
    let sourceMode = "ok";
    let calls = 0;
    await context.route("https://api.hyperliquid.xyz/info", route => {
      const body = route.request().postDataJSON();
      calls++;
      return sourceMode === "ok" &&
        body?.type === "candleSnapshot" &&
        body.req.coin === "BTC" && body.req.interval === "4h"
        ? route.fulfill({ contentType: "application/json", body: raw })
        : route.fulfill({ status: 503, body: "QA provider deliberately unavailable" });
    });
    const page = await context.newPage();
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(host);
    await page.locator('[data-v27-source-state="ready"]').waitFor({ timeout: 9000 });

    const switchToIntelligence = async () => {
      const group = width <= 900
        ? page.getByRole("group", { name: "Chart mode", exact: true })
        : page.getByRole("navigation", { name: "Workspace modes", exact: true });
      await group.getByRole("button", { name: "Intelligence", exact: true }).click();
    };
    await switchToIntelligence();
    const brief = page.locator("[data-v30-now]");
    await brief.waitFor({ state: "visible" });
    assert.equal(await brief.getAttribute("data-now-state"), "LIVE",
      "A verified captured closed-candle slice shows current observed structure");

    const follow = brief.locator("[data-v30-follow-condition]");
    assert.equal(await follow.count(), 1);
    assert.equal(await follow.isEnabled(), true,
      "At least one verifiable market condition is available in captured BTC/4h");
    const initial = await page.evaluate(k => {
      const rawData = localStorage.getItem(k);
      return rawData ? JSON.parse(rawData) : [];
    }, key);
    assert.equal(initial.length, 0, "VETO NOW itself never creates a watch");

    await follow.click();
    const setup = page.locator("[data-v29-watch-setup]");
    await setup.waitFor({ state: "visible" });
    const selection = await setup.locator("select").first().inputValue();
    assert.match(selection, /^(support|resistance):[0-9.]+$/,
      "Follow must resolve the exact verified selected level");
    const create = setup.getByRole("button", { name: "Start watch", exact: true });
    assert.equal(await create.isEnabled(), true,
      "Observed source, frozen capture and exact prefill admit local Watch");
    await create.click();
    await page.waitForFunction(k => {
      const data = localStorage.getItem(k);
      return !!data && JSON.parse(data).length === 1;
    }, key);
    const saved = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
    assert.equal(saved.length, 1);
    assert.equal(saved[0].status, "WATCHING");
    assert.equal(saved[0].source, "LOCAL_ONLY");
    assert.equal(saved[0].symbol, "BTC");
    assert.equal(saved[0].interval, "4h");
    assert.equal(saved[0].threshold, Number(selection.split(":")[1]),
      "Saved threshold must equal the user-approved source boundary");

    await page.reload();
    await page.locator('[data-v27-source-state="ready"]').waitFor({ timeout: 9000 });
    const restored = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
    assert.equal(restored.length, 1, "A reload never silently discards a Watch");
    assert.equal(restored[0].id, saved[0].id);
    assert.equal(await page.locator("[data-v29-watch-notice]").count(), 0,
      "Hydrating historical local records must not create new toast alerts");

    // Two same-origin tabs share one local archive. A later change in the
    // first tab must halt the second tab instead of silently overwriting it.
    const other = await context.newPage();
    other.on("pageerror", error => errors.push(error.message));
    await other.goto(host);
    await other.locator('[data-v27-source-state="ready"]').waitFor({ timeout: 9000 });
    const otherModes = width <= 900
      ? other.getByRole("group", { name: "Chart mode", exact: true })
      : other.getByRole("navigation", { name: "Workspace modes", exact: true });
    await otherModes.getByRole("button", { name: "Intelligence", exact: true }).click();
    await other.locator("[data-v30-follow-condition]").click();
    await other.locator("[data-v29-watch-setup]").waitFor({ state: "visible" });

    await page.bringToFront();
    await switchToIntelligence();
    await follow.click();
    await create.click();
    await page.waitForFunction(k => {
      const rawData = localStorage.getItem(k);
      return !!rawData && JSON.parse(rawData).length === 2;
    }, key);
    await other.locator(".v6-watch-recovery").waitFor({ state: "visible", timeout: 9000 });
    assert.match(await other.locator(".v6-watch-recovery").innerText(),
      /Another tab changed the watch archive/i,
      "A stale tab must visibly suspend writes after a concurrent update");
    assert.equal(await other.locator(".v6-watch-create").isEnabled(), false,
      "Storage conflict cannot initiate a new watch");

    sourceMode = "error";
    await page.reload();
    await page.locator('[data-v27-source-state="error"]').waitFor({ timeout: 9000 });
    await switchToIntelligence();
    await brief.waitFor({ state: "visible" });
    assert.equal(await brief.getAttribute("data-now-state"), "WITHHELD");
    assert.equal(await follow.isEnabled(), false,
      "A failed live source may not create a new Watch from cached context");
    const afterFailure = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
    assert.equal(afterFailure.length, 2,
      "Provider failure must preserve both persisted research records");
    assert.ok(afterFailure.some(w => w.id === saved[0].id));
    assert.equal(await page.evaluate(w => document.documentElement.scrollWidth <= w + 1, width),
      true, "Mobile and desktop must not overflow horizontally");
    assert.ok(calls >= 2, "Scenario exercised actual source request/recovery path");
    console.log("PASS VETO NOW/Watch review " + width + "px");
    await context.close();
  }
  assert.deepEqual(errors, [], "No uncaught React errors allowed");
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
