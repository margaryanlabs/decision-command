import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

// An isolated smoke test for the VITE review artifact itself, NOT the VETO
// production app or a prebuilt screenshot. No Railway, Supabase or credentials.
// First run: npm run build:charts-render; npx playwright install chromium
const root = fileURLToPath(new URL("../", import.meta.url));
const fixture = fileURLToPath(new URL("./fixtures/charts-hyperliquid-btc-4h.json", import.meta.url));
const raw = JSON.parse(readFileSync(fixture, "utf8"));
const capturedAt = JSON.parse(
  readFileSync(new URL("./fixtures/charts-hyperliquid-request.json", import.meta.url), "utf8"),
).req.endTime;
const host = "http://127.0.0.1:4321";
let server = null;
let browser = null;
const serverOutput = [];
const pages = [];
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let executed = 0;
// This is a directly invoked Playwright script, like the production/browser
// suites. Await and report every check rather than deferring node:test work
// while top-level initialization owns a live preview process.
async function test(name, run) {
  await run();
  executed++;
  console.log("PASS review: " + name);
}

async function readyServer() {
  const vite = fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url));
  server = spawn(process.execPath, [
    vite, "preview", "--config", "review/charts/vite.config.ts",
    "--host", "127.0.0.1", "--port", "4321", "--strictPort",
  ], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  server.stdout.on("data", (b) => serverOutput.push(String(b)));
  server.stderr.on("data", (b) => serverOutput.push(String(b)));
  for (let attempt = 0; attempt < 50; attempt++) {
    if (server.exitCode !== null) break;
    try {
      const result = await fetch(host, { signal: AbortSignal.timeout(1000) });
      if (result.ok) return;
    } catch { /* Vite not ready yet */ }
    await pause(200);
  }
  throw new Error("V10 review preview did not start: " + serverOutput.join("").slice(-2000));
}

async function openReview(width, route = "/", feedMode = "verified") {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    isMobile: width < 700,
    hasTouch: width < 700,
    acceptDownloads: true,
  });
  pages.push(context);
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.addInitScript((now) => {
    Date.now = () => now;
    localStorage.setItem("veto-locale", "ru");
  }, capturedAt);
  await page.route("https://api.hyperliquid.xyz/info", async (request) => {
    const data = request.request().postDataJSON();
    if (data?.type !== "candleSnapshot" ||
        data?.req?.coin !== "BTC" || data?.req?.interval !== "4h")
      return request.fulfill({ status: 503, body: "Only a captured BTC/4h source is available in QA" });
    const candles = feedMode === "conflicting-duplicate"
      ? [...raw, { ...raw.at(-2), c: String(Number(raw.at(-2).c) * 1.01) }]
      : raw;
    return request.fulfill({
      contentType: "application/json",
      body: JSON.stringify(candles),
    });
  });
  await page.goto(host + route, { waitUntil: "domcontentloaded" });
  if (feedMode === "verified") {
    await page.locator(".v10-chart").waitFor({ timeout: 20_000 });
    assert.equal(await page.locator(".v10-panel .v10-status").textContent(), "READY");
  } else {
    await page.locator(".v10-integrity-banner").waitFor({ timeout: 20_000 });
    assert.equal(await page.locator(".v10-panel .v10-status").textContent(), "INSUFFICIENT");
  }
  return { context, page, pageErrors };
}

try {
  await readyServer();
  browser = await chromium.launch({
    ...(process.env.VETO_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.VETO_CHROMIUM_EXECUTABLE } : {}),
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });

  await test("live React review mounts a genuine BTC/4H chart and source logo", async () => {
    const { page, pageErrors } = await openReview(1440);
    assert.equal(Number(await page.locator(".v10-chart").getAttribute("data-end")), raw.at(-2).T,
      "the still-forming last bar is excluded");
    assert.ok(Number(await page.locator(".v10-chart").getAttribute("data-bars")) > 60);
    const logo = await page.request.get(host + "/veto-mark.svg");
    assert.equal(logo.status(), 200, "isolated VETO mark must be published");
    assert.match(await logo.text(), /<svg/);
    assert.deepEqual(pageErrors, []);
  });

  await test("isolated alias /veto-charts loads the same interactive V10 workspace", async () => {
    const { page, pageErrors } = await openReview(1440, "/veto-charts/");
    assert.ok(await page.locator(".v10-chart").isVisible());
    assert.equal(await page.locator("canvas.v10-static-screenshot").count(), 0);
    assert.deepEqual(pageErrors, []);
  });

  await test("crosshair moves preserve memoized closed-candle and volume geometry", async () => {
    const { page, pageErrors } = await openReview(1440);
    const chart = page.locator(".v10-chart");
    const before = await page.evaluate(() => {
      const candleLayer = document.querySelector('[data-candle-geometry]');
      const volumeLayer = document.querySelector('[data-volume-geometry]');
      return {
        candleCount: candleLayer?.children.length ?? 0,
        volumeCount: volumeLayer?.children.length ?? 0,
        candleFirst: candleLayer?.firstElementChild?.outerHTML,
        volumeFirst: volumeLayer?.firstElementChild?.outerHTML,
      };
    });
    assert.ok(before.candleCount >= 60);
    assert.equal(before.volumeCount, before.candleCount);
    const rect = await chart.boundingBox();
    for (const fraction of [0.2, 0.35, 0.5, 0.65, 0.8])
      await page.mouse.move(rect.x + rect.width * fraction, rect.y + 170);
    await page.waitForFunction(() =>
      document.querySelector(".v10-ohlcv")?.textContent?.includes("UTC"));
    const after = await page.evaluate(() => {
      const candleLayer = document.querySelector('[data-candle-geometry]');
      const volumeLayer = document.querySelector('[data-volume-geometry]');
      return {
        candleCount: candleLayer?.children.length ?? 0,
        volumeCount: volumeLayer?.children.length ?? 0,
        candleFirst: candleLayer?.firstElementChild?.outerHTML,
        volumeFirst: volumeLayer?.firstElementChild?.outerHTML,
      };
    });
    assert.deepEqual(after, before,
      "crosshair must not mutate observed OHLCV candle/volume geometry");
    await page.mouse.move(rect.x - 20, rect.y - 20);
    await page.waitForFunction(() =>
      document.querySelector(".v10-ohlcv > span:first-child")?.textContent === "OHLCV");
    assert.deepEqual(pageErrors, []);
  });

  await test("A/B handles drag to real candles, preview before release, and undo atomically", async () => {
    const { page, pageErrors } = await openReview(1440);
    await page.getByRole("button", { name: "Ручная трендовая", exact: true }).click();
    const chart = page.locator(".v10-chart");
    await chart.click({ position: { x: 350, y: 200 } });
    await chart.click({ position: { x: 570, y: 230 } });
    const line = chart.locator('[data-manual-line="trendline"]').first();
    assert.equal(await line.count(), 1);
    const beforeA = await line.getAttribute("data-anchor-time-a");
    const beforeB = await line.getAttribute("data-anchor-time-b");
    const firstPrice = page.getByRole("spinbutton", { name: "Цена опоры 1", exact: true });
    const initialPrice = await firstPrice.inputValue();
    assert.equal(await line.locator("[data-manual-anchor-control]").count(), 2,
      "selected manual line must expose independent A/B handles");
    const handle = line.locator('[data-manual-anchor-control="0"]');
    const rect = await handle.boundingBox();
    assert.ok(rect);
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await page.mouse.down();
    await page.mouse.move(rect.x + rect.width / 2 + 100, rect.y + rect.height / 2 - 25,
      { steps: 8 });
    assert.equal(await line.locator("[data-manual-original-line]").count(), 1,
      "the original line should remain as a ghost while moving an anchor");
    await page.mouse.up();
    await page.waitForFunction((original) =>
      document.querySelector('[data-manual-line="trendline"]')?.getAttribute("data-anchor-time-a")
        !== original, beforeA);
    const movedA = await line.getAttribute("data-anchor-time-a");
    assert.notEqual(movedA, beforeA);
    assert.equal(await line.getAttribute("data-anchor-time-b"), beforeB);
    assert.equal(await line.locator("[data-manual-original-line]").count(), 0);
    assert.equal(await line.locator("[data-manual-anchor-control]").count(), 2);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    assert.equal(await line.getAttribute("data-anchor-time-a"), beforeA,
      "the entire pointer drag must be a single undoable edit");
    assert.equal(await firstPrice.inputValue(), initialPrice,
      "Undo must also restore the visible numeric anchor editor");
    await page.getByRole("button", { name: "Redo", exact: true }).click();
    assert.equal(await line.getAttribute("data-anchor-time-a"), movedA);
    const bHandle = line.locator('[data-manual-anchor-control="1"]');
    await bHandle.focus();
    await bHandle.press("ArrowLeft");
    assert.notEqual(await line.getAttribute("data-anchor-time-b"), beforeB,
      "keyboard left must move only B exactly one observed bar");
    assert.equal(await line.getAttribute("data-anchor-time-a"), movedA);
    await page.getByRole("button", { name: "Replay", exact: true }).click();
    assert.equal(await chart.locator("[data-manual-line]").count(), 0,
      "current user annotations must never appear as historical observations");
    assert.equal(await chart.locator("[data-manual-anchor-control]").count(), 0,
      "the historical chart cannot expose edit handles for present-day drawings");
    assert.deepEqual(pageErrors, []);
  });

  await test("390px Android touch can reposition selected manual A without chart panning", async () => {
    const { page, context, pageErrors } = await openReview(390);
    await page.getByRole("button", { name: "Ручная трендовая", exact: true }).click();
    const chart = page.locator(".v10-chart");
    await chart.click({ position: { x: 100, y: 165 } });
    await chart.click({ position: { x: 215, y: 200 } });
    const line = chart.locator('[data-manual-line="trendline"]').first();
    assert.equal(await line.count(), 1);
    const before = await line.getAttribute("data-anchor-time-a");
    const chartEnd = await chart.getAttribute("data-end");
    const handle = line.locator('[data-manual-anchor-control="0"]');
    const box = await handle.boundingBox();
    assert.ok(box && box.width >= 30, "mobile anchor must have a usable touch target");
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    const cdp = await context.newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart", touchPoints: [{ x, y, id: 1 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove", touchPoints: [{ x: x + 55, y: y - 20, id: 1 }],
    });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForFunction((initial) =>
      document.querySelector('[data-manual-line="trendline"]')?.getAttribute("data-anchor-time-a")
        !== initial, before);
    assert.equal(await chart.getAttribute("data-end"), chartEnd,
      "dragging a manual anchor must not pan the market itself");
    assert.equal(await page.locator("[data-manual-anchor-control]").count(), 2);
    const originalB = await line.getAttribute("data-anchor-time-b");
    const boxB = await line.locator('[data-manual-anchor-control="1"]').boundingBox();
    assert.ok(boxB);
    const xB = boxB.x + boxB.width / 2, yB = boxB.y + boxB.height / 2;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart", touchPoints: [{ x: xB, y: yB, id: 2 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove", touchPoints: [{ x: xB - 45, y: yB - 20, id: 2 }],
    });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    assert.equal(await line.getAttribute("data-anchor-time-b"), originalB,
      "cancelled mobile touch cannot commit an anchor edit");
    assert.deepEqual(pageErrors, []);
  });

  await test("unfinished user trendline survives new genuine closed candle", async () => {
    const { page, pageErrors } = await openReview(1440);
    await page.getByRole("button", { name: "Ручная трендовая", exact: true }).click();
    const chart = page.locator(".v10-chart");
    await chart.click({ position: { x: 350, y: 180 } });
    const draft = page.locator("[data-draft-anchor]");
    assert.equal(await draft.count(), 1, "first manually selected candle remains pending");
    const firstTime = await chart.getAttribute("data-end");
    await page.evaluate((nextClose) => {
      Date.now = () => nextClose;
    }, raw.at(-1).T + 1);
    const refreshed = page.waitForResponse((response) =>
      response.url() === "https://api.hyperliquid.xyz/info" &&
      response.request().method() === "POST");
    await page.getByRole("button", { name: "Обновить источник", exact: true }).click();
    await refreshed;
    await page.waitForFunction((lastClose) =>
      Number(document.querySelector(".v10-chart")?.getAttribute("data-end")) === lastClose,
      raw.at(-1).T);
    assert.notEqual(await chart.getAttribute("data-end"), firstTime,
      "the previously forming exchange candle must now be genuinely closed");
    assert.equal(await draft.count(), 1,
      "a still-observed manual first anchor must survive new market candles");
    await chart.click({ position: { x: 480, y: 205 } });
    assert.equal(await page.locator("[data-drawing-id]").count(), 1,
      "second anchor completes the same manual trendline after source refresh");
    assert.equal(await draft.count(), 0);
    assert.deepEqual(pageErrors, []);
  });

  await test("Time Machine playback speed cycles 1x/2x/4x without jumping candles", async () => {
    const { page, pageErrors } = await openReview(1440);
    const speed = page.getByRole("button", { name: "Скорость воспроизведения", exact: true });
    assert.equal(await speed.count(), 0, "Time Machine controls start collapsed");
    await page.getByRole("button", { name: "Replay", exact: true }).click();
    assert.equal(await speed.isEnabled(), true);
    const chart = page.locator(".v10-chart");
    const before = await chart.getAttribute("data-end");
    const labels = ["1×", "2×", "4×", "1×"];
    assert.equal((await speed.innerText()).trim(), labels[0]);
    for (let i = 1; i < labels.length; i++) {
      await speed.click();
      assert.equal((await speed.innerText()).trim(), labels[i]);
      assert.equal(await chart.getAttribute("data-end"), before,
        "speed changes must not advance Replay until Play is pressed");
    }
    await speed.click(); // 2×
    await speed.click(); // 4×
    await page.getByRole("button", { name: "Play replay", exact: true }).click();
    await page.waitForFunction((timestamp) =>
      Number(document.querySelector(".v10-chart")?.getAttribute("data-end")) > Number(timestamp),
      before, { timeout: 4_000 });
    await page.getByRole("button", { name: "Pause replay", exact: true }).click();
    assert.deepEqual(pageErrors, []);
  });

  await test("frozen Replay evidence survives a source correction and live refresh", async () => {
    const { page, pageErrors } = await openReview(1440);
    await page.getByRole("button", { name: "Replay", exact: true }).click();
    const chart = page.locator(".v10-chart");
    const frozenClose = await chart.getAttribute("data-end");
    const firstExport = page.waitForEvent("download");
    await page.getByRole("button", { name: "Экспорт доказательств", exact: true }).click();
    const before = JSON.parse(readFileSync(await (await firstExport).path(), "utf8"));
    assert.equal(before.reconstruction, true);
    const corrected = raw.map((bar, index) =>
      index === 150 ? { ...bar, v: String(Number(bar.v) * 1.5) } : bar);
    await page.route("https://api.hyperliquid.xyz/info", (request) =>
      request.fulfill({
        contentType: "application/json",
        body: JSON.stringify(corrected),
      }),
    );
    const reloaded = page.waitForResponse((response) =>
      response.url() === "https://api.hyperliquid.xyz/info" &&
      response.request().method() === "POST");
    await page.getByRole("button", { name: "Обновить источник", exact: true }).click();
    await reloaded;
    // The new provider revision is live state. Replay must continue reading
    // its own immutable frozen OHLCV series and fixed capturedAt timestamp.
    const secondExport = page.waitForEvent("download");
    await page.getByRole("button", { name: "Экспорт доказательств", exact: true }).click();
    const after = JSON.parse(readFileSync(await (await secondExport).path(), "utf8"));
    assert.equal(await chart.getAttribute("data-end"), frozenClose);
    assert.equal(after.asOf, before.asOf);
    assert.deepEqual(after.candles, before.candles);
    assert.deepEqual(after.objects, before.objects);
    assert.equal(after.reconstruction, true);
    // Proof that the mocked exchange revision WAS accepted by the live feed;
    // otherwise a broken/no-op refresh could give a false-positive frozen test.
    await page.getByRole("button", { name: "К текущему срезу", exact: true }).click();
    await page.locator(".v10-chart").waitFor();
    const liveExport = page.waitForEvent("download");
    await page.getByRole("button", { name: "Экспорт доказательств", exact: true }).click();
    const live = JSON.parse(readFileSync(await (await liveExport).path(), "utf8"));
    assert.equal(live.reconstruction, false);
    assert.equal(
      live.candles.find((bar) => bar.openTime === raw[150].t)?.volume,
      Number(corrected[150].v),
      "the refreshed exchange candle must be visible only after leaving Replay",
    );
    assert.deepEqual(pageErrors, []);
  });

  await test("retrospective BOS study keeps previous export prefix clean of future event", async () => {
    const { page, pageErrors } = await openReview(1440);
    await page.getByRole("tab", { name: "Структура", exact: true }).click();
    await page.locator("[data-evidence-row=structure_event]").first().click();
    const eventId = await page.locator("[data-kind=structure_event][aria-pressed=true]")
      .getAttribute("data-object-id");
    assert.ok(eventId);
    await page.locator(".v10-structure-study-actions")
      .getByRole("button", { name: "До события", exact: true }).click();
    const study = page.locator("[data-event-study]");
    await study.waitFor();
    assert.equal(await study.getAttribute("data-event-study-phase"), "BEFORE");
    const compare = study.locator("[data-comparison=READY]");
    await compare.waitFor();
    assert.equal(await compare.evaluate((el) => el.open), false,
      "historical comparison must not cover the chart by default");
    await compare.locator("summary").click();
    assert.equal(await compare.locator("tbody tr").count(), 11);
    const first = page.waitForEvent("download");
    await page.getByRole("button", { name: "Экспорт доказательств", exact: true }).click();
    const before = JSON.parse(readFileSync(await (await first).path(), "utf8"));
    assert.equal(before.reconstruction, true);
    assert.equal(before.objects.some((item) => item.id === eventId), false,
      "the selected future event must not be in a previous-candle evidence export");

    const exported = page.waitForEvent("download");
    await compare.getByRole("button", {
      name: "Экспорт ретроспективного сравнения · JSON", exact: true,
    }).click();
    const comparison = JSON.parse(readFileSync(await (await exported).path(), "utf8"));
    assert.equal(comparison.retrospective, true);
    assert.equal(comparison.recordedForecast, false);
    assert.equal(comparison.serverSigned, false);
    assert.ok(Number.isFinite(comparison.before.volume));
    assert.ok(Number.isFinite(comparison.atConfirmation.volume));
    assert.ok(Number.isFinite(comparison.atConfirmation.relativeVolume20));
    assert.ok(comparison.eventImpulsePreAtr != null &&
      comparison.eventImpulsePreAtr >= 0);
    assert.equal(comparison.before.selectedEventObserved, false);
    assert.equal(comparison.atConfirmation.selectedEventObserved, true);
    assert.equal(comparison.before.closeTime, before.analysis.lastCloseTime);
    assert.equal(comparison.objectId, eventId);

    await study.getByRole("button", { name: "На подтверждении", exact: true }).click();
    assert.equal(await study.getAttribute("data-event-study-phase"), "AT");
    const second = page.waitForEvent("download");
    await page.getByRole("button", { name: "Экспорт доказательств", exact: true }).click();
    const after = JSON.parse(readFileSync(await (await second).path(), "utf8"));
    assert.equal(after.objects.some((item) => item.id === eventId), true);
    assert.equal(after.analysis.lastCloseTime, comparison.atConfirmation.closeTime);
    assert.equal(after.candles.length, before.candles.length + 1);
    assert.deepEqual(pageErrors, []);
  });

  await test("contested exchange price cannot be rendered as a valid chart", async () => {
    const { page, pageErrors } = await openReview(1440, "/", "conflicting-duplicate");
    assert.equal(await page.locator(".v10-integrity-banner").getAttribute("data-source-state"), "error");
    assert.match(await page.locator(".v10-integrity-banner").innerText(), /Ошибка источника/);
    assert.equal(await page.locator(".v10-feed-status").innerText().then((x) => x.includes("READY")), false);
    assert.deepEqual(pageErrors, []);
  });

  await test("390px Android-style preview avoids document horizontal overflow", async () => {
    const { page, pageErrors } = await openReview(390);
    assert.ok(await page.locator(".v10-chart").isVisible());
    const bounds = await page.evaluate(() => ({
      viewport: innerWidth,
      content: document.documentElement.scrollWidth,
    }));
    assert.ok(bounds.content <= bounds.viewport + 1, JSON.stringify(bounds));
    assert.deepEqual(pageErrors, []);
  });
  assert.equal(executed, 11, "every review workflow must actually execute");
  console.log(`PASS review: ${executed}/11 executed workflows`);
} finally {
  for (const context of pages) await context.close().catch(() => {});
  await browser?.close().catch(() => {});
  server?.kill("SIGTERM");
}
