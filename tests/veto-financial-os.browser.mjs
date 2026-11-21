import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const base = process.env.VETO_QA_BASE ?? "http://127.0.0.1:4822";
const baseline = process.env.VETO_QA_BASELINE;
const screens = process.env.VETO_QA_SCREEN_DIR;
const browser = await chromium.launch({
  executablePath: process.env.VETO_QA_CHROMIUM,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const sizes = [[320, 740], [344, 842], [360, 820], [375, 812], [390, 844], [430, 932],
  [600, 900], [700, 900], [720, 748], [748, 720], [820, 900], [1024, 768], [1440, 900]];
const now = Date.now();
const hours = { "5m": 300_000, "1h": 3_600_000, "4h": 14_400_000, "1d": 86_400_000 };
const catalog = {
  perp: { universe: [{ name: "BTC" }, { name: "ETH" }, { name: "SOL" }] },
  spot: { tokens: [{ index: 0, name: "USDC" }, { index: 150, name: "HYPE" }],
    universe: [{ index: 107, name: "HYPE/USDC", tokens: [150, 0] }] },
};
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };

// Deterministic transport responses. These exercise the UI in isolation and
// are never shipped, persisted, or represented as observed market evidence.
function candles(interval) {
  const step = hours[interval];
  if (!step) return [];
  const end = Math.floor(now / step) * step;
  return Array.from({ length: 130 }, (_, index) => {
    const t = end - (130 - index) * step;
    const p = 2000 + index / 2 + Math.cos(index / 3) * 3;
    return { t, T: t + step - 1, o: String(p), h: String(p + 12), l: String(p - 9),
      c: String(p + 2), v: "1000", n: 15 };
  });
}

async function open(origin, width, height, locale = "en", theme = "dark") {
  const context = await browser.newContext({
    viewport: { width, height }, locale: locale === "ru" ? "ru-RU" : "en-US",
    hasTouch: width < 900, reducedMotion: "reduce", isMobile: width < 600,
  });
  await context.addInitScript(({locale, theme}) => {
    localStorage.setItem("veto-locale", locale);
    localStorage.setItem("veto-intelligence-appearance", theme);
    localStorage.setItem("veto-terminal-v19-theme", theme);
    localStorage.setItem("veto-charts-workspace-v10", JSON.stringify({ symbol: "BTC", interval: "1d" }));
  }, {locale, theme});
  await context.routeWebSocket("**/*", socket => socket.close({ code: 1000, reason: "Read-only browser QA" }));
  const requests = [];
  await context.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const json = data => route.fulfill({ json: data, headers: cors });
    if (url.origin === origin) {
      if (url.pathname === "/api/eye-lite-market") {
        return json({
          source: "Hyperliquid", observedAt: now, status: "READY",
          disclosure: "mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive",
          markets: ["BTC", "ETH", "SOL"].map(symbol => ({
            symbol, markPx: 2000, change24hPct: 1, volume24hUsd: 1000, openInterestUsd: 400,
            fundingRate: 0, realizedVol24hPct: 1.1, priceObservedAt: now, volObservedAt: now,
          })),
        });
      }
      if (url.pathname === "/api/charts-paper-research") {
        return json({ observedAt: now, roundTripCostBps: 10,
          markets: ["BTC", "ETH", "SOL"].map(symbol => ({symbol, state: "PENDING", rows: []})) });
      }
      if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 503, json: {} });
      assert.equal(request.method(), "GET");
      return route.continue();
    }
    if (url.hostname === "api.hyperliquid.xyz" && url.pathname === "/info") {
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
      const requestBody = request.postDataJSON();
      if (requestBody?.type === "meta") return json(catalog.perp);
      if (requestBody?.type === "spotMeta") return json(catalog.spot);
      if (requestBody?.type === "perpDexs") return json([null]);
      if (requestBody?.type === "allMids") return json({});
      if (requestBody?.type === "candleSnapshot") {
        const {coin, interval} = requestBody.req;
        requests.push([coin, interval]);
        return json(candles(interval).map(bar => ({...bar, s: coin, i: interval})));
      }
    }
    return route.fulfill({ status: 503, headers: cors });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  return { context, page, requests, errors };
}

async function market(page, symbol, interval) {
  await page.locator("[data-v43-market-picker] summary").filter({hasText: symbol}).waitFor();
  const timeframe = page.getByRole("group", { name: /^(Timeframe|Таймфрейм)$/ });
  await timeframe.getByRole("button", { name: interval.toUpperCase(), exact: true, pressed: true }).waitFor();
}

async function checkWidth(page) {
  assert.equal(await page.evaluate(() => {
    const area = document.querySelector(".v18-market");
    const box = area?.getBoundingClientRect();
    return document.documentElement.scrollWidth <= innerWidth + 1 &&
      (!box || (box.left >= -1 && box.right <= innerWidth + 1));
  }), true);
}

try {
  if (screens) await mkdir(screens, {recursive: true});
  if (baseline) {
    const before = await open(baseline, 1440, 900);
    await before.page.goto(baseline + "/veto-charts?market=ETH&interval=4h");
    await before.page.locator('[data-v27-source-state="ready"]').waitFor();
    await before.page.locator("[data-v43-market-picker] summary").filter({hasText: "BTC"}).waitFor();
    assert.ok(!before.requests.some(([coin]) => coin === "ETH"));
    if (screens) await before.page.screenshot({path: screens + "/before-chart-link.png", animations: "disabled"});
    await before.context.close();
  }
  let combinations = 0;
  for (const [width, height] of sizes) {
    const ru = width === 344 || width === 720 || width === 1024;
    const { context, page, requests, errors } = await open(base, width, height, ru ? "ru" : "en",
      width % 3 === 0 ? "light" : "dark");
    await page.goto(base + "/veto-charts?market=ETH&interval=4h");
    await page.locator('[data-v27-source-state="ready"]').waitFor();
    await market(page, "ETH", "4h");
    assert.ok(requests.some(([coin, interval]) => coin === "ETH" && interval === "4h"));
    assert.ok(!requests.some(([coin]) => coin === "BTC"), "The linked chart must not request the restored BTC default");
    await checkWidth(page);
    if (width === 1440 && screens) {
      await page.screenshot({path: screens + "/after-chart-link.png", animations: "disabled"});
    }
    assert.deepEqual(errors, []);
    await context.close();
    combinations++;
  }

  const discovery = await open(base, 390, 844, "en", "light");
  const page = discovery.page;
  await page.goto(base + "/eye-lite");
  const briefing = page.getByRole("region", {name: "Trader event priorities"});
  await briefing.getByRole("button", {name: "ETH", exact: true}).click();
  const compare = briefing.getByRole("link", {name: "Compare in Charts"});
  assert.equal(await compare.getAttribute("href"), "/veto-charts?market=ETH&interval=1h&view=changes");
  assert.equal(await compare.evaluate(link => link.getBoundingClientRect().height >= 44), true);
  if (screens) await compare.locator("..").screenshot({path: screens + "/after-eye-context.png", animations: "disabled"});
  await compare.click();
  const delta = page.locator(".v4-decision-delta");
  await delta.waitFor();
  await market(page, "ETH", "1h");
  await delta.locator(".v4-delta-snapshots").waitFor();
  await delta.getByRole("button", {name: "12 bars"}).press("Enter");
  assert.equal(await delta.getByRole("button", {name: "12 bars"}).getAttribute("aria-pressed"), "true");
  assert.equal(await delta.getByRole("button", {name: "12 bars"})
    .evaluate(button => button.getBoundingClientRect().height >= 44), true);
  assert.equal(await delta.getByRole("button", {name: "12 bars"})
    .evaluate(button => getComputedStyle(button).color), "rgb(245, 245, 246)");
  await checkWidth(page);
  if (screens) await page.screenshot({path: screens + "/after-eye-comparison.png", animations: "disabled"});

  await page.goto(base + "/market-research");
  await page.getByRole("link", {name: "Compare current settled 5M bars · SOL"}).click();
  await delta.waitFor();
  await market(page, "SOL", "5m");

  await page.goto(base + "/veto-charts?market=%40107&interval=1h");
  await page.locator("[data-v43-market-picker] summary").filter({hasText: "HYPE"}).waitFor();
  await market(page, "HYPE", "1h");
  assert.ok(discovery.requests.some(([coin]) => coin === "@107"));

  await page.goto(base + "/veto-charts?market=UNKNOWN&interval=4h&view=changes");
  await page.getByText("The exchange catalog could not verify the linked market. Choose a listed instrument.").waitFor();
  assert.equal(await delta.count(), 0);
  assert.ok(!discovery.requests.some(([coin]) => coin === "UNKNOWN"));
  await checkWidth(page);
  assert.deepEqual(discovery.errors, []);
  await discovery.context.close();
  console.log(JSON.stringify({ combinations, scenarios: [
    "no review flag: exact ETH 4H", "fallback blocks unknown market", "Hyperliquid spot preserves @107",
    "Eye Lite completes ETH 1H comparison", "comparison changes to 12 bars",
    "public Paper Research opens SOL 5M comparison", "bounded viewport and touch target",
  ] }, null, 2));
} finally {
  await browser.close();
}
