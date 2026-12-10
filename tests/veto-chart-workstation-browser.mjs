import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const output = process.env.VETO_RENAISSANCE_PRIMARY_CANVAS_ONLY==="1"&&process.env.VETO_RENAISSANCE_QA_OUTPUT
  ? process.env.VETO_RENAISSANCE_QA_OUTPUT.replace(/[/\\]+$/,"")+"/"
  : new URL("../dist/chart-workstation-evidence/", import.meta.url).pathname;
await mkdir(output, { recursive: true });
const executablePath = process.env.VETO_BROWSER_EXECUTABLE;
const browsers = [];
let activeBrowser;
const base = "http://127.0.0.1:4310";
const dist = new URL("../dist/charts-review/", import.meta.url).pathname;
// Build with npm run build:charts-review before running this standalone browser test.
// VETO_REAL_MARKET_QA=1 additionally relays read-only public Hyperliquid REST.
const fixtureReceipt = [];
const span = {
  "5m": 300_000,
  "15m": 900_000,
  "1h": 3_600_000,
  "4h": 14_400_000,
  "8h": 28_800_000,
  "1d": 86_400_000,
};
const headers = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
};

function fixtureCandles(coin, interval, observation = false, now = Date.now()) {
  const step = span[interval],
    boundary = Math.floor(now / step) * step;
  const center = coin === "HYPE" ? 38 : 60_000,
    drift = center * 0.03;
  return Array.from({ length: 211 }, (_, index) => {
    const t = boundary - (210 - index) * step;
    const c = observation ? center + 1.1 * Math.cos(index / 8)
      : center + Math.cos((index + 1) / 8) * drift + (drift * (index + 1)) / 310;
    const o = observation ? c - 0.03 : center + Math.cos(index / 8) * drift + (drift * index) / 310;
    return {
      t,
      T: t + step - 1,
      s: coin,
      i: interval,
      o: String(o),
      c: String(c),
      h: String(Math.max(o, c) + drift * 0.04),
      l: String(Math.min(o, c) - drift * 0.04),
      v: String(100 + index / 2),
      n: 300 + index,
    };
  });
}

const canvas = (page) => page.locator("svg[data-bars][data-end]");
async function open(width, height, isMobile, fixture = true, journal = null, query = "", fixtureSymbol = "HYPE") {
  const browser = activeBrowser ?? await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    args:
      process.env.VETO_BROWSER_SINGLE_PROCESS === "1"
        ? ["--single-process", "--no-zygote"]
        : [],
  });
  if (process.env.VETO_BROWSER_SINGLE_PROCESS !== "1") activeBrowser = browser;
  if (!browsers.includes(browser)) browsers.push(browser);
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile,
    hasTouch: isMobile,
    deviceScaleFactor: 1,
    locale: "en-US",
  });
  await context.addInitScript(({fixture,fixtureSymbol}) => {
    if (location.hostname !== "127.0.0.1") return;
    localStorage.setItem("veto-locale", "en");
    if (fixture && !localStorage.getItem("veto-charts-workspace-v10"))
      localStorage.setItem(
        "veto-charts-workspace-v10",
        JSON.stringify({ symbol: fixtureSymbol, interval: "4h" }),
      );
  }, {fixture,fixtureSymbol});
  // The synthetic CoPilot matrix must not cross a candle close mid-scenario.
  // Keep real timers running and align fixture data with the browser Date clock.
  // Other browser suites and live relay continue to use the real clock.
  const fixtureClock = fixture && (process.env.VETO_COPILOT_BROWSER_ONLY === "1" || process.env.VETO_RENAISSANCE_PRIMARY_CANVAS_ONLY === "1" || (process.env.VETO_FINAL_RECOVERY_ONLY === "1" && process.env.VETO_FINAL_RECOVERY_FIXTURE_ONLY === "1"))
    ? Math.floor(Date.now() / span["4h"]) * span["4h"] + span["4h"] / 2
    : null;
  const now = () => fixtureClock ?? Date.now();
  const owner = { id: "22000000-0000-4000-8000-000000000022", email: "qa@example.invalid",
    aud: "authenticated", role: "authenticated", user_metadata: {}, app_metadata: {} };
  const exp = Math.floor(now() / 1000) + 3600;
  const token = "eyJhbGciOiJIUzI1NiJ9." + Buffer.from(JSON.stringify({ sub: owner.id, exp })).toString("base64url") + ".fixture";
  if (journal) await context.addInitScript(({owner, exp, token}) => {
    localStorage.setItem("sb-zomtqhwbkzvgbaxfzxvs-auth-token", JSON.stringify({
      access_token: token, expires_at: exp, token_type: "bearer", refresh_token: "fixture", user: owner,
    }));
  }, { owner, exp, token });
  await context.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.origin === base) {
      if (url.pathname === "/veto-charts")
        return route.fulfill({ path: dist + "index.html" });
      return route
        .fulfill({ path: dist + url.pathname })
        .catch(() => route.fulfill({ status: 404, body: "" }));
    }
    if (journal && url.hostname === "zomtqhwbkzvgbaxfzxvs.supabase.co") {
      if (req.method() === "OPTIONS") return route.fulfill({ status: 204,
        headers: { ...headers, "access-control-allow-methods": "GET, POST, DELETE, OPTIONS" } });
      if (url.pathname === "/auth/v1/user") return route.fulfill({ headers, json: owner });
      if (url.pathname !== "/rest/v1/vc_cockpit_observations") return route.abort();
      assert.equal(req.headers().authorization, "Bearer " + token);
      if (req.method() === "POST") {
        const saved = req.postDataJSON();
        assert.equal(saved.owner_user_id, owner.id);
        assert.equal(saved.market, "HYPE");
        assert.equal(saved.timeframe, "4h");
        assert.equal(saved.origin_ms, saved.snapshot.origin);
        journal.push({ id: "11111111-1111-4111-8111-111111111111", snapshot: saved.snapshot });
        return route.fulfill({ status: 201, headers, body: "" });
      }
      assert.equal(url.searchParams.get("owner_user_id"), "eq." + owner.id);
      assert.equal(url.searchParams.get("market"), "eq.HYPE");
      assert.equal(url.searchParams.get("timeframe"), "eq.4h");
      const data = req.method() === "DELETE" ? journal.splice(0) : journal;
      return route.fulfill({ headers, json: data });
    }
    if (!fixture) {
      if (
        url.origin !== "https://api.hyperliquid.xyz" ||
        url.pathname !== "/info"
      )
        return route.abort();
      if (req.method() === "OPTIONS")
        return route.fulfill({ status: 204, headers });
      try {
        const response = await fetch(req.url(), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: req.postData(),
          signal: AbortSignal.timeout(12000),
        });
        return route.fulfill({
          status: response.status,
          headers: { ...headers, "content-type": "application/json" },
          body: await response.text(),
        });
      } catch (error) {
        if (req.postDataJSON()?.type === "candleSnapshot")
          console.error("Hyperliquid candle relay:", error.message);
        return route.abort();
      }
    }
    if (url.hostname !== "api.hyperliquid.xyz") return route.abort();
    if (req.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    const body = req.postDataJSON();
    const type = body?.type;
    let value = null;
    if (type === "meta")
      value = {
        universe: [
          { name: "BTC" },
          { name: "ETH" },
          { name: "SOL" },
          { name: "HYPE" },
        ],
      };
    if (type === "spotMeta") value = { universe: [], tokens: [] };
    if (type === "perpDexs") value = [];
    if (type === "candleSnapshot" && span[body.req.interval]) {
      const { coin, interval, startTime, endTime } = body.req;
      const step = span[interval];
      const start = Math.floor(startTime / step) * step;
      value = fixtureCandles(coin, interval, journal !== null, now()).filter(({ t }) => t >= start && t <= endTime);
    }
    if (type === "allMids") value = { BTC: "60001", HYPE: "38" };
    if (type === "l2Book")
      value = {
        coin: body.coin,
        time: now(),
        levels: [
          [{ px: "37.9", sz: "4", n: 1 }],
          [{ px: "38.1", sz: "4", n: 1 }],
        ],
      };
    if (type === "recentTrades") value = [];
    return route.fulfill({
      status: value === null ? 503 : 200,
      headers,
      json: value,
    });
  });
  await context.routeWebSocket(/.*/, (ws) => ws.close());
  const page = await context.newPage();
  if (fixtureClock !== null) await page.clock.setFixedTime(new Date(fixtureClock));
  const errors = [];
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base + "/veto-charts" + query, { waitUntil: "load", timeout: 20000 });
  await canvas(page).waitFor({ timeout: 13000 });
  return { page, context, errors };
}
async function toggleTools(page) {
  const tools = page
    .getByRole("button", {
      name: /Tools and indicators|Инструменты и индикаторы/,
    })
    .first();
  if ((await tools.count()) && (await tools.isVisible())) await tools.click();
  else {
    const advanced = page
      .getByRole("button", {
        name: /Show chart tools|Показать инструменты графика/,
      })
      .first();
    await advanced.click();
  }
}
async function boxOf(page) {
  await canvas(page).scrollIntoViewIfNeeded();
  return canvas(page).boundingBox();
}
async function waitAttribute(locator, attribute, previous) {
  for (let tries = 0; tries < 20; tries++) {
    const current = await locator.getAttribute(attribute);
    if (current !== previous) return current;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw Error("Unchanged chart attribute " + attribute);
}

try {
  if(process.env.VETO_RENAISSANCE_PRIMARY_CANVAS_ONLY==="1"){
    const {runRenaissancePrimaryCanvasQA}=await import("./veto-renaissance-primary-canvas-browser.mjs");
    await runRenaissancePrimaryCanvasQA({open,output,fixtureReceipt});
  }else if(process.env.VETO_COPILOT_BROWSER_ONLY==="1"){
    const {runCopilotBrowserQA}=await import("./veto-copilot-browser.mjs");
    await runCopilotBrowserQA({open,output,fixtureReceipt});
  }else if(process.env.VETO_FINAL_RECOVERY_ONLY==="1"){
    const {runFinalRecoveryQA}=await import("./veto-chart-final-recovery-browser.mjs");
    await runFinalRecoveryQA({open,output,fixtureReceipt,fixtureOnly:process.env.VETO_FINAL_RECOVERY_FIXTURE_ONLY==="1"});
  }else{
  for (const [width, height] of process.env.QA_INTERACTIONS_ONLY
    ? []
    : [
        [320, 720],
        [344, 760],
        [360, 780],
        [375, 812],
        [390, 844],
        [430, 932],
        [600, 780],
        [700, 780],
        [820, 1000],
        [882, 760],
        [1024, 768],
        [1440, 960],
        [884, 344],
        [748, 720],
      ]) {
    let context;
    try {
      const opened = await open(width, height, width < 900);
      context = opened.context;
      const { page, errors } = opened;
      await toggleTools(page);
      await page.locator(".veto-chart-studies > summary").first().click();
      assert.equal(
        await page.locator("[data-v60-mode-menu]").isVisible(),
        false,
      );
      const size = await page.evaluate(() => ({
        width: innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        controls: document.querySelector("#v16-advanced-controls")?.scrollWidth,
        chart: document.querySelector("svg[data-bars]")?.getBoundingClientRect()
          .width,
      }));
      assert.ok(size.scrollWidth <= size.width + 1, JSON.stringify(size));
      assert.ok(size.controls <= size.chart + 2, JSON.stringify(size));
      assert.ok(size.chart >= Math.min(260, width * 0.8), JSON.stringify(size));
      assert.deepEqual(errors, []);
      const result = {
        width,
        height,
        source: "Hyperliquid-shaped OHLCV fixture",
        ...size,
        status: "PASS",
      };
      fixtureReceipt.push(result);
      console.log(JSON.stringify(result));
    } catch (e) {
      fixtureReceipt.push({ width, height, status: "FAIL", error: e.message });
      console.log(width, height, e.message);
    } finally {
      await context?.close();
    }
  }
  const { page, context, errors } = await open(1440, 960, false);
  const cockpit = page.locator("[data-decision-cockpit]");
  await cockpit.locator(":scope > details > summary").click();
  await cockpit.getByText("Research setup · trade authorization not requested").waitFor();
  await cockpit.getByRole("button", { name: "Check 5 intervals" }).click();
  const mtf=page.locator(".vdc-mtf[data-mtf-receipt='current']");
  await mtf.waitFor();
  assert.deepEqual(await mtf.locator("[data-mtf-interval]").evaluateAll(nodes=>nodes.map(node=>node.getAttribute("data-mtf-interval"))),["5m","15m","1h","4h","1d"]);
  await mtf.getByText("1D", { exact: true }).waitFor();
  console.log("@@WORKSTATION_MTF PASS exact five current receipt rows");
  const historical = cockpit.locator("[data-chart-historical-proof]");
  await historical.getByRole("button", { name: "Run study" }).click();
  await historical.getByText("Later cohort", { exact: true }).waitFor();
  await historical.getByText("Windows and outcomes, UTC", { exact: true }).click();
  assert.ok(await historical.locator("li").count() > 0);
  console.log("@@WORKSTATION_HISTORICAL PASS later cohort and outcomes");
  assert.doesNotMatch(await cockpit.getAttribute("data-market-state") ?? "", /SETUP/);
  await cockpit.scrollIntoViewIfNeeded();
  await page.screenshot({ path: output + "decision-cockpit-desktop-fixture.png" });
  await cockpit.locator(":scope > details > summary").click();
  await toggleTools(page);
  assert.equal(await page.locator("[data-v60-mode-menu]").isVisible(), false);
  await page.locator(".veto-chart-studies > summary").first().click();
  const ind = page.locator(".veto-chart-studies").first();
  await ind.getByRole("spinbutton").fill("9");
  await ind.getByRole("button", { name: /Add|Добавить/ }).click();
  await page
    .locator('[data-chart-study="ema"][data-study-period="9"] path[d^="M"]')
    .waitFor();
  await page
    .getByLabel(/More drawing tools|Другие инструменты рисования/)
    .selectOption("rectangle");
  let box = await boxOf(page);
  await page.mouse.click(box.x + box.width * 0.28, box.y + box.height * 0.38);
  await page.mouse.click(box.x + box.width * 0.56, box.y + box.height * 0.56);
  const drawn = page.locator('[data-manual-line="rectangle"]');
  await drawn.waitFor();
  assert.equal(await drawn.locator("[data-manual-visible-line]").count(), 4);
  const undo = page.getByRole("button", { name: "Undo", exact: true }).first();
  const redo = page.getByRole("button", { name: "Redo", exact: true }).first();
  await undo.click();
  await drawn.waitFor({ state: "detached" });
  await redo.click();
  await drawn.waitFor();
  await page.waitForFunction(() =>
    JSON.parse(
      localStorage.getItem("veto-charts-user-drawings-v10") ?? "[]",
    ).some((x) => x.symbol === "HYPE" && x.kind === "rectangle"),
  );
  await page.reload({ waitUntil: "load" });
  await drawn.waitFor();
  await page
    .locator('[data-chart-study="ema"][data-study-period="9"]')
    .waitFor();
  await toggleTools(page);
  const layout = page.locator("[data-chart-workspace-layout]");
  console.log("@@WORKSTATION_DRAWING PASS rectangle undo redo reload and persisted EMA");
  await layout.selectOption("4");
  const panes = page.locator("[data-chart-comparison-pane]");
  await panes.nth(2).locator("svg[data-comparison-close]").waitFor();
  assert.equal(await panes.count(), 3);
  const marketControl=panes.first().getByRole("combobox",{name:"Comparison market",exact:true});
  await marketControl.selectOption("ETH");
  assert.equal(await marketControl.inputValue(),"ETH");
  await panes.first().getByText(/ETH · Closed candles/).waitFor();
  console.log("@@WORKSTATION_COMPARISON_MARKET PASS ETH closed candles");
  await panes.first().getByLabel("Comparison interval").selectOption("1h");
  const firstCompare = panes.first().locator("svg[data-comparison-close]");
  await firstCompare.waitFor();
  assert.equal(await firstCompare.getAttribute("data-comparison-price-axis"), "true");
  assert.equal(await firstCompare.locator(".vc-chart-comparison-axis text").count(), 2);
  await panes.first().getByLabel("Pane study").selectOption("ema20");
  await panes.first().locator('[data-comparison-study="ema20"]').waitFor();
  assert.equal(await panes.nth(1).locator("[data-comparison-study]").count(), 0);
  await panes.first().getByRole("button", {name:"Comparison zoom"}).click();
  const newest = await firstCompare.getAttribute("data-comparison-close");
  await panes.first().getByRole("button", {name:"Earlier",exact:true}).click();
  const earlier = await firstCompare.getAttribute("data-comparison-close");
  assert.ok(Number(earlier) < Number(newest));
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("veto-charts-comparison-workspace-v1")).layouts[4][0].study === "ema20");
  await panes.first().getByRole("button", {name:"Latest",exact:true}).click();
  await panes.first().getByRole("button", {name:"Go to candle"}).click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("veto-charts-comparison-workspace-v1")).layouts[4][0].market === "ETH");
  await page.screenshot({ path: output + "workstation-comparison.png", timeout: 10000 });
  await page.locator("[data-close-comparison]").click();
  assert.equal(await panes.count(), 0, "Close must restore the primary chart");
  const compareToggle = page.locator("[data-comparison-toggle]");
  assert.equal(await compareToggle.getAttribute("aria-pressed"), "false");
  await compareToggle.click();
  await page.locator('.vc-chart-comparison-grid[data-chart-workspace-size="2"]').waitFor();
  assert.equal(await compareToggle.getAttribute("aria-pressed"), "true");
  await compareToggle.click();
  await page.locator(".vc-chart-comparison-grid").waitFor({ state: "detached" });
  assert.equal(await compareToggle.getAttribute("aria-pressed"), "false");
  await canvas(page).press("Home");
  const svgDownload = page.waitForEvent("download");
  await page.locator("[data-chart-export]").getByRole("button", {name:"SVG"}).click();
  assert.match((await svgDownload).suggestedFilename(), /veto-HYPE-4h\.svg$/);
  const pngDownload = page.waitForEvent("download");
  await page.locator("[data-chart-export]").getByRole("button", {name:"PNG"}).click();
  assert.match((await pngDownload).suggestedFilename(), /veto-HYPE-4h\.png$/);
  await page.locator(".veto-chart-studies > summary").first().click();
  await page.locator(".veto-chart-studies").first().locator("select").first().selectOption("rsi");
  await page.locator(".veto-chart-studies").first().getByRole("button", { name: /Add|Добавить/ }).click();
  await page.locator('[data-chart-study-pane="rsi"] path[d^="M"]').waitFor();
  const priceAlerts = page.locator("[data-chart-price-alerts]");
  if (process.env.VITE_VETO_CHARTS_WORKSTATION_CLOUD_READY === "true") {
    await priceAlerts.locator("summary").click();
    await priceAlerts.getByRole("link", {name:"Sign in to create an alert"}).waitFor();
    await priceAlerts.locator("summary").click();
  } else {
    assert.equal(await priceAlerts.count(), 0, "Disabled chart alerts must not render in the workstation");
  }
  const planner = page.locator(".veto-chart-position-plan");
  await planner.locator("summary").click();
  await planner
    .getByRole("button", { name: /Practice example|Учебный пример/ })
    .click();
  await planner.getByLabel(/Equity|Капитал/).fill("10000");
  await page.locator("[data-position-risk-preview]").waitFor();
  assert.doesNotMatch(
    await page.locator("[data-position-risk-preview]").innerText(),
    /risk limit exceeded/,
  );
  const stop = page.locator(
    '[data-chart-plan-level="stop"] line[stroke="transparent"]',
  );
  await stop.waitFor({ state: "attached" });
  await canvas(page).scrollIntoViewIfNeeded();
  const stopPoint = await stop.evaluate((line) => {
    const point = line.ownerSVGElement.createSVGPoint();
    point.x =
      (Number(line.getAttribute("x1")) + Number(line.getAttribute("x2"))) / 2;
    point.y = Number(line.getAttribute("y1"));
    const screen = point.matrixTransform(line.getScreenCTM());
    return { x: screen.x, y: screen.y };
  });
  const stopField = planner.getByLabel(/Stop ·|Стоп ·/);
  const stopBefore = await stopField.inputValue();
  await page.mouse.move(stopPoint.x, stopPoint.y);
  await page.mouse.down();
  await page.mouse.move(stopPoint.x, stopPoint.y + 22, { steps: 8 });
  await page.mouse.up();
  assert.notEqual(await stopField.inputValue(), stopBefore);
  box = await boxOf(page);
  let first = await canvas(page).getAttribute("data-bars");
  await page.mouse.move(box.x + box.width - 34, box.y + box.height * 0.45);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 34, box.y + box.height * 0.3, {
    steps: 10,
  });
  await page.mouse.up();
  await canvas(page).press("Home");
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height - 10);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.32, box.y + box.height - 10, {
    steps: 12,
  });
  await page.mouse.up();
  await waitAttribute(canvas(page), "data-bars", first);
  await canvas(page).press("Home");
  await planner.evaluate((element) =>
    element.scrollIntoView({ block: "start" }),
  );
  await page.screenshot({
    path: output + "workstation-desktop.png",
    timeout: 10000,
  });
  await page.locator(".v10-replay-toggle").click();
  const paper = page.locator("[data-chart-replay-paper]");
  await paper.locator("summary").click();
  await paper.getByLabel("Stop", { exact: true }).fill("20");
  await paper.getByLabel("Target", { exact: true }).fill("90");
  await paper.getByRole("button", {name:"Arm simulation"}).click();
  assert.equal(await paper.locator("[data-replay-trade-state]").getAttribute("data-replay-trade-state"), "WAITING");
  await page.getByRole("button", {name:"Step forward", exact:true}).click();
  await page.waitForFunction(() => document.querySelector("[data-replay-trade-state]")?.getAttribute("data-replay-trade-state") === "OPEN");
  await page.locator(".v10-replay-toggle").click();
  await paper.waitFor({state:"detached"});
  assert.deepEqual(errors, []);
  fixtureReceipt.push({
    name: "desktop interactions",
    status: "PASS",
    scenarios: [
      "EMA 9",
      "rectangle creation",
      "undo/redo",
      "HYPE reload persistence",
      "chart-level stop drag",
      "axis zoom",
      "four-chart layout and separate venue/interval",
      "PNG/SVG export",
      "RSI pane",
      "guest alert access boundary",
      "Replay Paper next-open simulation",
      "Home",
    ],
  });
  console.log("Desktop interactions passed");
  await context.close();

  const mobile = await open(390, 844, true);
  const mobileCockpit = mobile.page.locator("[data-decision-cockpit]");
  await mobileCockpit.locator(":scope > details > summary").tap();
  await mobileCockpit.getByText("Research setup · trade authorization not requested").waitFor();
  assert.equal(await mobileCockpit.getAttribute("data-trade-authorized"), "false");
  assert.equal(await mobileCockpit.locator('[data-readout-pill="wait"]').count(), 1);
  assert.equal(await mobileCockpit.locator('[data-readout-pill="long"]').count(), 1);
  assert.equal(await mobileCockpit.locator('[data-readout-pill="short"]').count(), 1);
  assert.match(await mobileCockpit.getAttribute("data-decision-phase") ?? "", /^(watch|wait|confirmed|confirming|unavailable|replay|invalidated|expired)$/);
  const mobilePhase = await mobileCockpit.getAttribute("data-decision-phase");
  if (mobilePhase === "watch" || mobilePhase === "confirming" || mobilePhase === "confirmed")
    await mobileCockpit.locator("[data-cockpit-authority-note]").waitFor();
  assert.equal(await mobileCockpit.evaluate(node => node.scrollWidth > node.clientWidth + 1), false);
  await mobile.page.screenshot({ path: output + "decision-cockpit-mobile-fixture.png" });
  await mobileCockpit.locator(":scope > details > summary").tap();
  await mobile.page.locator("[data-comparison-toggle]").tap();
  await mobile.page.locator(".vc-chart-comparison-grid").waitFor();
  assert.ok(await mobile.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    "Mobile comparison must not overflow the viewport");
  await mobile.page.locator("[data-close-comparison]").tap();
  await mobile.page.locator(".vc-chart-comparison-grid").waitFor({ state: "detached" });
  const touch = await mobile.context.newCDPSession(mobile.page);
  const mobileBox = await boxOf(mobile.page);
  const touchPoint = (x, y, id = 0) => ({
    x: Math.round(x),
    y: Math.round(y),
    id,
  });
  const x = mobileBox.x + mobileBox.width * 0.4,
    y = mobileBox.y + mobileBox.height * 0.43;
  const dispatch = (type, touchPoints) =>
    touch.send("Input.dispatchTouchEvent", { type, touchPoints });
  await dispatch("touchStart", [touchPoint(x, y)]);
  await new Promise((resolve) => setTimeout(resolve, 530));
  await dispatch("touchMove", [touchPoint(x + 15, y - 10)]);
  await dispatch("touchEnd", []);
  assert.ok(await mobile.page.locator("[data-v20-selected-candle]").count());
  const initialBars = await canvas(mobile.page).getAttribute("data-bars");
  await dispatch("touchStart", [
    touchPoint(x - 20, y),
    touchPoint(x + 20, y, 1),
  ]);
  await dispatch("touchMove", [
    touchPoint(x - 52, y),
    touchPoint(x + 52, y, 1),
  ]);
  await dispatch("touchEnd", []);
  await waitAttribute(canvas(mobile.page), "data-bars", initialBars);
  await mobile.page.evaluate(() => scrollTo(0, 0));
  await mobile.page.screenshot({
    path: output + "workstation-mobile.png",
    timeout: 10000,
  });
  await mobile.page.setViewportSize({ width: 884, height: 344 });
  await canvas(mobile.page).waitFor();
  assert.deepEqual(mobile.errors, []);
  fixtureReceipt.push({
    name: "mobile interactions",
    status: "PASS",
    scenarios: [
      "long-press crosshair",
      "touch inspection",
      "pinch zoom",
      "resize to landscape",
    ],
  });
  console.log("Mobile gestures passed");
  await mobile.context.close();
  if (process.env.VETO_OWNER_JOURNAL_QA === "1") {
    const saved = [];
    const owner = await open(390, 844, true, true, saved);
    const cockpit = owner.page.locator("[data-decision-cockpit]");
    const journal = owner.page.locator("[data-cockpit-journal]");
    await cockpit.locator(":scope > details > summary").tap();
    await cockpit.getByRole("button", { name: "Track setup", exact: true }).first().tap();
    await journal.getByRole("button", { name: "Save observation" }).tap();
    await journal.getByText("Observation saved to your account.").waitFor();
    assert.equal(saved.length, 1);
    await owner.page.reload();
    await cockpit.locator(":scope > details > summary").tap();
    await journal.getByRole("button", { name: "Open saved observations" }).tap();
    await journal.getByRole("button", { name: "Restore", exact: true }).tap();
    await cockpit.getByText("Observation started").waitFor();
    await journal.getByRole("button", { name: /Remove observation/ }).tap();
    await journal.getByText("Observation removed.").waitFor();
    assert.equal(saved.length, 0);
    assert.deepEqual(owner.errors, []);
    await owner.context.close();
    fixtureReceipt.push({ name: "owner journal REST fixture: save, reload, restore, remove", status: "PASS" });
    console.log("Owner journal browser passed");
  }
  if (process.env.VETO_PROFESSIONAL_QA === "1") {
    const candidate = await open(1440,960,false,true,null,"?professional=1");
    const page = candidate.page;
    const root = page.locator('[data-professional-preview="true"]');
    const splitter = root.locator(".vcp-dock-divider");
    const inspector = root.locator(".v10-panel");
    await splitter.waitFor();
    assert.equal(await root.getAttribute("data-vcp-dock-space"),"rail");
    const before = await inspector.boundingBox();
    assert.ok(before);
    const bars = await canvas(page).getAttribute("data-bars");
    const end = await canvas(page).getAttribute("data-end");
    await splitter.focus();
    await page.keyboard.press("ArrowLeft");
    await page.waitForFunction(w => document.querySelector(".v10-panel")?.getBoundingClientRect().width > w,before.width);
    assert.equal(await canvas(page).getAttribute("data-bars"),bars);
    assert.equal(await canvas(page).getAttribute("data-end"),end);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
    const modes = root.locator("[data-vcp-mode-switch]");
    assert.equal(await modes.getByRole("button").count(),3);
    for (const choice of ["clean","smart","pro","smart"]) {
      const button = modes.locator('[data-vcp-mode="'+choice+'"]');
      await button.click();
      assert.equal(await button.getAttribute("aria-pressed"),"true");
      assert.equal(await root.getAttribute("data-v60-display-mode"),choice);
      assert.equal(await canvas(page).getAttribute("data-bars"),bars);
      assert.equal(await canvas(page).getAttribute("data-end"),end);
    }
    await page.getByRole("button",{name:"Tools and indicators",exact:true}).click();
    assert.equal(await root.locator(".v10-modes").count(),0,"No duplicate advanced mode selector");
    await page.getByRole("button",{name:"Tools and indicators",exact:true}).click();
    const cockpit = root.locator("[data-decision-cockpit]");
    assert.equal(await cockpit.getAttribute("data-trade-authorized"),"false");
    const summary = cockpit.locator(":scope > details > summary");
    await summary.click();
    const showCondition = cockpit.getByRole("button",{name:"Show on chart",exact:true});
    if (await showCondition.count()) {
      await showCondition.first().click();
      const scenario = root.locator("[data-v97-scenario-focus]");
      await scenario.waitFor();
      assert.equal(await scenario.getAttribute("data-v100-density"),"compact");
      await scenario.getByRole("button",{name:"Expand scenario details",exact:true}).click();
      assert.equal(await scenario.getAttribute("data-v100-density"),"full");
      await scenario.getByRole("button",{name:"Collapse to compact view",exact:true}).click();
      assert.equal(await scenario.getAttribute("data-v100-density"),"compact");
      assert.equal(await cockpit.getAttribute("data-trade-authorized"),"false");
      await scenario.getByRole("button",{name:"Dismiss chart condition",exact:true}).click();
      assert.equal(await scenario.count(),0);
      fixtureReceipt.push({name:"professional scenario disclosure and authority guard",status:"PASS"});
    } else {
      fixtureReceipt.push({name:"professional scenario disclosure",status:"NOT EXERCISED",reason:"Fixture produced no scenario controls"});
    }
    await summary.click();
    const tabs = inspector.getByRole("tab");
    assert.ok(await tabs.count()>=5);
    for (const tab of await tabs.all()) {
      await tab.click();
      assert.equal(await tab.getAttribute("aria-selected"),"true");
    }
    await tabs.first().click();
    await page.screenshot({path:output+"professional-desktop.png"});
    await page.setViewportSize({width:820,height:900});
    await page.waitForFunction(() => document.querySelector("[data-professional-preview]")?.getAttribute("data-vcp-dock-space") === "mobile");
    assert.equal(await splitter.count(),0);
    assert.equal(await root.locator(".v10-work-area").getAttribute("data-vcp-docked"),null);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
    await page.screenshot({path:output+"professional-fold-unfolded.png"});
    await page.setViewportSize({width:390,height:844});
    assert.equal(await splitter.isVisible(),false);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
    assert.deepEqual(candidate.errors,[]);
    for (const width of [390,320]) {
      await page.setViewportSize({width,height:844});
      for (const button of await modes.getByRole("button").all()) {
        const bounds = await button.boundingBox();
        assert.ok(bounds && bounds.height>=44 && bounds.x>=0 && bounds.x+bounds.width<=width+1);
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    }
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:output+"professional-mobile.png"});
    await page.setViewportSize({width:1440,height:960});
    await splitter.waitFor();
    assert.equal(await root.getAttribute("data-vcp-dock-space"),"rail");
    assert.equal(await root.locator(".v10-work-area").getAttribute("data-vcp-docked"),"true");
    await candidate.context.close();
    fixtureReceipt.push({name:"professional layout candidate — dock keyboard resize and mobile fallback",status:"PASS"});
  }
  if (process.env.VETO_NATIVE_TERMINAL_QA === "1") {
    const candidate=await open(1440,960,false,true,null,"?professional=1&nativeCanvas=1&nativeInteraction=1");
    const page=candidate.page;
    const root=page.locator('[data-vcp-native-preview="ready"][data-vcp-native-interactive="true"]');
    await root.waitFor();
    const native=root.locator(".vcp-native-follower");
    const verifyShared=()=>page.waitForFunction(()=>{
      const original=document.querySelector('[data-professional-preview="true"] svg[data-bars]');
      const native=document.querySelector('[data-vcp-native-preview="ready"] .vcp-native-follower');
      return original&&native&&original.getAttribute("data-bars")===native.getAttribute("data-engine-observed-count")&&
        original.getAttribute("data-end")===native.getAttribute("data-engine-observed-end");
    });
    await verifyShared();
    const before=Number(await canvas(page).getAttribute("data-bars"));
    await root.locator('[data-vcp-native-action="in"]').click();
    await page.waitForFunction(previous=>Number(document.querySelector('[data-professional-preview="true"] svg[data-bars]')?.getAttribute("data-bars"))<previous,before);
    await verifyShared();
    const zoomed=Number(await native.getAttribute("data-engine-observed-count"));
    await root.locator('[data-vcp-native-action="out"]').click();
    await page.waitForFunction(previous=>Number(document.querySelector('[data-vcp-native-preview="ready"] .vcp-native-follower')?.getAttribute("data-engine-observed-count"))>previous,zoomed);
    await verifyShared();
    await root.locator('[data-vcp-native-action="reset"]').click();
    await verifyShared();
    await page.waitForFunction(()=>document.querySelector('[data-vcp-native-preview="ready"] .vcp-native-follower')?.getAttribute("data-engine-observed-count")==="120");
    // The native renderer must retain actual candle Canvas identity on layer changes.
    const originalPlot=await native.locator('canvas[style*="z-index: 2"]').first().elementHandle();
    assert.ok(originalPlot);
    for(const mode of ["clean","smart","pro"]){
      await page.locator('[data-vcp-mode="'+mode+'"]').click();
      await page.waitForFunction(mode=>document.querySelector('[data-vcp-mode="'+mode+'"]')?.getAttribute("aria-pressed")==="true",mode);
      await verifyShared();
      await page.waitForFunction(()=>document.querySelector(".vcp-native-follower")?.hasAttribute("data-engine-evidence-objects"));
      assert.equal(await originalPlot.evaluate(node=>node.isConnected&&node===document.querySelector('.vcp-native-follower canvas[style*="z-index: 2"]')),true);
      if(mode==="clean")assert.equal(await native.getAttribute("data-engine-evidence-objects"),"0");
    }
    await originalPlot.dispose();
    // Exercise real browser input rather than dispatching synthetic click sequences.
    const tools=page.getByRole("button",{name:"Tools and indicators",exact:true});
    await tools.click();
    const selector=page.locator("select.veto-chart-drawing-kind");
    await selector.selectOption("rectangle");
    const pricePlot=native.locator('canvas[style*="z-index: 2"]').first();
    await pricePlot.scrollIntoViewIfNeeded();
    await pricePlot.click({position:{x:Math.round((await pricePlot.boundingBox()).width*.35),y:Math.round((await pricePlot.boundingBox()).height*.35)}});
    await root.locator('[data-vcp-native-draft="second"]').waitFor();
    const plotBox=await pricePlot.boundingBox();
    assert.ok(plotBox);
    await pricePlot.click({position:{x:Math.round(plotBox.width*.70),y:Math.round(plotBox.height*.62)}});
    await page.waitForFunction(()=>document.querySelector(".vcp-native-follower")?.getAttribute("data-engine-manual-count")==="1");
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("veto-charts-user-drawings-v10")||"[]"));
    assert.equal(saved.length,1);
    assert.equal(saved[0].kind,"rectangle");
    assert.equal(saved[0].points.length,2);
    assert.notEqual(saved[0].points[0].time,saved[0].points[1].time);
    await page.getByRole("button",{name:"Undo",exact:true}).first().click();
    await page.waitForFunction(()=>document.querySelector(".vcp-native-follower")?.getAttribute("data-engine-manual-count")==="0");
    await page.getByRole("button",{name:"Redo",exact:true}).first().click();
    await page.waitForFunction(()=>document.querySelector(".vcp-native-follower")?.getAttribute("data-engine-manual-count")==="1");
    await page.getByRole("button",{name:"Undo",exact:true}).first().click();
    await page.waitForFunction(()=>document.querySelector(".vcp-native-follower")?.getAttribute("data-engine-manual-count")==="0");
    await verifyShared();
    // Practice plan only: no orders or exchange write actions.
    const planner=page.locator("summary").filter({hasText:/^Position planner$/});
    await planner.click();
    const plannerPanel=planner.locator("..");
    await plannerPanel.getByRole("button",{name:/Practice example/}).click();
    await page.waitForFunction(()=>document.querySelector(".vcp-native-follower")?.getAttribute("data-engine-plan-levels")==="3");
    const priceFields=plannerPanel.locator('input[type="number"]');
    const entry=priceFields.nth(0);
    const handle=native.locator('[data-native-plan-level="entry"]');
    await handle.scrollIntoViewIfNeeded();
    const initialEntry=await entry.inputValue();
    const initialStop=await priceFields.nth(1).inputValue();
    const initialTarget=await priceFields.nth(2).inputValue();
    await handle.click();
    assert.equal(await entry.inputValue(),initialEntry,"a click must not edit the plan");
    const h=await handle.boundingBox();
    assert.ok(h);
    const x=h.x+h.width/2,y=h.y+h.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x,y-16,{steps:5});
    await page.mouse.up();
    await page.waitForFunction(({before})=>{
      const panel=[...document.querySelectorAll("summary")].find(s=>s.textContent.trim()==="Position planner")?.parentElement;
      const value=panel?.querySelector('input[type="number"]')?.value;
      return !!value&&value!==before&&Number.isFinite(Number(value))&&Number(value)>0;
    },{before:initialEntry});
    assert.equal(await priceFields.nth(1).inputValue(),initialStop);
    assert.equal(await priceFields.nth(2).inputValue(),initialTarget);
    await verifyShared();
    await page.setViewportSize({width:390,height:844});
    await verifyShared();
    for(const button of await root.locator('[data-vcp-native-action]').all()){
      const bounds=await button.boundingBox();
      assert.ok(bounds&&bounds.width>=44&&bounds.height>=44&&bounds.x>=0&&bounds.x+bounds.width<=391);
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(candidate.errors,[]);
    await page.screenshot({path:output+"professional-native-interactive-mobile.png"});
    await candidate.context.close();
    fixtureReceipt.push({name:"native terminal candidate — shared zoom, reset and responsive controls",status:"PASS"});
  }
  // Optional focused regression of the new comparison workspace. Fixture evidence only.
  if (process.env.VETO_MULTI_CHART_QA === "1") {
    const candidate=await open(1440,900,false,true,null,"?professional=1");
    const {page}=candidate;
    await page.locator("[data-comparison-toggle]").click();
    await page.locator('[data-comparison-layout="4"]').click();
    const panes=page.locator("[data-chart-comparison-pane]");
    assert.equal(await panes.count(),3);
    const align=page.locator("[data-comparison-align-interval]");
    if(await align.isEnabled())await align.click();
    await page.waitForFunction(()=>[...document.querySelectorAll("[data-comparison-source-kind]")].length===3&&
      [...document.querySelectorAll("[data-comparison-source-kind]")].every(n=>n.getAttribute("data-comparison-source-kind")==="PRIMARY"));
    for(const pane of [panes.nth(0),panes.nth(1)])await pane.getByLabel("Market",{exact:true}).selectOption("ETH");
    await page.waitForFunction(()=>[...document.querySelectorAll("[data-comparison-source-kind]")].map(n=>n.getAttribute("data-comparison-source-kind")).join(",")==="FETCH,SHARED,PRIMARY");
    await panes.first().locator('[data-comparison-relative="observed"]').waitFor();
    const svg=panes.first().locator("svg[data-comparison-close]");
    await svg.focus();
    await svg.press("Home");
    assert.ok(await svg.getAttribute("data-comparison-cursor"));
    await svg.press("Escape");
    assert.equal(await svg.getAttribute("data-comparison-cursor"),null);
    for(const width of [320,360,375,390,430,600,700,820,1024,1440]){
      await page.setViewportSize({width,height:width<=700?844:900});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), "Multi-chart overflow at "+width);
      assert.equal(await panes.count(),3);
      assert.ok(await page.evaluate(()=>[...document.querySelectorAll(".vc-chart-comparison-pane,.vc-comparison-align")].every(n=>n.scrollWidth<=n.clientWidth+2)), "Pane overflow at "+width);
    }
    assert.deepEqual(candidate.errors,[]);
    await candidate.context.close();
    fixtureReceipt.push({name:"professional multi-chart source ownership, keyboard and ten viewport widths",status:"PASS"});
  }
  if (process.env.VETO_REAL_MARKET_QA === "1") {
    const market = await open(1440, 960, false, false);
    await market.page
      .locator('[data-v137-source="READY"]')
      .waitFor({ state: "attached", timeout: 12000 });
    await market.page
      .locator('[data-open-candle="snapshot"]')
      .waitFor({ state: "attached", timeout: 15000 });
    const observation = await market.page.evaluate(() => ({
      closedAt: Number(
        document.querySelector("svg[data-bars]")?.getAttribute("data-end"),
      ),
      openAt: Number(
        document
          .querySelector("[data-open-candle]")
          ?.getAttribute("data-open-time"),
      ),
      price: Number(
        document
          .querySelector("[data-open-candle]")
          ?.getAttribute("data-close"),
      ),
      source: document
        .querySelector("[data-open-candle]")
        ?.getAttribute("data-open-candle"),
    }));
    assert.ok(observation.closedAt > 0);
    assert.equal(observation.openAt, observation.closedAt + 1);
    assert.equal(observation.source, "snapshot");
    fixtureReceipt.push({
      name: "real Hyperliquid REST data in review app",
      status: "PASS",
      ...observation,
    });
    console.log(JSON.stringify(observation));
    await market.page.screenshot({
      path: output + "workstation-hyperliquid-rest.png",
    });
    await market.context.close();
  }
  }
} finally {
  await writeFile(
    output + "workstation-browser.json",
    JSON.stringify(fixtureReceipt, null, 2),
  );
  await Promise.allSettled(browsers.map((browser) => browser.close()));
}
if (fixtureReceipt.some((item) => item.status === "FAIL")) process.exitCode = 1;
