import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("../", import.meta.url));
const fixture = JSON.parse(readFileSync(root + "tests/fixtures/charts-hyperliquid-request.json", "utf8"));
const btc = readFileSync(root + "tests/fixtures/charts-hyperliquid-btc-4h.json", "utf8");
const address = "http://127.0.0.1:4393";
const server = spawn(process.execPath, [root + "node_modules/vite/bin/vite.js", "preview",
  "--config", "review/charts/vite.config.ts", "--host", "127.0.0.1",
  "--port", "4393", "--strictPort"], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
let browser;
const errors = [];
server.stderr.on("data", chunk => errors.push(String(chunk)));
try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try { ready = (await fetch(address)).ok; } catch { /* preview starting */ }
    if (ready) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(ready, "V63 preview not ready: " + errors.join(""));
  browser = await chromium.launch({ executablePath: process.env.VETO_CHROMIUM_EXECUTABLE || undefined,
    headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  for (const width of [390, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 }, isMobile: width < 700,
      hasTouch: width < 700, reducedMotion: "reduce",
    });
    await context.addInitScript(clock => {
      Date.now = () => clock;
      localStorage.setItem("veto-locale", "ru");
      localStorage.setItem("veto-terminal-v19-theme", "dark");
      localStorage.setItem("veto-charts-workspace-v10", JSON.stringify({
        symbol: "BTC", interval: "4h", views: { "BTC:4h": {
          mode: "forensic",
          layers: ["levels", "ema", "fibonacci", "pivots", "trendlines", "structure"],
          viewport: { count: 48, endTime: null, futureBars: 8 }, selectedId: null,
        } },
      }));
    }, fixture.req.endTime);
    await context.route("https://api.hyperliquid.xyz/info", route => {
      const body = route.request().postDataJSON();
      if (body?.type === "meta") return route.fulfill({ contentType: "application/json",
        body: JSON.stringify({ universe: ["BTC", "ETH", "SOL"].map(name => ({ name })) }) });
      if (body?.type === "spotMeta") return route.fulfill({ contentType: "application/json",
        body: JSON.stringify({ tokens: [], universe: [] }) });
      if (body?.type === "allMids") return route.fulfill({ contentType: "application/json",
        body: JSON.stringify({ BTC: "2500", ETH: "1234" }) });
      if (body?.type === "candleSnapshot" && body.req.coin === "BTC" &&
          body.req.interval === "4h")
        return route.fulfill({ contentType: "application/json", body: btc });
      return route.fulfill({ status: 503, body: "No recorded provider response" });
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));
    await page.goto(address + "/veto-charts/");
    await page.locator('[data-v27-source-state="ready"]').waitFor({ timeout: 14000 });
    const chart = page.locator(".v10-chart");
    const before = await chart.boundingBox();
    if (width === 390) assert.ok(before && before.y < 350, "V63 must keep mobile first fold");
    const bars = await chart.getAttribute("data-bars");
    const close = await chart.locator("[data-v58-visible-candle-close]").getAttribute("y1");
    assert.ok(Number(bars) >= 40);

    const labels = await chart.evaluate(svg => {
      const box = node => {
        const rect = node.getBoundingClientRect();
        return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
      };
      const prices = [...svg.querySelectorAll("[data-price-label-id] rect")].map(box);
      const structures = [...svg.querySelectorAll("rect[data-structure-label]")].map(box);
      const badges = [...svg.querySelectorAll("rect[data-v13-scenario-hit]")].map(box);
      const conditionGroups = [...svg.querySelectorAll("[data-v13-scenario-condition]")];
      const preserved = conditionGroups.every(group => {
        const line = group.querySelector("line");
        return line && line.getAttribute("y1") === line.getAttribute("y2");
      });
      return { prices, structures, badges, conditionCount: conditionGroups.length, preserved };
    });
    assert.ok(labels.preserved, "all conditional source-price lines remain horizontal");
    const intersects = (a, b) =>
      a.x < b.x + b.width + 2 && b.x < a.x + a.width + 2 &&
      a.y < b.y + b.height + 2 && b.y < a.y + a.height + 2;
    for (const badge of labels.badges) {
      for (const existing of [...labels.prices, ...labels.structures])
        assert.equal(intersects(badge, existing), false,
          "V63 scenario badge must not cover observed price or structure evidence");
    }
    const states = chart.locator("[data-v63-scenario-badge]");
    assert.equal(await states.count(), labels.conditionCount,
      "every conditional line keeps explicit label/withheld state");

    const guide = page.locator("[data-v58-clarity] .v58-clarity-guide > summary");
    await guide.click();
    const text = await page.locator("[data-v58-clarity-guide]").innerText();
    assert.match(text, /Как читать VETO/);
    assert.match(text, /не подтверждённый разворот/);
    assert.match(text, /CANDLE A:B/);
    await guide.click();

    assert.equal(await chart.getAttribute("data-bars"), bars, "no source candle mutation");
    assert.equal(await chart.locator("[data-v58-visible-candle-close]").getAttribute("y1"),
      close, "closed price unchanged");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false, "no horizontal mobile overflow");
    assert.deepEqual(pageErrors, [], "V63 browser runtime without errors");
    console.log("PASS V63 " + width + "px: shared badge rails, unchanged price geometry, progressive evidence help");
    await context.close();
  }
} finally { await browser?.close(); server.kill("SIGTERM"); }
