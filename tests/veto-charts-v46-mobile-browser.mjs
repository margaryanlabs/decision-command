import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

// Only fixture-backed QA: no synthetic market success and no external trading.
const root = fileURLToPath(new URL("../", import.meta.url));
const req = JSON.parse(readFileSync(root + "tests/fixtures/charts-hyperliquid-request.json", "utf8"));
const btc = readFileSync(root + "tests/fixtures/charts-hyperliquid-btc-4h.json", "utf8");
const url = "http://127.0.0.1:4336";
const server = spawn(process.execPath, [root + "node_modules/vite/bin/vite.js", "preview",
  "--config", "review/charts/vite.config.ts", "--host", "127.0.0.1",
  "--port", "4336", "--strictPort"], {
  cwd: root, stdio: ["ignore", "pipe", "pipe"],
});
const errors = [];
server.stderr.on("data", value => errors.push(String(value)));
let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 90; attempt++) {
    try { ready = (await fetch(url)).ok; } catch { /* startup */ }
    if (ready) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(ready, "V46 QA requires a real built review bundle: " + errors.join(""));
  browser = await chromium.launch({
    executablePath: process.env.VETO_CHROMIUM_EXECUTABLE || undefined,
    headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  for (const width of [390, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 920 }, isMobile: width < 700,
      hasTouch: width < 700, reducedMotion: "reduce",
    });
    await context.addInitScript(capture => {
      Date.now = () => capture;
      localStorage.setItem("veto-locale", "ru");
      localStorage.setItem("veto-terminal-v19-theme", "dark");
      localStorage.setItem("veto-charts-workspace-v10", JSON.stringify({
        symbol: "BTC", interval: "4h", views: {
          "BTC:4h": {mode:"intelligence",layers:["levels","structure"],
            viewport:{count:84,endTime:null,futureBars:18},selectedId:null},
        },
      }));
    }, req.req.endTime);
    let marketRequests = 0;
    await context.route("https://api.hyperliquid.xyz/info", route => {
      const body = route.request().postDataJSON();
      if (body?.type === "meta") return route.fulfill({contentType:"application/json",
        body:JSON.stringify({universe:["BTC","ETH","SOL"].map(name=>({name}))})});
      if (body?.type === "spotMeta") return route.fulfill({contentType:"application/json",
        body:JSON.stringify({tokens:[],universe:[]})});
      if (body?.type === "candleSnapshot" && body.req.coin === "BTC" &&
          body.req.interval === "4h") {
        marketRequests++;
        return route.fulfill({contentType:"application/json",body:btc});
      }
      return route.fulfill({status:503,body:"Not in pinned fixture"});
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", e => pageErrors.push(e.message));
    await page.goto(url+"/veto-charts/");
    await page.locator('[data-v27-source-state="ready"]').waitFor({timeout:12000});
    const workspace = page.locator(".v10-workspace");
    assert.equal(await workspace.getAttribute("data-mobile-ux-version"), "v46");
    const plottedBars = await page.locator(".v10-chart").getAttribute("data-bars");
    assert.ok(Number(plottedBars) > 0);
    assert.ok(marketRequests > 0, "Real recorded candle source is required");

    // Theme switches styling, not historical evidence or market state.
    const toggle = page.locator("[data-v43-theme-toggle]");
    await toggle.click();
    assert.equal(await workspace.getAttribute("data-theme"), "light");
    assert.equal(await page.locator(".v10-chart").getAttribute("data-bars"), plottedBars);
    await toggle.click();
    assert.equal(await workspace.getAttribute("data-theme"), "dark");

    const trigger = page.locator(".v17-lens-trigger");
    await trigger.click();
    const lens = page.locator(".v17-lens-explanation");
    await lens.waitFor({state:"visible"});
    assert.equal(await workspace.locator("[data-veto-lens]").getAttribute("data-v46-lens-state"),
      "open");
    if (width < 700) {
      assert.equal(await lens.evaluate(e=>getComputedStyle(e).position), "fixed");
      const rect = await lens.boundingBox();
      assert.ok(rect && rect.x >= 0 && rect.x+rect.width <= width+2,
        "Proof card must fit inside narrow mobile viewport");
      assert.ok(rect.y > 330 && rect.y+rect.height < 870,
        "Proof card belongs above the bottom dock, not on top of candles");
    } else {
      assert.notEqual(await lens.evaluate(e=>getComputedStyle(e).position), "fixed");
    }
    await lens.getByRole("button", {name:/Закрыть объяснение/}).click();

    if (width < 700) {
      const dock = page.locator(".v10-mobile-dock");
      await dock.getByRole("button",{name:"Сценарии"}).click();
      const panel = page.locator(".v10-panel.is-open");
      await panel.waitFor();
      assert.equal(await panel.getAttribute("data-v46-tab"), "scenarios");
      const tabs = panel.locator(".v10-tabs");
      const tabMetrics = await tabs.evaluate(el=>({
        scroll:el.scrollWidth,client:el.clientWidth,
        overflow:getComputedStyle(el).overflowX,
        minHeight:el.querySelector("button")?.getBoundingClientRect().height,
      }));
      assert.equal(tabMetrics.overflow,"auto");
      assert.ok(tabMetrics.scroll > tabMetrics.client,
        "Mobile tab strip must be horizontally swipeable rather than shrink text");
      assert.ok(tabMetrics.minHeight>=40,"Tab buttons should be finger-friendly");

      const grow = panel.locator(".v46-sheet-resize");
      assert.equal(await grow.getAttribute("aria-pressed"),"false");
      const half = await panel.boundingBox();
      await grow.click();
      assert.equal(await grow.getAttribute("aria-pressed"),"true");
      const full = await panel.boundingBox();
      assert.ok(full && half && full.height > half.height + 80,
        "Expand must visibly increase panel content area");
      await grow.click();
      assert.equal(await grow.getAttribute("aria-pressed"),"false");

      await panel.getByRole("tab",{name:"Доказательства"}).click();
      assert.equal(await panel.getAttribute("data-v46-tab"),"evidence");
      await panel.locator(".v10-panel-close").click();
      await dock.getByRole("button",{name:"Ask VETO"}).click();
      await page.locator('.v10-panel[data-v46-tab="ask"].is-open').waitFor();
      const input = page.getByRole("textbox",{name:"Вопрос о графике"});
      assert.ok(Number.parseFloat(await input.evaluate(e=>getComputedStyle(e).fontSize)) >= 16);
      await input.fill("Почему здесь линия?");
      assert.equal(await input.inputValue(),"Почему здесь линия?");
      // Typing a question does not automatically place orders or send an AI request.
      assert.equal(await page.locator(".v10-transcript article").count(),0);
      await panel.locator(".v10-panel-close").click();
    } else {
      assert.equal(await page.locator(".v46-sheet-resize").isVisible(),false);
    }
    assert.deepEqual(pageErrors,[],"No V46 UI React crash");
    await context.close();
    console.log("PASS V46 chart UX " + width + "px");
  }
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
