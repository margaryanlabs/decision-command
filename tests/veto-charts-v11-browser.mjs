import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

// Actual product component, built review artifact, explicitly captured exchange
// data and capture clock. No product fixture fallback or current-price claim.
const root = fileURLToPath(new URL("../", import.meta.url));
const out = process.env.VETO_SCREENSHOT_DIR ?? root + "docs/charts-v11-institutional/screenshots";
mkdirSync(out, { recursive: true });
const capture = JSON.parse(readFileSync(root + "tests/fixtures/charts-hyperliquid-request.json")).req.endTime;
const raw = readFileSync(root + "tests/fixtures/charts-hyperliquid-btc-4h.json", "utf8");
const server = spawn(process.execPath, [root + "node_modules/vite/bin/vite.js", "preview",
  "--config", "review/charts/vite.config.ts", "--host", "127.0.0.1", "--port", "4323", "--strictPort"],
{ cwd: root, stdio: ["ignore", "pipe", "pipe"] });
const logs = [];
server.stderr.on("data", (data) => logs.push(String(data)));
let browser;
const metrics = [];
const errors = [];
try {
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    try { ready = (await fetch("http://127.0.0.1:4323")).ok; } catch { /* startup */ }
    if (ready) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(ready, logs.join(""));
  browser = await chromium.launch({
    ...(process.env.VETO_CHROMIUM_EXECUTABLE ? { executablePath: process.env.VETO_CHROMIUM_EXECUTABLE } : {}),
    headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  for (const width of [360, 390, 768, 1440, 1920]) {
    const context = await browser.newContext({
      viewport: { width, height: 1000 }, isMobile: width < 700, hasTouch: width < 700,
      reducedMotion: "reduce", acceptDownloads: true,
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript((now) => {
      Date.now = () => now;
      localStorage.setItem("veto-locale", "en");
    }, capture);
    await page.route("https://api.hyperliquid.xyz/info", (route) => {
      const body = route.request().postDataJSON();
      return body?.type === "candleSnapshot" && body.req.coin === "BTC" && body.req.interval === "4h"
        ? route.fulfill({ contentType: "application/json", body: raw })
        : route.fulfill({ status: 503, body: "QA capture only supports BTC/4H" });
    });
    await page.goto("http://127.0.0.1:4323");
    const chart = page.locator(".v10-chart");
    await chart.waitFor();
    assert.equal(await chart.getAttribute("data-v15-chart-ink"), "obsidian",
      "the real chart SVG uses the Obsidian canvas renderer");
    const candleColors = await chart.locator("[data-candle-geometry] rect").evaluateAll(
      (nodes) => nodes.map((node) => node.getAttribute("fill")),
    );
    assert.ok(candleColors.length >= 20 && candleColors.every(
      (color) => ["#61BDA9", "#D4828B"].includes(color)),
      "live observed candles use only the approved subdued market colors");
    await page.locator(".v11-evidence-entry").waitFor();
    // Mobile-Cockpit acceptance: real DOM composition, not a palette-only patch.
    const cockpit = page.locator("[data-v16-mobile-cockpit]");
    const advanced = page.locator("#v16-advanced-controls");
    if (width <= 900) {
      assert.equal(await cockpit.isVisible(), true,
        "dedicated mobile control surface must replace old stacked toolbars");
      assert.equal(await advanced.isVisible(), false,
        "legacy modes and drawing bars must stay contextual until requested");
      const chartAtFirstPaint = await chart.boundingBox();
      assert.ok(chartAtFirstPaint.y < 350 && chartAtFirstPaint.height >= 400,
        "price chart must dominate the initial viewport on phones and tablets");
      const tools = cockpit.locator('[aria-controls="v16-advanced-controls"]');
      await tools.click();
      assert.equal(await advanced.isVisible(), true,
        "one mobile action must reveal all existing drawing and layer controls");
      assert.equal(await advanced.locator(".v10-modes").isVisible(), true,
        "advanced tools must preserve chart mode selection");
      await tools.click();
      assert.equal(await advanced.isVisible(), false,
        "contextual controls must be fully collapsible again");
    } else {
      assert.equal(await cockpit.isVisible(), false, "desktop retains its own terminal layout");
      assert.equal(await advanced.locator(".v10-chart-toolbar").isVisible(), true,
        "desktop mode controls are always available");
    }
    const viewport = async () => [await chart.getAttribute("data-end"), await chart.getAttribute("data-bars")];
    const original = await viewport();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    // V13: chart navigation must reserve blank time beyond the final observed
    // candle, without an invented OHLCV row or a fabricated market scenario.
    const futureBand = chart.locator('[data-v13-future-space="true"]');
    assert.equal(await futureBand.count(), 1, "V13 defaults to future time space");
    const originalFuture = Number(await futureBand.getAttribute("data-future-bars"));
    const observedX = Number(await futureBand.getAttribute("data-observed-last-x"));
    assert.ok(originalFuture >= 6 && Number.isFinite(observedX));
    const svgWidth = await chart.evaluate((svg) => svg.viewBox.baseVal.width);
    assert.ok(observedX < svgWidth - (width < 700 ? 76 : 92) - 8,
      "last exchange candle must stop before the future time axis");
    if (width === 390) {
      // Crucial regression: a touch pan that only moves into empty future time
      // changes futureBars, but not data-end or data-bars. Earlier scheduler
      // accidentally dropped this third viewport field.
      const rect = await chart.boundingBox();
      // Start on the observed candle area, not on the deliberately interactive
      // right-side future condition badges (which own tap events).
      const x = rect.x + rect.width * 0.43;
      const y = rect.y + Math.min(282, rect.height * 0.65);
      const overScenario = await page.evaluate(({ x, y }) =>
        !!document.elementFromPoint(x, y)?.closest?.("[data-v13-scenario-hit]"),
      { x, y });
      assert.equal(overScenario, false,
        "touch pan must start on candles, not a scenario selection button");
      const cdp = await context.newCDPSession(page);
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart", touchPoints: [{ x, y, id: 1 }],
      });
      for (const dx of [-16, -34, -52, -70, -90, -110])
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove", touchPoints: [{ x: x + dx, y, id: 1 }],
        });
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd", touchPoints: [],
      });
      // Allow React to apply the final pointer-up update before inspecting it.
      await page.waitForTimeout(80);
      const afterTouch = Number(await futureBand.getAttribute("data-future-bars"));
      assert.ok(afterTouch > originalFuture,
        "real Android pan must increase future-only slots while retaining the last candle");
      assert.deepEqual(await viewport(), original,
        "touch navigation into empty space never invents future OHLCV");
      await page.waitForTimeout(90);
      assert.equal(Number(await futureBand.getAttribute("data-future-bars")), afterTouch,
        "a queued frame cannot erase the future-only viewport after touch release");
      await page.getByRole("button", { name: "Reset viewport", exact: true }).click();
      assert.equal(Number(await futureBand.getAttribute("data-future-bars")), originalFuture);
    }
    await page.getByRole("button", { name: "More future time on the right" }).click();
    assert.ok(Number(await futureBand.getAttribute("data-future-bars")) > originalFuture,
      "rightward navigation adds empty intervals, not new OHLCV candles");
    assert.deepEqual(await viewport(), original,
      "future time space cannot alter the last observed candle or count");
    await page.getByRole("button", { name: "Reset viewport", exact: true }).click();
    assert.equal(Number(await futureBand.getAttribute("data-future-bars")), originalFuture);
    const thesis = page.locator("[data-v13-market-thesis]");
    assert.equal(await thesis.count(), 1, "market scenarios accessible next to chart");
    const conditions = thesis.locator("[data-v13-scenario]");
    assert.ok(await conditions.count() >= 1, "confirmed boundary scenarios exposed inline");
    const rail = chart.locator("[data-v13-scenario-rail]");
    const railItems = rail.locator("[data-v13-scenario-condition]");
    assert.ok(await railItems.count() >= 1 && await railItems.count() <= await conditions.count(),
      "future space shows only conditions whose trigger price lies in the current visible chart");
    for (let i = 0; i < await railItems.count(); i++) {
      const item = railItems.nth(i);
      const direction = await item.getAttribute("data-v13-scenario-condition");
      assert.ok(["ABOVE", "BELOW"].includes(direction));
      assert.equal(await item.getAttribute("data-confirmation"),
        "TWO_FUTURE_CONSECUTIVE_CLOSES");
      assert.ok((await item.getAttribute("data-v13-scenario-source"))?.length > 0,
        "visible condition requires canonical observed evidence");
      const realPrice = Number(await item.getAttribute("data-condition-price"));
      assert.ok(Number.isFinite(realPrice) && realPrice > 0);
      const x1 = Number(await item.locator("line").first().getAttribute("x1"));
      assert.ok(x1 > observedX,
        "conditional line must begin in empty future slots, not cover observed candles");
      assert.equal(await item.getAttribute("data-condition-selected"), "false");
    }
    const visibleDirection = await railItems.first().getAttribute("data-v13-scenario-condition");
    const matching = thesis.locator(`[data-v13-scenario="${visibleDirection}"]`).first();
    const railHit = railItems.first().locator("[data-v13-scenario-hit]");
    assert.equal(await railHit.getAttribute("role"), "button",
      "future condition itself must be accessible without finding the ribbon");
    assert.ok((await railHit.getAttribute("aria-label"))?.includes("two future closes"));
    const railEnd = await chart.getAttribute("data-end");
    await railHit.click();
    assert.equal(await matching.getAttribute("aria-pressed"), "true",
      "tapping the price inside future time chooses the canonical scenario");
    assert.equal(await railItems.first().getAttribute("data-condition-selected"), "true");
    assert.equal(await chart.getAttribute("data-end"), railEnd,
      "tapping conditional price cannot move market candles or create a drawing");
    assert.equal(await chart.locator("[data-conditional-scenario]").count(), 1);
    await railHit.focus();
    await railHit.press("Enter");
    assert.equal(await matching.getAttribute("aria-pressed"), "false",
      "keyboard activation of a future condition also toggles selection");
    assert.equal(await chart.locator("[data-conditional-scenario]").count(), 0);
    await matching.click();
    assert.equal(await railItems.first().getAttribute("data-condition-selected"), "true",
      "the inline conditions ribbon uses the same canonical scenario selection");
    await matching.click();
    assert.equal(await chart.locator("[data-conditional-scenario]").count(), 0,
      "selected conditional scenario can be cleared without changing market data");
    if (width < 700) {
      const baseChartHeight = Number((await chart.getAttribute("viewBox")).split(" ")[3]);
      const focusControl = page.getByRole("button", { name: "Focus chart" });
      await focusControl.click();
      const focusedHeight = Number((await chart.getAttribute("viewBox")).split(" ")[3]);
      assert.ok(focusedHeight >= baseChartHeight + 100,
        "V13 mobile Focus mode must actually enlarge the candle plot");
      assert.equal(await page.locator(".v10-mobile-dock").isVisible(), false,
        "focused chart temporarily hides the mobile dock");
      await focusControl.click();
      const restoredHeight = Number((await chart.getAttribute("viewBox")).split(" ")[3]);
      assert.equal(restoredHeight, baseChartHeight,
        "leaving Focus mode restores chart layout without changing evidence");
      assert.deepEqual(await viewport(), original);
    }
    await page.locator(".v10-timeline > header button").first().click();
    const eventMarkers = page.locator(".v12-timeline-event-marker");
    assert.ok(await eventMarkers.count() >= 1, "Time Machine shows real structure confirmations");
    const eventMarker = eventMarkers.last();
    const markerTime = Number(await eventMarker.getAttribute("data-confirmation-time"));
    assert.ok(Number.isFinite(markerTime) && markerTime <= capture,
      "confirmed timeline marker cannot be future-dated");
    await eventMarker.click();
    assert.match(await page.locator(".v10-replay-toggle").innerText(), /Return to current/);
    assert.equal(Number(await page.locator(".v10-chart").getAttribute("data-end")), markerTime,
      "timeline marker jumps to the exact confirmed closed candle");
    await page.locator(".v10-replay-toggle").click();
    assert.deepEqual(await viewport(), original,
      "return from marker Replay restores the original latest-candle viewport");
    if (width <= 900) {
      assert.equal(await page.locator(".v10-timeline.expanded").count(), 0,
        "returning to live candles automatically dismisses the temporal overlay");
      assert.equal(await page.locator(".v10-timeline").evaluate((el) =>
        getComputedStyle(el).position), "absolute",
        "closed Time Machine occupies no chart layout height");
    }
    const chartBox = await chart.boundingBox();
    metrics.push({ width, chartTop: chartBox.y, chartHeight: chartBox.height });
    assert.ok(chartBox.y <= (width < 700 ? 313 : 280), "chart remains above baseline fold");
    await page.screenshot({ path: `${out}/after-${width}.png`, fullPage: true });

    if (width > 900) {
      const panel = page.locator(".v10-panel");
      const toggle = page.getByRole("button", { name: "Intelligence Inspector", exact: true });
      const openWidth = chartBox.width;
      await toggle.click();
      assert.equal(await panel.isVisible(), false);
      assert.ok((await chart.boundingBox()).width > openWidth);
      assert.deepEqual(await viewport(), original);
      await toggle.click();
      assert.equal(await panel.isVisible(), true);
      assert.deepEqual(await viewport(), original);
    }

    const entry = page.locator(".v11-evidence-entry");
    const objectId = await entry.getAttribute("data-discovery-object");
    await entry.click();
    assert.deepEqual(await viewport(), original, "Why this line must not recenter the viewport");
    const selected = chart.locator('[aria-pressed="true"][data-object-id]');
    // Reuse the same mobile modal locator across the complete QA flow.
    // Keep it in the viewport test's scope, not inside only the first if.
    const panel = page.getByRole("dialog", { name: "VETO Intelligence" });
    assert.equal(await selected.getAttribute("data-object-id"), objectId);
    if (width <= 900) {
      assert.equal(await page.locator("[data-veto-lens] .v17-lens-explanation").isVisible(), true,
        "tapping a genuine chart object opens its causal explanation over the chart");
      assert.equal(await page.locator("[data-veto-lens] .v17-lens-trigger")
        .getAttribute("aria-expanded"), "true",
        "VETO LENS exposes its expanded state for screen readers");
      assert.ok((await page.locator(".v17-lens-explanation-title").innerText()).trim().length > 4,
        "on-chart explanation must contain real object name and measured price");
    }
    assert.ok(await selected.locator(".v11-evidence-anchor").count() > 0);
    assert.equal(await selected.locator(".v11-evidence-anchor").first().evaluate((el) => getComputedStyle(el).animationName), "none");
    if (width <= 900) {
      assert.equal(await page.locator(".v10-panel").isVisible(), false,
        "selection first reveals inline evidence without covering the mobile chart");
      await page.locator(".v10-selection-brief-actions > button").first().click();
      assert.equal(await panel.isVisible(), true);
      assert.equal(await page.evaluate(() => document.body.style.overflow), "hidden");
      assert.equal(await panel.getAttribute("data-sheet-size"), "half",
        "V12 opens with a chart-visible half sheet");
      const sheetHandle = panel.getByRole("button", { name: "Resize analysis sheet" });
      const halfBox = await panel.boundingBox();
      await sheetHandle.click();
      assert.equal(await panel.getAttribute("data-sheet-size"), "full");
      const fullBox = await panel.boundingBox();
      assert.ok(fullBox.height > halfBox.height, "expanded sheet must show more evidence");
      await sheetHandle.click();
      assert.equal(await panel.getAttribute("data-sheet-size"), "peek");
      const peekBox = await panel.boundingBox();
      assert.ok(peekBox.height < halfBox.height, "peek must leave the chart visible");
      await sheetHandle.click();
      assert.equal(await panel.getAttribute("data-sheet-size"), "half");
      if (width === 390) {
        const swipeGrip = async (delta) => {
          const grip = await sheetHandle.boundingBox();
          const x = grip.x + grip.width / 2, y = grip.y + grip.height / 2;
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.mouse.move(x, y + delta, { steps: 6 });
          await page.mouse.up();
        };
        await swipeGrip(-80);
        assert.equal(await panel.getAttribute("data-sheet-size"), "full",
          "swipe up directly on the grip expands the sheet");
        await swipeGrip(80);
        assert.equal(await panel.getAttribute("data-sheet-size"), "half",
          "swipe down on the grip restores the chart-visible sheet");
      }
      const box = await panel.boundingBox();
      const dock = await page.locator(".v10-mobile-dock").boundingBox();
      assert.ok(Math.abs(box.y + box.height - dock.y) <= 2, "sheet is anchored to the safe-area dock");
      const close = panel.getByRole("button", { name: "Return to chart", exact: true });
      await close.focus();
      await page.keyboard.press("Shift+Tab");
      assert.equal(await panel.evaluate((el) => el.contains(document.activeElement)), true,
        "modal focus must not escape into the obscured chart");
      await close.focus();
      await panel.locator(".v10-panel-scroll").evaluate((el) => { el.scrollTop = 0; });
    }
    const passport = page.locator("[data-evidence-passport]");
    assert.equal(await passport.getAttribute("data-evidence-passport"), objectId);
    assert.match(await page.locator(".v11-passport-summary").innerText(), /CONFIRMATION[\s\S]*UTC[\s\S]*Hyperliquid\/candleSnapshot/);
    if (width === 390 || width === 1440)
      await page.screenshot({ path: `${out}/evidence-${width}.png`, fullPage: true });
    if (width <= 900) {
      await page.keyboard.press("Escape");
      assert.equal(await page.locator(".v10-panel").isVisible(), false);
      assert.equal(await page.evaluate(() => document.body.style.overflow), "");
      assert.deepEqual(await viewport(), original);
      await page.locator(".v10-mobile-dock").getByRole("button", { name: "Ask VETO", exact: true }).click();
      await page.getByRole("textbox").focus();
      await page.locator(".v10-panel-close").click();
      assert.equal(await page.locator(".v10-panel").isVisible(), false,
        "keyboard inset changes cannot move the close target before its click");
      await page.locator(".v10-mobile-dock")
        .getByRole("button", { name: "Scenarios", exact: true }).click();
      assert.equal(await panel.getAttribute("data-sheet-size"), "half");
      const scenario = panel.locator(".v10-scenario").first();
      const details = scenario.locator(".v12-scenario-details");
      assert.ok(await details.count() > 0, "V12 scenarios retain expandable evidence");
      assert.equal(await details.getAttribute("open"), null);
      await details.locator("summary").click();
      assert.notEqual(await details.getAttribute("open"), null,
        "scenario details should expand without leaving the chart");
      const sourceLinks = details.locator(".v12-scenario-evidence-link");
      assert.ok(await sourceLinks.count() >= 1,
        "confirmed scenario must cite its real market boundary");
      assert.ok((await sourceLinks.first().getAttribute("data-evidence-id"))?.startsWith("BTC:4h:"),
        "scenario evidence resolves a canonical market/timeframe object");
      await page.keyboard.press("Escape");
    }
    await page.getByRole("button", { name: "Переключить на русский", exact: true }).click();
    assert.equal(await page.getByRole("button", { name: "Switch to English", exact: true }).count(), 1);
    assert.deepEqual(await viewport(), original, "locale changes retain the active viewport");
    if (width <= 900) {
      await page.locator(".v10-mobile-dock")
        .getByRole("button", { name: "Сценарии", exact: true }).click();
      const scenarioDetails = page.locator(".v10-scenario .v12-scenario-details").first();
      // The inspector preserves disclosure state across language and
      // close/reopen transitions. Clicking unconditionally may close a
      // previously opened details element and hide the source links.
      if ((await scenarioDetails.getAttribute("open")) === null)
        await scenarioDetails.locator("summary").click();
      assert.notEqual(await scenarioDetails.getAttribute("open"), null);
      const sourceLink = scenarioDetails.locator(".v12-scenario-evidence-link").first();
      const sourceId = await sourceLink.getAttribute("data-evidence-id");
      await sourceLink.click();
      assert.equal(await page.locator("[data-evidence-passport]").getAttribute("data-evidence-passport"),
        sourceId, "scenario links to its canonical Evidence Passport");
      await page.keyboard.press("Escape");
    }
    if (width === 390) {
      // Exercise the real fetch/retry lifecycle. An HTTP 200 containing
      // an invalid exchange envelope must not become READY or a market
      // hypothesis, and explicit retry must recover after HTTP 503.
      let providerState = "malformed";
      const retryCalls = [];
      await page.route("https://api.hyperliquid.xyz/info", (route) => {
        retryCalls.push(providerState);
        if (providerState === "malformed")
          return route.fulfill({
            status: 200, contentType: "application/json",
            body: JSON.stringify({ error: "malformed exchange envelope" }),
          });
        if (providerState === "offline")
          return route.fulfill({ status: 503, body: "exchange temporarily unavailable" });
        return route.fulfill({ status: 200, contentType: "application/json", body: raw });
      });
      await page.reload();
      const errorBanner = page.locator('[data-source-state="error"]');
      await errorBanner.waitFor({ state: "visible" });
      assert.equal(await page.locator("[data-v13-market-thesis]").count(), 0,
        "malformed HTTP 200 must not create conditional market scenarios");
      const retry = page.locator('[data-source-retry="true"]');
      assert.equal(await retry.count(), 1,
        "failed source exposes an explicit retry regardless of saved language");
      providerState = "offline";
      await retry.click();
      await page.waitForTimeout(100);
      assert.equal(await errorBanner.count(), 1, "503 must retain the source-error state");
      providerState = "healthy";
      await retry.click();
      await page.waitForFunction(
        () => document.querySelector(".v10-feed-status")?.textContent?.includes("READY"),
        { timeout: 6000 },
      );
      assert.equal(await errorBanner.count(), 0,
        "healthy retry restores READY even if a historical viewport was persisted");
      // Browser workspace settings preserve historical pan. Returning to the
      // latest observed candle is a separate user choice, not a requirement
      // for a successful source retry.
      await page.getByRole("button", { name: "Reset viewport", exact: true }).click();
      // Discovery's "Why this line?" entry is intentionally hidden while a
      // previously selected Evidence object is still selected. Its absence
      // must not be mistaken for a failed source recovery.
      const recoveredThesis = page.locator("[data-v13-market-thesis]");
      await recoveredThesis.waitFor({ state: "visible", timeout: 5500 });
      const recoveredChart = page.locator(".v10-chart");
      const recoveredBars = Number(await recoveredChart.getAttribute("data-bars"));
      const recoveredClose = Number(await recoveredChart.getAttribute("data-end"));
      assert.ok(recoveredBars >= 20,
        "source recovery must restore visible real candles (mobile viewport may show only 40)");
      assert.ok(JSON.parse(raw).some((bar) =>
        bar.T === recoveredClose && bar.T <= capture),
        "the latest displayed close must exactly match a real closed exchange fixture candle");
      assert.equal(await errorBanner.count(), 0,
        "healthy source must clear the source-error state after retry");
      assert.ok(retryCalls.includes("malformed") &&
        retryCalls.includes("offline") && retryCalls.includes("healthy"),
        "browser must exercise malformed 200, failed 503 and healthy recovery");
      assert.equal(await page.locator("[data-v13-market-thesis]").count(), 1,
        "only recovered real closed market evidence may restore scenarios");
    }
    await context.close();
    console.log(`PASS V11 ${width}px: composition, canonical evidence, viewport, Inspector, reduced motion`);
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ browser: browser.version(), qaSource: "captured Hyperliquid BTC/4H, pinned capture clock", metrics }, null, 2));
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
