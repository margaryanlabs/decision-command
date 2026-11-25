import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("../", import.meta.url));
const fixture = JSON.parse(readFileSync(root + "tests/fixtures/charts-hyperliquid-request.json", "utf8"));
const btc = readFileSync(root + "tests/fixtures/charts-hyperliquid-btc-4h.json", "utf8");
const address = "http://127.0.0.1:4397";
const server = spawn(process.execPath, [root + "node_modules/vite/bin/vite.js", "preview",
  "--config", "review/charts/vite.config.ts", "--host", "127.0.0.1",
  "--port", "4397", "--strictPort"], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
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
  for (const [width,height] of [[320,740],[360,780],[375,812],[390,844],[430,920],[600,960],[700,1024],[820,1180],[882,344],[1024,768],[1280,800],[1440,900],[1920,1080],[2560,1440]]) for(const theme of ["dark","light"]) for(const lang of ["ru","en"]) {
    const context = await browser.newContext({
      viewport: { width, height }, isMobile: width < 700,
      hasTouch: width < 700, reducedMotion: "reduce",
    });
    await context.addInitScript(({clock,lang,theme}) => {
      Date.now = () => clock;
      localStorage.setItem("veto-locale", lang);
      localStorage.setItem("veto-terminal-v19-theme", theme);
      localStorage.setItem("veto-charts-workspace-v10", JSON.stringify({
        symbol: "BTC", interval: "4h", views: { "BTC:4h": {
          mode: "forensic",
          layers: ["levels", "ema", "fibonacci", "pivots", "trendlines", "structure"],
          viewport: { count: 48, endTime: null, futureBars: 8 }, selectedId: null,
        } },
      }));
    }, {clock:fixture.req.endTime,lang,theme});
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
    await context.route("**/*",route=>{
      const req=route.request();
      return req.method()==="GET"||req.method()==="HEAD"||req.url()==="https://api.hyperliquid.xyz/info"?route.fallback():route.abort("blockedbyclient");
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));
    await page.goto(address + "/?lang="+lang);
    await page.locator('[data-v27-source-state="ready"]').waitFor({ timeout: 14000 });
    const chart = page.locator(".v10-chart");
    // Recorded provider candles only; this test is not a live source probe.
    const originalBars=await chart.getAttribute("data-bars");
    const originalOHLC=await page.locator(".v10-ohlcv").first().innerText();
    const display=page.locator(".v10-canvas .vcp-display-controls").first();
    const type=display.locator("select").nth(0),scale=display.locator("select").nth(1);
    for(const plot of ["bars","line","area","heikin-ashi","candles"]){
      await type.selectOption(plot);
      await chart.locator('[data-chart-plot-type="'+plot+'"]').waitFor({state:"attached"});
      assert.equal(await chart.getAttribute("data-bars"),originalBars);
      assert.equal(await page.locator(".v10-ohlcv").first().innerText(),originalOHLC);
    }
    for(const mode of ["log","percent","linear"]){
      await scale.selectOption(mode);
      assert.equal(await chart.getAttribute("data-bars"),originalBars);
      assert.equal(await page.locator(".v10-ohlcv").first().innerText(),originalOHLC);
      const invalid=await chart.locator("path").evaluateAll(nodes=>nodes.some(n=>/NaN|Infinity/.test(n.getAttribute("d")??"")));
      assert.equal(invalid,false,"invalid SVG geometry "+mode);
    }
    await page.locator(".vcp-guide-trigger").click();
    const guide=page.locator(".vcp-guide-panel");
    await guide.waitFor({state:"visible"});
    await guide.locator(".vcp-guide-locate").click();
    await guide.waitFor({state:"hidden"});
    assert.equal(await page.locator("[data-v43-market-picker] > summary").evaluate(n=>document.activeElement===n),true);
    const focus=page.locator(".vcp-market-focus-toggle");
    await focus.click();
    await page.locator(".v10-workspace.is-focused").waitFor();
    await focus.click();
    await page.locator(".v10-workspace.is-focused").waitFor({state:"detached"});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,"horizontal overflow");
    assert.deepEqual(pageErrors,[]);
    console.log("PASS chart professional recorded-fixture QA "+width+"×"+height+" "+theme+" "+lang);
    await context.close();
  }
} finally { await browser?.close(); server.kill("SIGTERM"); }
