import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const origin = new URL(process.env.VETO_QA_ORIGIN ?? "http://127.0.0.1:4187");
assert.ok(["127.0.0.1", "localhost"].includes(origin.hostname), "Run against local Charts SSR");
const output = process.env.VETO_QA_SCREENSHOTS;
if (output) await mkdir(output, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const observedAt = Date.now();
const report = {
  source: "Hyperliquid", status: "READY", upstreamStatus: "CURRENT", observedAt,
  disclosure: "mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive",
  markets: ["BTC", "ETH"].map((symbol, i) => ({
    symbol, markPx: i ? 2500 : 63000, change24hPct: i ? 3 : -1, volume24hUsd: 5000 - i,
    openInterestUsd: 500, fundingRate: 0, realizedVol24hPct: 2, priceObservedAt: observedAt, volObservedAt: observedAt,
  })),
};
const failures = [];
const cases = [
  { width: 1440, height: 1000, locale: "en", theme: "dark", motion: "no-preference", label: "desktop" },
  { width: 320, height: 720, locale: "en", theme: "dark", motion: "reduce", label: "narrow" },
  { width: 390, height: 844, locale: "ru", theme: "dark", motion: "no-preference", label: "mobile" },
  { width: 700, height: 770, locale: "ru", theme: "light", motion: "reduce", label: "unfolded" },
  { width: 690, height: 360, locale: "en", theme: "light", motion: "no-preference", label: "landscape" },
];
try {
  for (const { width, height, locale, theme, motion, label } of cases) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: motion, serviceWorkers: "block" });
    try {
      await context.addInitScript(({ locale, theme }) => {
        localStorage.setItem("veto-locale", locale);
        localStorage.setItem("veto-intelligence-appearance", theme);
      }, { locale, theme });
      await context.routeWebSocket("**/*", socket => socket.close());
      await context.route("**/*", route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin.origin) return route.abort();
        if (url.pathname === "/api/eye-lite-market") return route.fulfill({ json: report });
        if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 503, json: { error: "FIXTURE_UNAVAILABLE" } });
        return route.continue();
      });
      const page = await context.newPage();
      page.on("pageerror", error => failures.push(label + ": " + error.message));
      async function visit(route) {
        const response = await page.goto(new URL(route, origin).href);
        assert.equal(response.status(), 200);
        await page.waitForFunction(({ locale, theme }) => document.documentElement.lang === locale &&
          document.documentElement.dataset.vetoAppearance === theme, { locale, theme });
      }
      async function geometry() {
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Document overflows viewport");
      }
      async function capture(name, region = null) {
        if (!output) return;
        const settings = { path: path.join(output, label + "-" + name + ".png"), animations: "disabled" };
        await (region ? page.locator(region).screenshot(settings) : page.screenshot(settings));
      }
      async function artAnimation(selector) {
        const trace = page.locator(selector + " .vi-art-trace").first();
        const name = await trace.evaluate(path => getComputedStyle(path).animationName);
        assert.equal(name, motion === "reduce" ? "none" : "vi-trace-in");
        assert.equal(await trace.evaluate(path => getComputedStyle(path).animationIterationCount), "1");
      }

      await visit("/");
      await artAnimation(".vi-hero-field");
      const chart = page.locator("[data-v107-chart-research]");
      await chart.waitFor();
      assert.ok(await page.getByText(/ILLUSTRATIVE DATA · NOT LIVE QUOTES|ДЕМО-ДАННЫЕ · НЕ КОТИРОВКИ/).isVisible());
      await geometry();
      assert.ok(await page.evaluate(() =>
        document.querySelector("#vc86-main-heading").getBoundingClientRect().bottom <
        document.querySelector(".vc92-actions").getBoundingClientRect().top
      ), "Hero actions follow the headline");
      await capture("landing");
      const previewFrames = page.locator(".vc92-visual-shell button");
      await previewFrames.filter({ hasText: /^4H$/ }).click();
      assert.equal(await previewFrames.filter({ hasText: /^4H$/ }).getAttribute("aria-pressed"), "true");

      const steps = page.locator(".vc106-process-step");
      const panel = page.locator("#vc107-method-detail");
      assert.equal(await steps.count(), 5);
      for (const [i, step] of ["OBSERVE", "CHALLENGE", "DECIDE", "EXECUTE", "MEASURE"].entries()) {
        await steps.nth(i).focus();
        await page.keyboard.press("Enter");
        await page.waitForFunction(step => document.querySelector("#vc107-method-detail")?.getAttribute("data-v107-method") === step, step);
        assert.equal(await steps.nth(i).getAttribute("aria-pressed"), "true");
        assert.equal(await panel.locator("a").getAttribute("href"), i < 3 ? "/veto-charts" : i === 3 ? "/charts-bots" : "/account");
        await geometry();
      }
      await capture("journey", "#workflow");

      await visit("/charts-bots");
      const liveTab = page.getByRole("button", { name: "Live Trading", exact: true });
      await liveTab.click();
      await page.waitForURL("**?mode=live");
      await page.locator("[data-veto-live-workspace]").waitFor();
      assert.equal(await liveTab.getAttribute("aria-pressed"), "true");
      await geometry();
      await capture("bots");

      await visit("/helix-private");
      await page.locator("[data-helix-command-center]").waitFor();
      await artAnimation(".vi-helix-hero");
      await geometry();
      await capture("helix");

      await visit("/eye-lite");
      await page.getByRole("button", { name: /Open market scanner|Открыть сканер рынков/ }).click();
      const scanner = page.locator("#vel-market-browser");
      await scanner.getByRole("button", { name: "BTC", exact: false }).last().waitFor();
      await scanner.getByRole("searchbox").fill("ETH");
      assert.equal(await scanner.locator(".vel-market-directory-row").count(), 1);
      await scanner.getByRole("button", { name: /Add to favorites ETH|В избранное ETH/ }).click();
      await scanner.getByRole("combobox").selectOption("favorites");
      assert.equal(await scanner.locator(".vel-market-directory-row").count(), 1);
      await geometry();
      // The data in this browser scenario is a fixture. Capture the masthead above the quotes.
      await capture("eye", ".vel-intro");

      for (const [url, name] of [["/pricing", "pricing"], ["/academy", "academy"], ["/community", "community"]]) {
        await visit(url);
        await geometry();
        await capture(name);
      }
      console.log("PASS", label, locale, theme, motion);
    } finally {
      await context.close();
    }
  }
  assert.deepEqual(failures, [], "Uncaught browser errors");
} finally {
  await browser.close();
}
