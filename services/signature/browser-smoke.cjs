// Run separately from unit tests. All network reads target the preview or public markets.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const origin = "https://veto-signature-r20-20270101.margaryanlabs.workers.dev";
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || undefined,
    proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined,
  });
  try {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      ignoreHTTPSErrors: process.env.LOCAL_TEST_PROXY === "1",
    });
    const errors = [];
    async function open(path) {
      const p = await ctx.newPage();
      p.on("pageerror", (e) => errors.push([path, e.message]));
      p.setDefaultTimeout(30000);
      await p.goto(origin + path, { timeout: 80000, waitUntil: "domcontentloaded" });
      return p;
    }
    async function checkPanel() {
      const p = await open("/oracle?market=ETH&interval=1h");
      const frame = p.frameLocator("iframe.sig-panel");
      const host = frame.locator("#discoverDossierDesktop");
      await host.locator('[data-action="Pause"]').click();
      const trace = host.locator("[data-trace]");
      const paused = await trace.textContent();
      await p.waitForTimeout(1350);
      assert.equal(await trace.textContent(), paused);
      for (const op of ["Inspect", "Stop", "Replay"])
        await host.locator('[data-action="' + op + '"]').click();
      assert.match(await trace.textContent(), /Candles/);
      await frame.locator('[data-row-sym="SOL"]').click();
      await frame
        .locator("#oracleMetaLine")
        .filter({ hasText: /SOL · 1h · .*UTC/ })
        .waitFor();
      await frame.locator('[data-oracle-tab="trade"]').click();
      assert.equal(await frame.locator("#inAccount").inputValue(), "");
      assert.equal((await frame.locator("#outTotalRisk").textContent()).trim(), "—");
      await frame.locator("#btnToggleAdvanced").click();
      for (const [id, value] of Object.entries({ inAccount: "1000", inRiskPct: "0.1", inCap: "5" })) {
        await frame.locator("#" + id).fill(value);
        await frame.locator("#" + id).blur();
      }
      assert.match(await frame.locator("#outTotalRisk").textContent(), /1\.00/);
      await frame.locator('#tradeChartHostControls [data-action="Ask VETO"]').click();
      await frame.locator(".r10-verdict").filter({ hasText: /SOL/ }).waitFor();
      console.log("PASS ORACLE, closed bars, playback, manual risk and Ask VETO");
      await p.close();
    }
    async function checkToday() {
      const p = await open("/today");
      const f = p.frameLocator("iframe.sig-panel");
      await f.locator('[data-pulse-sym="ETH"] svg').waitFor();
      for (const width of [320, 360, 390, 768, 1440, 1920]) {
        await p.setViewportSize({ width, height: 900 });
        await p.waitForTimeout(250);
        assert.ok(
          await f.locator("body").evaluate((el) => el.scrollWidth <= innerWidth + 2),
          "overflow " + width,
        );
      }
      await f.locator("#btnToggleBrief").click();
      await f.locator("#btnToggleBriefL3").click();
      await f.locator('[data-pulse-sym="ETH"]').click();
      await p.waitForURL(/oracle\?market=ETH/);
      console.log("PASS TODAY, navigation and responsive widths");
      await p.close();
    }
    async function reconnect() {
      const p = await ctx.newPage();
      p.on("pageerror", (e) => errors.push(["terminal", e.message]));
      // Close only the first real chart socket after the exchange acknowledges it.
      await p.addInitScript(() => {
        const Native = window.WebSocket;
        window.connections = 0;
        window.WebSocket = class extends Native {
          constructor(...args) {
            super(...args);
            if (!this.url.includes("api.hyperliquid.xyz")) return;
            this.addEventListener(
              "message",
              () => {
                window.connections++;
                if (window.connections === 1) this.close(1000);
              },
              { once: true },
            );
          }
        };
      });
      await p.goto(origin + "/veto-charts?market=BTC&interval=15m", {
        timeout: 80000,
        waitUntil: "domcontentloaded",
      });
      await p.bringToFront();
      await p.waitForFunction(() => window.connections >= 2, undefined, { timeout: 90000 });
      await p.getByRole("button", { name: "1H", exact: true }).first().click();
      await p.waitForFunction(
        () => JSON.parse(sessionStorage.getItem("veto.context") || "{}").interval === "1h",
      );
      console.log("PASS TERMINAL, WebSocket recovery and timeframe change");
      await p.close();
    }
    async function riskBook() {
      const p = await open("/sentinel");
      const f = p.frameLocator("iframe.sig-panel");
      await f.locator("[data-tab=stress]").click();
      assert.equal(await f.locator("[data-sfield=equity]").inputValue(), "");
      assert.equal(await f.locator("#stressCanvas").count(), 0);
      await f.locator("[data-tab=positions]").click();
      assert.equal(await f.locator("#inpBookEq").inputValue(), "");
      await f.locator("#btnAddFirstPos").click();
      for (const [id, value] of [
        ["#inpBookEq", "800"],
        ["#bookPeak", "1000"],
        ["[data-pos-field=notional]", "1200"],
      ]) {
        await f.locator(id).fill(value);
        await f.locator(id).blur();
      }
      await f
        .locator("#bookExposure")
        .filter({ hasText: /1.50×.*100.00%.*20.00%/ })
        .waitFor();
      await f.locator("#measureCorrelation").click();
      assert.match(await f.locator("#bookCorrelation").textContent(), /two instruments/);
      await f.locator("[data-tab=policy]").click();
      await f.locator("[data-tab=overview]").click();
      console.log(
        "PASS SENTINEL, missing equity, manual exposure, peak drawdown and insufficient observations",
      );
      await p.close();
    }
    async function portfolio() {
      const p = await open("/portfolio");
      await p.setViewportSize({ width: 360, height: 720 });
      const f = p.frameLocator("iframe.sig-panel");
      for (const name of ["Assets", "History", "Performance", "Positions", "Accounts", "Overview"]) {
        await f.locator("#portfolioTabs button").filter({ hasText: name }).click();
        assert.match(await f.locator("#stateBadge").textContent(), /NOT CONNECTED/);
      }
      await f.locator("[data-mode=paper]").click();
      assert.match(await f.locator("#stateBadge").textContent(), /PAPER/);
      await f.locator("[data-mode=live]").click();
      assert.match(await f.locator("#stateBadge").textContent(), /NOT CONNECTED/);
      assert.ok(await f.locator("body").evaluate((el) => el.scrollWidth <= innerWidth + 2));
      console.log("PASS PORTFOLIO, narrow viewport, all tabs, paper separation and private account lock");
      await p.close();
    }
    const results = await Promise.allSettled([checkPanel(), checkToday(), riskBook(), portfolio()]);
    results.push(...(await Promise.allSettled([reconnect()])));
    for (const r of results) if (r.status === "rejected") console.error(r.reason);
    assert.deepEqual(errors, []);
    assert.ok(results.every((r) => r.status === "fulfilled"));
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
