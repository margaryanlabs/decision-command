import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const root = new URL("../", import.meta.url).pathname;
const out = root + "docs/charts-v11-institutional/screenshots";
mkdirSync(out, { recursive: true });
const raw = readFileSync(root + "tests/fixtures/charts-hyperliquid-btc-4h.json", "utf8");
const capture = JSON.parse(readFileSync(root + "tests/fixtures/charts-hyperliquid-request.json")).req.endTime;
const host = "http://127.0.0.1:4325";
const server = spawn(process.execPath, [root + "node_modules/vite/bin/vite.js", "preview",
  "--config", "review/charts/vite.config.ts", "--host", "127.0.0.1", "--port", "4325", "--strictPort"],
{ cwd: root, stdio: ["ignore", "pipe", "pipe"] });
const errors = [], metrics = [];
let browser;
try {
  let ready = false;
  for (let i = 0; i < 50; i++) {
    try { ready = (await fetch(host)).ok; } catch { /* starting */ }
    if (ready) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(ready, "actual React preview must start");
  browser = await chromium.launch({ headless: true,
    executablePath: process.env.VETO_CHROMIUM_EXECUTABLE || undefined,
    args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 },
      isMobile: width < 700, hasTouch: width < 700, reducedMotion: "reduce" });
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript((now) => { Date.now = () => now; localStorage.setItem("veto-locale", "en"); }, capture);
    await page.route("https://api.hyperliquid.xyz/info", (route) => {
      const body = route.request().postDataJSON();
      return body?.type === "candleSnapshot" && body.req.coin === "BTC" && body.req.interval === "4h"
        ? route.fulfill({ contentType: "application/json", body: raw })
        : route.fulfill({ status: 503, body: "QA source is captured BTC/4h only" });
    });
    await page.goto(host+"/veto-charts/");
    const chart = page.locator(".v10-chart");
    await chart.waitFor();
    const viewport = async () => [await chart.getAttribute("data-end"), await chart.getAttribute("data-bars")];
    const original = await viewport();
    // V18 has two distinct controls: the contextual chart-mode group and
    // the persistent section navigation. Desktop does NOT have a nav named
    // "Workspace modes", and clicking its "Chart" tab does not select the
    // Clean chart rendering mode. Open the real advanced toolbar first.
    await page.getByRole("button", { name: "Tools and indicators", exact: true }).click();
    const modeButton = (name) => name === "Scenario Lab" ? {click:async()=>{
      // One existing, accessible navigation command works at every breakpoint.
      await page.keyboard.press("Control+k");
      const palette=page.locator("[data-v26-palette-overlay]");
      await palette.getByRole("combobox").fill("Scenarios");
      await palette.locator('[data-v26-action="workspace-scenarios"]').click();
    }} : page.getByRole("group", { name: "Chart mode", exact: true })
      .getByRole("button", { name, exact: true });
    const navigate=async(id,query)=>{
      await page.keyboard.press("Control+k");
      const palette=page.locator("[data-v26-palette-overlay]");
      await palette.getByRole("combobox").fill(query);
      await palette.locator(`[data-v26-action="${id}"]`).click();
    };
    await modeButton("Clean").click();
    assert.equal(await page.locator(".v10-workspace").getAttribute("data-workspace-mode"), "clean");
    assert.equal(await chart.locator("[data-v13-scenario-condition]").count(), 0,
      "Clean removes all rendered scenario conditions; an empty SVG group is not an overlay");
    assert.equal(await chart.locator("[data-v13-scenario-hit]").count(), 0,
      "Clean leaves no invisible interactive scenario hit targets");
    assert.deepEqual(await viewport(), original);
    // V60 exposes the existing intelligence rendering mode as Smart.
    await modeButton("Smart").click();
    assert.equal(await page.locator(".v10-workspace").getAttribute("data-workspace-mode"), "intelligence");
    assert.ok(await chart.locator("[data-v13-scenario-rail]").count());
    assert.deepEqual(await viewport(), original);
    assert.equal(await page.evaluate((target) => document.documentElement.scrollWidth > target, width), false,
      `${width}px must not overflow horizontally`);
    await page.screenshot({ path: `${out}/institutional-${width}.png` });
    await modeButton("Scenario Lab").click();
    const panel = page.locator(".v10-panel");
    await panel.locator("[data-research-direction=neutral]").waitFor();
    assert.equal(await panel.locator("[data-research-direction]").count(), 3);
    assert.equal(await panel.locator("[data-research-state=CONDITIONAL]").count(), 3);
    const thesis = panel.locator("[data-research-direction=bullish]");
    await thesis.locator("summary").filter({hasText:"Conditions and evidence"}).click();
    const sourceId = await thesis.locator("[data-scenario-evidence]").first().getAttribute("data-evidence-id");
    assert.ok(sourceId.startsWith("BTC:4h:"));
    if (width === 390 || width === 1440)
      await page.screenshot({ path: `${out}/scenario-lab-${width}.png` });
    await thesis.getByRole("button", { name: "Show chart condition", exact: true }).click();
    assert.deepEqual(await viewport(), original);
    await page.getByRole("button", { name: "Ask VETO", exact: true }).first().click();
    await panel.locator("[data-copilot-context]").waitFor();
    assert.match(await panel.locator("[data-copilot-context]").innerText(), /scenario selected/);
    const input = panel.getByRole("textbox", { name: "Question about chart", exact: true });
    await input.fill("What invalidates the current scenario?");
    await panel.getByRole("button", { name: "Send", exact: true }).click();
    await panel.getByText("Verifiable scenario conditions; no probabilities.", { exact: true }).waitFor();
    assert.match(await panel.locator(".v10-transcript").innerText(), /two future closes/);
    const cited = await panel.locator(".v10-citation").count();
    assert.ok(cited >= 1);
    await panel.getByRole("button", { name: "Expand analysis", exact: true }).click();
    await page.locator(".analysis-fullscreen").waitFor({state:"attached"});
    assert.equal(await panel.getAttribute("aria-modal"), "true");
    const full = await panel.boundingBox();
    assert.ok(full.width >= width - 4 && full.height >= 850,
      "analysis actually occupies the viewport "+JSON.stringify({width,full}));
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(".analysis-fullscreen").count(), 0);
    if (width <= 900) {
      await page.locator(".v10-mobile-dock").getByRole("button", { name: "Ask VETO", exact: true }).click();
      await panel.waitFor({ state: "visible" });
      await page.goBack();
      await panel.waitFor({ state: "hidden" });
      assert.ok(page.url().startsWith(host), "Back closes the analysis sheet before leaving the chart");
    }
    // Exercise actual market controls and source abstention. ETH/1h are not
    // represented by the single captured QA source; no generated candles.
    await navigate("market-ETH","ETH");
    await page.locator('[data-source-state="error"]').waitFor();
    assert.equal(await page.locator("[data-v13-market-thesis]").count(), 0);
    await modeButton("Scenario Lab").click();
    assert.equal(await panel.locator("[data-research-state=UNAVAILABLE]").count(), 3);
    await panel.locator(".v10-panel-close").click();
    await page.getByRole("button", { name: "Ask VETO", exact: true }).first().click();
    await input.fill("What confirms growth?");
    await panel.getByRole("button", { name: "Send", exact: true }).click();
    await panel.getByText("Analysis cannot be verified.", { exact: true }).waitFor();
    assert.match(await panel.locator(".v10-transcript").innerText(), /cannot be verified/);
    assert.equal(await panel.locator(".v10-citation:not(:disabled)").count(), 0);
    await panel.locator(".v10-panel-close").click();
    await navigate("market-BTC","BTC");
    await chart.waitFor();
    await navigate("tf-1h","1H");
    await page.locator('[data-source-state="error"]').waitFor();
    await navigate("tf-4h","4H");
    await chart.waitFor();
    assert.equal(await chart.getAttribute("data-end"), original[0]);
    assert.equal(await page.evaluate((target) => document.documentElement.scrollWidth > target, width), false);
    const box = await chart.boundingBox();
    const hoverFrames = [390, 1440].includes(width) ? await chart.evaluate(async (svg) => {
      const times = [];
      const rect = svg.getBoundingClientRect();
      let previous = performance.now();
      for (let i = 0; i < 90; i++) {
        await new Promise((resolve) => requestAnimationFrame((now) => {
          if (i > 0) times.push(now - previous);
          previous = now;
          svg.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse",
            clientX: rect.x + rect.width * (0.15 + (i % 50) / 100), clientY: rect.y + 150 }));
          resolve();
        }));
      }
      times.sort((a, b) => a - b);
      return { samples: times.length, medianMs: times[Math.floor(times.length / 2)],
        p95Ms: times[Math.floor(times.length * .95)], maxMs: times.at(-1),
        scope: "headless Chromium hover frames, no physical-device FPS claim" };
    }) : null;
    metrics.push({ width, chartHeight: box.height, horizontalOverflow: false, modes: "PASS",
      scenarios: "PASS", copilot: "PASS", unavailableRecovery: "PASS", hoverFrames });
    if (width === 390) {
      await page.setViewportSize({ width: 844, height: 390 });
      await modeButton("Scenario Lab").click();
      await panel.waitFor({ state: "visible" });
      const landscape = await panel.boundingBox();
      assert.ok(landscape.y >= 0 && landscape.y + landscape.height <= 390,
        "landscape analysis and close control stay within the viewport");
      await panel.locator(".v10-panel-close").click();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 844));
      metrics.at(-1).landscape = "PASS 844x390";
    }
    console.log(`PASS institutional ${width}px`);
    await context.close();
  }
  assert.deepEqual(errors, []);
  writeFileSync(root + "docs/charts-v11-institutional/browser-results.json",
    JSON.stringify({ browser: browser.version(), source: "captured Hyperliquid BTC/4h at its capture clock", metrics, errors }, null, 2) + "\n");
} finally { await browser?.close(); server.kill("SIGTERM"); }
