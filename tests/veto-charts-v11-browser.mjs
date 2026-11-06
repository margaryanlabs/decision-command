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
    // V27: the existing feed is a real disclosure of source provenance.
    await page.waitForFunction(() =>
      document.querySelector('[data-v27-source-state="ready"]') !== null,
      { timeout: 6000 });
    const sourceReceipt = page.locator("[data-v27-source-receipt]");
    const sourceSummary = sourceReceipt.locator("summary");
    const beforeReceipt = await chart.getAttribute("data-end");
    await sourceSummary.click();
    assert.equal(await sourceReceipt.locator("[data-v27-provider]").innerText(),
      "Hyperliquid / candleSnapshot",
      "receipt identifies the actual OHLCV provider endpoint");
    assert.match(await sourceReceipt.locator("[data-v27-last-close]").innerText(), /UTC$/,
      "receipt exposes the last observed closed-bar timestamp in UTC");
    assert.match(await sourceReceipt.locator("[data-v27-last-fetch]").innerText(), /UTC$/,
      "receipt distinguishes local successful fetch time from exchange close time");
    assert.equal(await chart.getAttribute("data-end"), beforeReceipt,
      "source disclosure does not mutate the market viewport");
    if (width <= 900) {
      // V28: a compact status is visible while its disclosure remains
      // readable and fully in the actual mobile/tablet viewport.
      assert.ok((await sourceSummary.getAttribute("aria-label"))?.length > 20,
        "compact provenance retains a descriptive accessible status");
      const compactTag = sourceSummary.locator(".v28-source-tag");
      assert.equal(await compactTag.isVisible(),true,
        "compact status remains visible next to chart timeframes");
      const compactRect = await sourceSummary.boundingBox();
      assert.ok(compactRect && compactRect.width <= 64,
        "source control must leave room for five timeframe buttons");
      // The first summary click above already expanded this native <details>.
      // A second click would close it; test the OPEN disclosure before closing.
      assert.equal(await sourceReceipt.getAttribute("open"), "",
        "source receipt is expanded by the first click");
      const receiptPopup = sourceReceipt.locator(".v27-source-popover");
      const receiptRect = await receiptPopup.boundingBox();
      assert.ok(receiptRect && receiptRect.x >= -1 &&
        receiptRect.x + receiptRect.width <= width + 1,
        "expanded mobile source receipt stays inside the viewport");
      assert.equal(await receiptPopup.locator("[data-v27-provider]").isVisible(),true,
        "compact control still reveals the full source provenance");
      await sourceSummary.click();
      assert.equal(await receiptPopup.isVisible(), false,
        "closing provenance removes the overlay and returns space to the chart");
    }
    // V26 real command palette: one keyboard flow works on mobile and
    // desktop without touching external providers or changing market series.
    const beforeQuickOpen = await chart.getAttribute("data-end");
    await page.keyboard.press("Control+k");
    const palette = page.locator("[data-v26-palette-overlay]");
    await palette.waitFor({state:"visible"});
    const commandSearch = palette.getByRole("combobox", {name:"Find a command"});
    await commandSearch.fill("интервал 4h");
    const timeframeAction = palette.locator('[data-v26-action="tf-4h"]');
    assert.equal(await timeframeAction.count(),1,
      "Russian alias resolves the current timeframe even in English UI");
    assert.equal(await commandSearch.getAttribute("aria-activedescendant"),"v26-action-tf-4h");
    await commandSearch.press("Enter");
    assert.equal(await palette.count(),0,"Enter activates a whitelisted navigation command");
    assert.equal(await chart.getAttribute("data-end"),beforeQuickOpen,
      "palette navigation never fabricates exchange candles");
    await page.keyboard.press("Control+k");
    await palette.waitFor({state:"visible"});
    await palette.getByRole("button", {name:"Close quick search"}).focus();
    await page.keyboard.press("Enter");
    assert.equal(await palette.count(),0,
      "Enter on Close must close rather than execute the active command");
    await page.keyboard.press("Control+k");
    await palette.waitFor({state:"visible"});
    await commandSearch.fill("this command does not exist");
    assert.equal(await palette.locator('[role="option"]').count(),0,
      "unknown queries never create synthetic actions");
    await page.keyboard.press("Escape");
    assert.equal(await palette.count(),0,"Escape closes and restores chart access");
    if (width < 700) {
      await page.getByRole("button",{name:"More",exact:true}).click();
      const mobileQuick=page.locator("[data-v26-mobile-quick]");
      assert.equal(await mobileQuick.isVisible(),true,
        "small portrait screens can open quick navigation without a keyboard");
      await mobileQuick.click();
      await palette.waitFor({state:"visible"});
      await palette.getByRole("button",{name:"Close quick search"}).click();
    }
    assert.equal(await chart.getAttribute("data-v15-chart-ink"), "obsidian",
      "the real chart SVG uses the Obsidian canvas renderer");
    const candleColors = await chart.locator("[data-candle-geometry] rect").evaluateAll(
      (nodes) => nodes.map((node) => getComputedStyle(node).fill),
    );
    assert.ok(candleColors.length >= 20 && candleColors.every(
      (color) => ["rgb(58, 203, 158)", "rgb(225, 109, 127)"].includes(color)),
      "closed candles use approved black-mode paints (computed SVG presentation)");
    const themeToggle = page.locator("[data-v43-theme-toggle]");
    assert.equal(await themeToggle.count(), 1,
      "one compact accessible theme action replaces the bulky dual-button switch");
    const themeState = async () => page.locator(".v10-workspace").getAttribute("data-theme");
    const marketBeforeTheme = await chart.getAttribute("data-end");
    const candleCountBeforeTheme = await chart.getAttribute("data-bars");
    assert.equal(await themeState(), "dark", "terminal defaults to true black background");
    assert.equal(await themeToggle.getAttribute("aria-label"), "Switch to light theme");
    await themeToggle.click();
    assert.equal(await themeState(), "light", "white theme must actually switch the entire workspace");
    assert.equal(await page.locator('meta[name="theme-color"]').getAttribute("content"), "#ffffff",
      "mobile browser chrome must reflect light theme");
    assert.equal(await themeToggle.getAttribute("data-v43-theme-toggle"), "light");
    assert.equal(await chart.getAttribute("data-v19-chart-theme"), "light");
    const lightColors = await chart.locator("[data-candle-geometry] rect").evaluateAll(
      (nodes) => nodes.map((node) => getComputedStyle(node).fill),
    );
    // V46 deliberately strengthens light-mode candle contrast. Assert the
    // approved visible paints rather than the obsolete V19 light palette.
    const approvedLightInks = ["rgb(8, 115, 94)", "rgb(173, 54, 75)"];
    assert.ok(lightColors.length >= 20 && lightColors.every((color) => approvedLightInks.includes(color)),
      "light chart must use the V46 higher-contrast candle inks, not dark-theme paint");
    const contrastAgainstWhite = (css) => {
      const channels = css.match(/\d+/g).map(Number).map(n => {
        const v = n / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      const relativeLuminance = channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
      return 1.05 / (relativeLuminance + .05);
    };
    assert.ok(approvedLightInks.every(color => contrastAgainstWhite(color) >= 4.5),
      "both light candle paints must retain WCAG-normal-text-level contrast against white");
    assert.equal(await page.locator(".v10-canvas").evaluate((el) => getComputedStyle(el).backgroundColor),
      "rgb(255, 255, 255)", "light chart canvas is truly white");
    assert.equal(await page.locator(".v18-insight").evaluate((el) => getComputedStyle(el).backgroundColor),
      "rgb(255, 255, 255)", "light Intelligence readout is truly white");
    assert.equal(await chart.getAttribute("data-end"), marketBeforeTheme);
    assert.equal(await chart.getAttribute("data-bars"), candleCountBeforeTheme);
    if (width === 390) {
      await page.reload();
      assert.equal(await themeState(), "light",
        "light mode preference survives a real reload");
      await chart.waitFor();
      assert.equal(await chart.getAttribute("data-v19-chart-theme"), "light");
    }
    await themeToggle.click();
    assert.equal(await themeState(), "dark");
    // The premium theme deliberately cross-fades for 160ms; assert only the
    // fully settled frame, not an in-between grey animation sample.
    await page.waitForFunction(() =>
      getComputedStyle(document.querySelector(".v10-workspace")).backgroundColor === "rgb(0, 0, 0)");
    assert.equal(await page.locator('meta[name="theme-color"]').getAttribute("content"), "#000000",
      "mobile browser chrome must return to dark theme");
    assert.equal(await themeToggle.getAttribute("data-v43-theme-toggle"), "dark",
      "returning to black is an explicit reversible user choice");
    assert.equal(await page.locator(".v10-workspace").evaluate(
      (el) => getComputedStyle(el).backgroundColor), "rgb(0, 0, 0)",
      "the black mode must be truly neutral black, not blue-charcoal");
    assert.equal(await page.locator(".v10-canvas").evaluate(
      (el) => getComputedStyle(el).backgroundColor), "rgb(0, 0, 0)",
      "SVG plot canvas itself must be pure black");
    const bodies = chart.locator("[data-candle-geometry] rect");
    const hitIndex = await bodies.evaluateAll((nodes) => nodes.findIndex((node) => {
      const bounds = node.getBoundingClientRect();
      if (bounds.width < 1 || bounds.height < 1) return false;
      const x = bounds.left + bounds.width / 2;
      const y = bounds.top + bounds.height / 2;
      return document.elementFromPoint(x, y) === node;
    }));
    assert.ok(hitIndex >= 0, "find a visible, unobstructed exchange candle body");
    await bodies.nth(hitIndex).click({ force: true });
    const ribbon = page.locator("[data-v21-candle-ribbon]");
    await ribbon.waitFor();
    const xr = page.locator("[data-v20-candle-inspector]");
    assert.equal(await xr.count(), 0,
      "compact candle ribbon must not auto-open giant card over the market");
    assert.equal(await chart.locator("[data-v20-selected-candle]").count(), 1,
      "pin selected candle inside authentic SVG without mutating source data");
    assert.equal(await ribbon.getAttribute("data-close-time"),
      await chart.locator("[data-v20-selected-candle]").getAttribute("data-v20-selected-candle"),
      "timestamp on ribbon matches selected exchange candle");
    const svgBounds = await chart.boundingBox();
    const ribbonBounds = await ribbon.boundingBox();
    assert.ok(ribbonBounds.y >= svgBounds.y + svgBounds.height - 2,
      "compact selected-candle ribbon cannot obscure chart candles");
    const basePin = await ribbon.getAttribute("data-close-time");
    const advance = ribbon.getByRole("button", { name: "Next candle" });
    const rewind = ribbon.getByRole("button", { name: "Previous candle" });
    if (await advance.isEnabled()) {
      await advance.click();
      assert.notEqual(await ribbon.getAttribute("data-close-time"), basePin,
        "next button navigates to the next actual observed candle");
      await rewind.click();
    } else {
      assert.equal(await rewind.isEnabled(), true);
      await rewind.click();
      assert.notEqual(await ribbon.getAttribute("data-close-time"), basePin);
      await advance.click();
    }
    assert.equal(await ribbon.getAttribute("data-close-time"), basePin,
      "adjacent-candle navigation is reversible without chart viewport changes");
    await ribbon.getByRole("button", { name: "Inspect" }).click();
    await xr.waitFor();
    assert.equal(await xr.isVisible(), true, "expand shows full in-flow X-Ray only on demand");
    assert.equal(await xr.getAttribute("data-close-time"),
      await chart.locator("[data-v20-selected-candle]").getAttribute("data-v20-selected-candle"),
      "detail passport and SVG marker share one verified closed timestamp");
    const detailsBounds = await xr.boundingBox();
    const currentSvgBounds = await chart.boundingBox();
    assert.equal(await xr.evaluate((el) => getComputedStyle(el).position), "relative",
      "detailed research panel stays in page flow, never absolutely over the plot");
    assert.ok(detailsBounds.y >= currentSvgBounds.y + currentSvgBounds.height - 2,
      "full candle passport must sit BELOW candles, never overlay the chart");
    assert.equal(await xr.locator(".v20-candle-stats > div").count(), 4,
      "authentic OHLC for the selected closed candle");
    assert.equal(await xr.locator(".v20-candle-volume > div").count(), 3,
      "volume, backwards-only RVOL20 and trades");
    assert.equal(await xr.locator("[data-v21-candle-pattern]").count(), 1,
      "body/wick geometry based only on measured candle");
    assert.ok((await xr.locator("[data-v20-insight]").innerText()).length > 20,
      "past-only causal volume description, not prediction");
    assert.deepEqual(
      [await chart.getAttribute("data-end"), await chart.getAttribute("data-bars")],
      [marketBeforeTheme, candleCountBeforeTheme],
      "candle exploration does not change observed market history");
    await xr.getByRole("button", { name: "Close candle passport" }).click();
    assert.equal(await xr.count(), 0, "close detailed view while leaving selected candle pinned");
    assert.equal(await ribbon.count(), 1);
    await ribbon.getByRole("button", { name: "Unpin candle" }).click();
    assert.equal(await ribbon.count(), 0, "explicit unpin restores uncluttered market chart");
    await page.locator("[data-v18-insight]").waitFor();
    const marketContext = page.locator("#v47-market-context-details");
    if (width <= 900) {
      const contextToggle = page.locator(".v47-context-toggle");
      assert.equal(await contextToggle.isVisible(), true,
        "V47 phone/tablet shows market conditions before detailed metrics");
      assert.equal(await contextToggle.getAttribute("aria-expanded"), "false");
      assert.equal(await marketContext.isVisible(), false,
        "RSI/ATR are not forced into the first fold on narrow screens");
      await contextToggle.click();
      assert.equal(await contextToggle.getAttribute("aria-expanded"), "true");
      assert.equal(await marketContext.isVisible(), true,
        "the complete analysis must be available with one reversible action");
    } else {
      assert.equal(await marketContext.isVisible(), true,
        "desktop institutional research remains fully readable");
    }
    assert.equal(await page.locator("[data-v19-research-brief]").count(), 1,
      "V19 evidence-backed research content must remain preserved");
    assert.equal(await page.locator("[data-v19-research-brief]").innerText().then(t =>
      t.includes("RSI") && t.includes("ATR")), true,
      "verified observed indicators remain available, not fake forecasts");
    if (width <= 900) {
      await page.locator(".v47-context-toggle").click();
      assert.equal(await marketContext.isVisible(), false,
        "collapsed secondary facts give priority to chart conditions again");
    }
    assert.equal(await page.locator("[data-v18-header]").count(), 1,
      "V18 must replace the legacy header with its own branded shell");
    assert.equal(await page.locator("[data-v18-market]").count(), 1,
      "V18 market hero must present source-backed symbol and price");
    assert.equal(await page.locator("[data-v18-tabs]").count(), 1,
      "V18 has four accessible working sections");
    assert.equal(await page.locator("[data-v18-chart-tools]").count(), 1,
      "new chart control surface replaces stacked toolbars");
    assert.equal(await page.locator(".v10-market-bar").count(), 0,
      "old V10 market strip must not ship");
    assert.equal(await page.locator(".v13-market-thesis").count(), 0,
      "old secondary scenario card stack must not ship");
    const advanced = page.locator("#v16-advanced-controls");
    assert.equal(await advanced.isVisible(), false,
      "advanced drawing tools are contextual by default");
    const toolbar = page.locator("[data-v18-chart-tools]");
    const toolControl = toolbar.locator('[aria-controls="v16-advanced-controls"]');
    await toolControl.click();
    assert.equal(await advanced.isVisible(), true,
      "one action reveals the actual legacy drawing tools, not a mock");
    assert.equal(await advanced.locator(".v10-modes").isVisible(), true,
      "advanced workspace retains Chart Intelligence modes");
    await toolControl.click();
    assert.equal(await advanced.isVisible(), false,
      "tools can collapse without shifting market data");
    const chartAtFirstPaint = await chart.boundingBox();
    if (width <= 900) {
      assert.ok(chartAtFirstPaint.y < 350 && chartAtFirstPaint.height >= 400,
        "large chart remains visible near first fold on mobile and tablet");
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
    const scenarioFocus = page.locator("section.v22-scenario-focus[data-v22-scenario-focus]");
    assert.equal(await scenarioFocus.count(), 1,
      "selected chart condition opens one compact contextual scenario research panel");
    assert.equal(await scenarioFocus.getAttribute("data-direction"), visibleDirection,
      "research panel must show selected canonical direction");
    assert.equal(Number(await scenarioFocus.getAttribute("data-trigger")),
      Number(await railItems.first().getAttribute("data-condition-price")),
      "trigger label is the exact observed evidence price, never a new forecast");
    assert.ok((await scenarioFocus.getAttribute("data-context-key"))?.length > 5,
      "scenario research is tied to the original market data slice");
    assert.equal(await scenarioFocus.locator("[data-v22-confirmation]").getAttribute("data-v22-confirmation"),
      "2", "only the explicit two future consecutive CLOSES rule is described");
    assert.equal(await scenarioFocus.locator("[data-v22-trigger]").count(), 1);
    assert.equal(await scenarioFocus.locator("[data-v22-distance]").count(), 1,
      "show observed gap from trigger to last verified close");
    const scenarioBounds = await scenarioFocus.boundingBox();
    const currentMarketBounds = await chart.boundingBox();
    assert.ok(scenarioBounds.y >= currentMarketBounds.y + currentMarketBounds.height - 2,
      "scenario research panel stays below native plot, never over candlesticks");
    assert.equal(await scenarioFocus.getByRole("button", { name: "Why this boundary?" }).isEnabled(), true,
      "scenario research exposes real canonical evidence navigation");
    assert.deepEqual(await viewport(), original,
      "selecting a hypothetical condition cannot mutate past observed candles");
    await railHit.focus();
    await railHit.press("Enter");
    assert.equal(await matching.getAttribute("aria-pressed"), "false",
      "keyboard activation of a future condition also toggles selection");
    assert.equal(await chart.locator("[data-conditional-scenario]").count(), 0);
    assert.equal(await scenarioFocus.count(), 0,
      "scenario panel disappears when keyboard toggles condition off");
    await matching.click();
    assert.equal(await railItems.first().getAttribute("data-condition-selected"), "true",
      "the inline conditions ribbon uses the same canonical scenario selection");
    await scenarioFocus.getByRole("button", { name: "Clear scenario focus" }).click();
    assert.equal(await chart.locator("[data-conditional-scenario]").count(), 0,
      "clear on chart-linked scenario panel deselects the original canonical scenario");
    assert.equal(await matching.getAttribute("aria-pressed"), "false");
    assert.equal(await scenarioFocus.count(), 0);
    assert.deepEqual(await viewport(), original,
      "clearing scenario does not move or rewrite observed candles");
    if (width === 390) {
      await matching.click();
      assert.equal(await scenarioFocus.count(), 1);
      await scenarioFocus.getByRole("button", { name: "Why this boundary?" }).click();
      const linkedObject = chart.locator('[data-object-id][aria-pressed="true"]');
      assert.equal(await linkedObject.count(), 1,
        "Why this boundary? focuses the original on-chart source object");
      assert.equal(await page.locator(".v17-lens-explanation").isVisible(), true,
        "source evidence opens VETO's real in-chart explanation");
      assert.deepEqual(await viewport(), original,
        "jumping from scenario to evidence must not move the market snapshot");
      await page.getByRole("button", { name: "Close explanation" }).click();
      await scenarioFocus.getByRole("button", { name: "Clear scenario focus" }).click();
      await linkedObject.press("Enter");
      assert.equal(await chart.locator('[data-object-id][aria-pressed="true"]').count(), 0);
    }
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
    const openTimeMachine = async () => {
      if (width < 700) {
        await page.locator(".v10-mobile-dock")
          .getByRole("button", { name: "More", exact: true }).click();
        await page.locator(".v10-more-menu")
          .getByRole("button", { name: "Time Machine" }).click();
      } else {
        const tabs = page.locator("[data-v18-tabs]");
        await tabs.getByRole("button", { name: "Time Machine" }).click();
      }
    };
    await openTimeMachine();
    assert.equal(await page.locator(".v10-timeline.expanded").count(), 1,
      "Time Machine tab opens the real history panel");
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
    const capsule = page.locator("[data-v23-time-capsule]");
    assert.equal(await capsule.count(), 1,
      "historical cursor opens one evidence-backed Time Capsule");
    assert.equal(Number(await capsule.getAttribute("data-cursor-time")), markerTime,
      "Time Capsule timestamp equals exact Replay cursor, never latest live snapshot");
    const analyzedCount = Number(await capsule.getAttribute("data-cursor-bars"));
    const visibleCount = Number(await page.locator(".v10-chart").getAttribute("data-bars"));
    assert.ok(analyzedCount >= visibleCount && visibleCount > 0 && analyzedCount < 240,
      "historical research uses only the candle PREFIX; the SVG draws its smaller zoomed viewport");
    assert.equal(Number(await capsule.getAttribute("data-cursor-time")), markerTime,
      "historical source prefix ends exactly at selected closed bar");
    const lastKnown = await capsule.locator("[data-v23-last-event-time]").getAttribute("data-v23-last-event-time");
    if (lastKnown) {
      assert.ok(Number(lastKnown) <= markerTime,
        "last known structure must be confirmed no later than the historical cursor");
    }
    assert.ok((await capsule.innerText()).includes("not a record of a past-issued forecast"),
      "Time Capsule explicitly discloses historical reconstruction");
    if (width === 390) {
      const askMoment = capsule.locator("[data-v23-ask-cursor]");
      assert.equal(await askMoment.isEnabled(), true,
        "ask action works when historical source data are ready");
      await askMoment.click();
      assert.equal(await capsule.count(), 0,
        "Ask handoff dismisses Time Machine overlay rather than stacking sheets");
      const askContext = page.locator("[data-v23-ask-historical-context]");
      assert.equal(await askContext.count(), 1);
      assert.equal(Number(await askContext.getAttribute("data-as-of")), markerTime,
        "Ask panel preserves exactly the selected replay closeTime");
      const prefill = page.locator(".v10-composer input");
      await page.waitForFunction(() => {
        const field = document.querySelector(".v10-composer input");
        return field instanceof HTMLInputElement && field.value.includes("historical snapshot");
      });
      assert.equal(await page.locator(".v10-transcript article").count(), 0,
        "handoff must only PREPARE the user question, never auto-submit a financial claim");
      await page.getByRole("button", { name: "Send", exact: true }).click();
      assert.equal(await page.locator(".v10-transcript article").count(), 1,
        "user-submitted historical question is answered only in current replay context");
      assert.equal(Number(await askContext.getAttribute("data-as-of")), markerTime);
      await page.locator(".v10-panel-close").click();
      await openTimeMachine();
      assert.equal(await capsule.count(), 1,
        "reopening history returns to the same selected cursor");
      assert.equal(Number(await capsule.getAttribute("data-cursor-time")), markerTime);
      const explain = capsule.locator("[data-v23-explain-cursor]");
      if (await explain.isEnabled()) {
        await explain.click();
        assert.equal(await capsule.count(), 0,
          "evidence shortcut leaves Time Machine sheet so the chart remains tappable");
        assert.equal(await page.locator(".v17-lens-explanation").count(), 1,
          "historical last-known event opens authentic VETO LENS source evidence");
        assert.equal(Number(await page.locator(".v10-chart").getAttribute("data-end")), markerTime);
        await page.getByRole("button", { name: "Close explanation" }).click();
        await openTimeMachine();
      }
    }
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
    if (width === 390) {
      await page.locator(".v10-mobile-dock").getByRole("button", { name: "Ask VETO", exact: true }).click();
      assert.equal(await page.locator("[data-v23-ask-historical-context]").count(), 0,
        "returning live removes any historical assistant provenance");
      assert.equal(await page.locator(".v10-composer input").inputValue(), "",
        "historical suggestion is not left in live-market Ask after Replay exit");
      await page.locator(".v10-panel-close").click();
    }
    const chartBox = await chart.boundingBox();
    metrics.push({ width, chartTop: chartBox.y, chartHeight: chartBox.height });
    assert.ok(chartBox.y <= (width <= 900 ? 350 : 415) && chartBox.height >= 400,
      "premium terminal reserves majority of the first screen for observed candles");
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

    // V18: a chart-native LENS gives context, and the explicit Evidence action
    // opens the same canonical inspector rather than an old discovery card.
    if (width <= 900) {
      const lens = page.locator("[data-veto-lens] .v17-lens-trigger");
      await lens.click();
      assert.equal(await lens.getAttribute("aria-expanded"), "true",
        "chart-native LENS must open");
      assert.equal(await page.locator(".v17-lens-explanation").isVisible(), true,
        "LENS explanation should remain in the candle workspace");
      await lens.click();
    }
    const entry = page.locator("[data-v18-insight] .v18-insight-primary");
    await entry.click();
    const selected = chart.locator('[aria-pressed="true"][data-object-id]');
    const objectId = await selected.getAttribute("data-object-id");
    assert.ok(objectId && objectId.includes("BTC:"), "selected evidence must be a real market object");
    assert.deepEqual(await viewport(), original, "Evidence action must preserve the viewport");
    const panel = page.locator("aside.v10-panel");
    assert.equal(await panel.isVisible(), true, "Evidence opens the canonical Inspector");
    if (width <= 900)
      assert.equal(await panel.getAttribute("role"), "dialog", "mobile Inspector must be a modal dialog");
    else
      assert.notEqual(await panel.getAttribute("role"), "dialog", "desktop Inspector stays a nonmodal side rail");
    assert.ok(await selected.locator(".v11-evidence-anchor").count() > 0);
    assert.equal(await selected.locator(".v11-evidence-anchor").first().evaluate((el) =>
      getComputedStyle(el).animationName), "none");
    if (width <= 900) {
      assert.equal(await page.evaluate(() => document.body.style.overflow), "hidden");
      assert.equal(await panel.getAttribute("data-sheet-size"), "half",
        "mobile evidence opens in the original chart-visible half sheet");
      const sheetHandle = panel.getByRole("button", { name: "Resize analysis sheet" });
      const halfBox = await panel.boundingBox();
      await sheetHandle.click();
      assert.equal(await panel.getAttribute("data-sheet-size"), "full");
      const fullBox = await panel.boundingBox();
      assert.ok(fullBox.height > halfBox.height, "full Inspector sheet must enlarge");
      await sheetHandle.click();
      assert.equal(await panel.getAttribute("data-sheet-size"), "peek");
      const peekBox = await panel.boundingBox();
      assert.ok(peekBox.height < halfBox.height);
      await sheetHandle.click();
      assert.equal(await panel.getAttribute("data-sheet-size"), "half");
      const box = await panel.boundingBox();
      const dock = await page.locator(".v10-mobile-dock").boundingBox();
      assert.ok(Math.abs(box.y + box.height - dock.y) <= 2,
        "Inspector sheet must align to bottom navigation");
      const close = panel.getByRole("button", { name: "Return to chart", exact: true });
      await close.focus();
      await page.keyboard.press("Shift+Tab");
      assert.equal(await panel.evaluate((el) => el.contains(document.activeElement)), true,
        "focus must remain inside the mobile modal");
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
      const failedReceipt = page.locator('[data-v27-source-state="error"]');
      assert.equal(await failedReceipt.count(),1,
        "provider failure must never keep the source receipt in READY state");
      assert.equal(await page.locator(".v18-quote").getAttribute("data-v27-quote-state"),"error",
        "failed source explicitly marks the retained quote as non-current");
      await failedReceipt.locator("summary").click();
      assert.equal(await failedReceipt.locator("[data-v27-last-fetch]").innerText(),"—",
        "no successful response must not invent a provenance timestamp");
      await failedReceipt.locator("summary").click();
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
        () => document.querySelector(".v18-feed")?.textContent?.includes("CLOSED BARS VERIFIED"),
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
    console.log(`PASS V23 ${width}px: new layout, price canvas, scenarios, evidence, Replay, Inspector`);
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ browser: browser.version(), qaSource: "captured Hyperliquid BTC/4H, pinned capture clock", metrics }, null, 2));
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
