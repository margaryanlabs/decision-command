// Real React app browser QA. Market fixtures exist only in request interception.
import { spawn } from "node:child_process";
import fs from "node:fs";
import assert from "node:assert/strict";
const { chromium } = await import(process.env["PLAYWRIGHT_MODULE"] || "@playwright/test");
const dir = "docs/veto-charts-v10/screenshots";
fs.mkdirSync(dir, { recursive: true });
const port = 4192,
  origin = `http://127.0.0.1:${port}`;
const log = fs.openSync("/tmp/veto-charts-browser-server.log", "w");
const server = spawn(
  "node",
  ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", String(port)],
  { stdio: ["ignore", log, log] },
);
let browser;
const checks = [];
const errors = [];
const check = (name) => {
  checks.push(name);
  console.log("PASS", name);
};
const options = { headless: true };
if (process.env["CHROMIUM_EXECUTABLE"]) {
  options.executablePath = process.env["CHROMIUM_EXECUTABLE"];
  options.args = [
    "--no-sandbox",
    "--no-zygote",
    "--single-process",
    "--disable-dev-shm-usage",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ];
}
function candles(interval, count = 240, age = 0) {
  const span =
    { "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000 }[interval] ||
    14400000;
  const end = Math.floor(Date.now() / span) * span - age * span;
  return Array.from({ length: count }, (_, i) => {
    const p = 60000 + i * 132 + Math.sin(i * 0.42) * 4200;
    return {
      t: end - (count - i) * span,
      T: end - (count - i - 1) * span - 1,
      o: String(p - 240),
      h: String(p + 900),
      l: String(p - 900),
      c: String(p + 180),
      v: String(200 + i),
      n: 20,
    };
  });
}
const feeds = new WeakMap();
async function setup(page, kind = "ready") {
  feeds.set(page, { age: kind === "stale" ? 8 : 0 });
  await page.addInitScript(() => localStorage.setItem("veto-locale", "ru"));
  await page.route("https://api.hyperliquid.xyz/info", (route) => {
    if (kind === "error") return route.abort("failed");
    const req = route.request().postDataJSON();
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(
        candles(req.req?.interval, kind === "insufficient" ? 20 : 240, feeds.get(page).age),
      ),
    });
  });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(origin + "/veto-charts", { waitUntil: "networkidle", timeout: 60000 });
  await page
    .locator(".v10-status")
    .filter({
      hasText:
        kind === "error"
          ? "SOURCE_ERROR"
          : kind === "stale"
            ? "STALE"
            : kind === "insufficient"
              ? "INSUFFICIENT"
              : "READY",
    })
    .waitFor({ timeout: 20000 });
  if (kind === "ready")
    await page.evaluate(() => {
      const b = document.createElement("div");
      b.dataset["qa"] = "fixture";
      b.textContent = "QA FIXTURE · NOT MARKET DATA";
      b.style.cssText =
        "position:fixed;right:8px;bottom:3px;font:9px monospace;z-index:99999;padding:3px 6px;background:#30291b;color:#efcd91;pointer-events:none";
      document.body.append(b);
    });
}
async function focusSelect(locator) {
  await locator.focus();
  await locator.press("Enter");
}
try {
  for (let i = 0; i < 150; i++) {
    try {
      if ((await fetch(origin + "/veto-charts")).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  browser = await chromium.launch(options);
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  await setup(page);
  assert.equal(await page.locator("[data-object-id]").count(), 4);
  assert.equal(
    await page.getByRole("button", { name: "4H", exact: true }).getAttribute("aria-pressed"),
    "true",
  );
  check("BTC 4H ready, four prioritized objects");
  await page.getByRole("tab", { name: "Сценарии", exact: true }).click();
  await page
    .getByRole("button", { name: "Показать условие на графике", exact: false })
    .first()
    .click();
  assert.equal(await page.locator("[data-conditional-scenario]").count(), 1);
  await page.getByRole("button", { name: "Скрыть сценарий", exact: true }).click();
  assert.equal(await page.locator("[data-conditional-scenario]").count(), 0);
  await page.getByRole("tab", { name: "Обзор", exact: true }).click();
  check("conditional scenario visibly separate from observed prices");
  // Three same-data Hybrid architecture alternatives, implemented as temporary CSS only.
  await page.screenshot({ path: `${dir}/variant-a-persistent.png`, fullPage: true });
  for (const [name, css] of [
    [
      "b-overlay",
      ".v10-workspace{grid-template-columns:1fr}.v10-panel-host{position:absolute;right:20px;top:216px;width:360px;z-index:3;border:1px solid #303946;box-shadow:0 15px 45px #000b;max-height:720px;overflow:auto}",
    ],
    ["c-research", ".v10-workspace{grid-template-columns:minmax(0,1fr) 480px}"],
  ]) {
    const style = await page.addStyleTag({ content: css });
    await page.screenshot({ path: `${dir}/variant-${name}.png`, fullPage: true });
    await style.evaluate((e) => e.remove());
  }
  check("three VETO Hybrid layouts compared on the same React data");
  await page.getByRole("button", { name: "Clean", exact: true }).click();
  assert.equal(await page.locator("[data-object-id]").count(), 0);
  await page.getByRole("button", { name: "Forensic", exact: true }).click();
  assert.ok((await page.locator("[data-object-id]").count()) > 4);
  check("Clean and Forensic visibility modes");
  const line = page.locator('[data-object-type="TRENDLINE"]').first();
  const lineId = await line.getAttribute("data-object-id");
  await focusSelect(line);
  await page.locator(`[data-evidence-id="${lineId}"]`).waitFor();
  assert.ok((await page.locator(`[data-object-id="${lineId}"] circle`).count()) >= 2);
  check("trendline selects exact registry evidence and real anchors");
  const xBefore = await page
    .locator(`[data-object-id="${lineId}"] line`)
    .first()
    .getAttribute("x1");
  await page.getByRole("button", { name: "Увеличить масштаб", exact: true }).click();
  const xAfter = await page.locator(`[data-object-id="${lineId}"] line`).first().getAttribute("x1");
  assert.notEqual(xBefore, xAfter);
  check("zoom reprojects overlays");
  await page.locator(".v10-layer-menu summary").click();
  const fib = page.getByLabel("Fibonacci", { exact: true });
  await fib.check();
  assert.equal(await page.locator('[data-object-type="FIBONACCI"]').count(), 1);
  assert.equal(await page.getByLabel("Трендовые", { exact: true }).isChecked(), true);
  await fib.uncheck();
  assert.equal(await page.locator('[data-object-type="FIBONACCI"]').count(), 0);
  await page.locator(".v10-layer-menu summary").click();
  check("Fibonacci independent layer toggle");
  const bos = page.locator('[data-object-type="BOS"],[data-object-type="SHIFT_CANDIDATE"]').first();
  assert.ok(await bos.count());
  const bosId = await bos.getAttribute("data-object-id");
  await focusSelect(bos);
  await page.getByRole("button", { name: "Момент формирования", exact: true }).click();
  await page.locator(".v10-reconstruction").waitFor();
  await page.getByRole("button", { name: "Предыдущая свеча", exact: true }).click();
  assert.equal(await page.locator(`[data-object-id="${bosId}"]`).count(), 0);
  check("Replay before BOS formation hides future event");
  const cutoffBeforeRefresh = await page.locator(".v10-status-time").innerText();
  feeds.get(page).age = -1;
  const refreshed = page.waitForResponse("https://api.hyperliquid.xyz/info");
  await page.getByRole("button", { name: "Обновить данные", exact: true }).click();
  await refreshed;
  await page.waitForTimeout(150);
  assert.equal(await page.locator(".v10-status-time").innerText(), cutoffBeforeRefresh);
  feeds.get(page).age = 0;
  check("live refresh cannot advance frozen Replay cutoff");

  await page.getByRole("button", { name: "К последним данным", exact: true }).click();
  await page.getByRole("button", { name: "Intelligence", exact: true }).click();
  const view = await page.locator(".v10-canvas").getAttribute("data-bars");
  for (const tab of ["Обзор", "Структура", "Сценарии", "Ask VETO"])
    await page.getByRole("tab", { name: tab, exact: true }).click();
  assert.equal(await page.locator(".v10-canvas").getAttribute("data-bars"), view);
  check("tabs preserve market and viewport");
  await page.getByRole("tab", { name: "Структура", exact: true }).click();
  await page.locator(".v7-structure-line").first().click();
  await page.getByRole("button", { name: "Исследовать с VETO", exact: true }).click();
  await page.getByRole("textbox", { name: "Вопрос о графике" }).fill("Почему эта линия?");
  await page.getByRole("button", { name: "Отправить", exact: true }).click();
  assert.match(await page.locator(".v3-answer").innerText(), /TRENDLINE|Опора/);
  assert.match(await page.locator(".v3-answer").innerText(), /LLM не подключена/);
  check("Ask VETO cites selected-object evidence, explicit limited mode");
  await page.getByRole("button", { name: "Clean", exact: true }).click();
  await page.getByRole("button", { name: "Мой горизонтальный уровень", exact: true }).click();
  const box = await page.locator(".v10-chart-svg").boundingBox();
  await page.mouse.click(box.x + box.width * 0.5, box.y + 120);
  assert.equal(await page.locator("[data-manual-id]").count(), 1);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  assert.equal(await page.locator("[data-manual-id]").count(), 0);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  assert.equal(await page.locator("[data-manual-id]").count(), 1);
  await focusSelect(page.locator("[data-manual-id]").first());
  await page.locator(".v10-manual-editor input").fill("68000");
  await page.getByRole("button", { name: "Удалить", exact: true }).click();
  assert.equal(await page.locator("[data-manual-id]").count(), 0);
  check("manual draw, undo/redo, edit and delete");
  await page.getByRole("button", { name: "Моя трендовая линия", exact: true }).click();
  await page.mouse.click(box.x + box.width * 0.35, box.y + 140);
  await page.mouse.click(box.x + box.width * 0.65, box.y + 180);
  assert.equal(await page.locator("[data-manual-id]").count(), 1);
  await page.reload({ waitUntil: "networkidle" });
  await page.locator(".v10-status-ready").waitFor();
  assert.equal(await page.locator("[data-manual-id]").count(), 1);
  await focusSelect(page.locator("[data-manual-id]").first());
  assert.equal(await page.locator(".v10-manual-editor input").count(), 2);
  await page.getByRole("button", { name: "Удалить", exact: true }).click();
  check("two-anchor user drawing persists across reload");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Экспорт доказательств", exact: true }).click();
  const download = await downloading;
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const exported = JSON.parse(Buffer.concat(chunks).toString());
  assert.equal(exported.context.asset, "BTC");
  assert.equal(exported.priceType, "LAST_CLOSED_CANDLE");
  assert.equal(exported.serverSigned, false);
  check("JSON export carries the exact observed context");

  await page.getByRole("button", { name: "Intelligence", exact: true }).click();
  await page.getByRole("tab", { name: "Обзор", exact: true }).click();
  await page.screenshot({ path: `${dir}/after-desktop-1440.png`, fullPage: true });
  for (const width of [360, 390, 768, 1920]) {
    await page.setViewportSize({ width, height: width < 821 ? 844 : 1080 });
    await page.reload({ waitUntil: "networkidle" });
    await page.locator(".v10-status-ready").waitFor();
    await page.evaluate(() => {
      const b = document.createElement("div");
      b.textContent = "QA FIXTURE · NOT MARKET DATA";
      b.style.cssText =
        "position:fixed;right:8px;bottom:3px;font:9px monospace;z-index:99999;padding:3px 6px;background:#30291b;color:#efcd91;pointer-events:none";
      document.body.append(b);
    });
    const priceBounds = await page
      .locator(".v10-last-price")
      .evaluate((e) => [...e.children].every((c) => c.getBoundingClientRect().right <= innerWidth));
    assert.equal(priceBounds, true, "price metadata fits screen");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth + 1,
    );
    assert.equal(overflow, false, `overflow at ${width}`);
    await page.screenshot({ path: `${dir}/after-${width}.png`, fullPage: true });
    if (width < 821) {
      const dock = page.locator(".v10-mobile-dock");
      const prev = await page.locator(".v10-canvas").getAttribute("data-bars");
      await dock.getByRole("button", { name: "Анализ", exact: true }).click();
      await page.getByRole("tab", { name: "Структура", exact: true }).click();
      await page.locator(".v7-structure-line").first().click();
      await page.locator(".v10-evidence").waitFor();
      if (width === 390)
        await page.screenshot({ path: `${dir}/after-mobile-evidence.png`, fullPage: true });
      await dock.getByRole("button", { name: "График", exact: true }).click();
      assert.equal(await page.locator(".v10-canvas").getAttribute("data-bars"), prev);
      await dock.getByRole("button", { name: "VETO AI", exact: true }).click();
      await page.getByRole("textbox", { name: "Вопрос о графике" }).focus();
      assert.equal(await dock.isVisible(), false);
      await page.getByRole("textbox", { name: "Вопрос о графике" }).blur();
      await page.getByRole("button", { name: "Вернуться к графику", exact: true }).click();
    }
    check(
      `responsive ${width}px, no overflow${width < 821 ? ", navigation and keyboard focus" : ""}`,
    );
  }
  // Android Chrome touch emulation, real CDP touch events.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: "networkidle" });
  await page.locator(".v10-status-ready").waitFor();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
  const plot = await page.locator(".v10-chart-svg").boundingBox();
  const cx = plot.x + plot.width * 0.5,
    cy = plot.y + 100;
  const beforePinch = Number(await page.locator(".v10-canvas").getAttribute("data-bars"));
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { x: cx - 25, y: cy, id: 1 },
      { x: cx + 25, y: cy, id: 2 },
    ],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [
      { x: cx - 65, y: cy, id: 1 },
      { x: cx + 65, y: cy, id: 2 },
    ],
  });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(150);
  assert.notEqual(Number(await page.locator(".v10-canvas").getAttribute("data-bars")), beforePinch);
  check("two-finger pinch changes scale through native touch events");
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: cx - 60, y: cy + 80, id: 3 }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: cx + 40, y: cy + 80, id: 3 }],
  });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(100);
  assert.notEqual(await page.locator(".v10-canvas").getAttribute("data-end"), "latest");
  check("one-finger touch pan moves the historical viewport");

  for (const kind of ["stale", "insufficient", "error"]) {
    const p = await context.newPage();
    await setup(p, kind);
    assert.equal(await p.locator("[data-object-id]").count(), 0);
    assert.equal(
      await p.getByRole("button", { name: "Экспорт доказательств", exact: true }).isEnabled(),
      false,
    );
    await p.screenshot({ path: `${dir}/state-${kind}.png`, fullPage: true });
    await p.close();
    check(`${kind}: no invented objects or enabled evidence export`);
  }
  // Unmocked source: document the actual environment's availability, never substitute test data.
  const live = await context.newPage();
  await live.addInitScript(() => localStorage.setItem("veto-locale", "ru"));
  await live.goto(origin + "/veto-charts", { waitUntil: "networkidle", timeout: 60000 });
  await live.waitForTimeout(1500);
  const actualStatus = await live.locator(".v10-status").innerText();
  await live.screenshot({ path: `${dir}/actual-source-environment.png`, fullPage: true });
  console.log("ACTUAL SOURCE", actualStatus);
  await live.close();
  assert.deepEqual(errors, []);
  check("no uncaught browser errors");
  fs.writeFileSync(
    "docs/veto-charts-v10/browser-results.json",
    JSON.stringify(
      {
        checks,
        uncaughtErrors: errors,
        actualSourceStatus: actualStatus,
        device: "Chromium, Android-style touch emulation; not a physical Android device",
      },
      null,
      2,
    ),
  );
} finally {
  if (browser) await browser.close();
  server.kill();
}
