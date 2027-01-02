// The browser context is disposable. No account is required.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const base = "https://veto-signature-r20-20270101.margaryanlabs.workers.dev";
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || undefined,
    proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined,
  });
  try {
    const ctx = await browser.newContext({
      viewport: { width: 1500, height: 950 },
      ignoreHTTPSErrors: process.env.LOCAL_TEST_PROXY === "1",
    });
    const errors = [];
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(20000);
    const visit = (route) => p.goto(base + route, { waitUntil: "domcontentloaded", timeout: 90000 });
    await visit("/veto-charts?market=BTC&interval=15m");
    const search = p.locator(".vtg-watchlist-search input");
    const eth = p.locator('[data-instrument="ETH"]');
    await eth.waitFor({ timeout: 50000 });
    await search.fill("ETH");
    await eth.locator("..").locator(".vtg-watchlist-star").click();
    await p.waitForFunction(() =>
      JSON.parse(localStorage.getItem("veto-chart-market-favorites-v1") || "[]").includes("ETH"),
    );
    await search.fill("OKX:SWAP:BTC-USDT-SWAP");
    const okx = p.locator('[data-instrument="OKX:SWAP:BTC-USDT-SWAP"]');
    await okx.waitFor();
    assert.match(await okx.textContent(), /OKX · SWAP/);
    await search.fill("");
    console.log("PASS filter by exchange, full symbol identity and ETH favorite");
    for (const label of ["Dual charts", "4-chart grid (desktop)", "Single chart"]) {
      const button = p.locator('.vtg-grid-btn[title="' + label + '"]');
      await button.click();
      await p.locator('.vtg-grid-btn[title="' + label + '"][aria-pressed="true"]').waitFor();
    }
    console.log("PASS 2, 4 and 1 chart layout controls");
    const live = p.locator('[data-vcd-section="live"]:visible').first();
    await live.click();
    await p.locator(".r6-tape details summary").first().click({ timeout: 45000 });
    for (const i of [0, 1]) {
      await p
        .locator('[data-veto-flow="' + i + '"]')
        .filter({ hasText: /UTC/ })
        .first()
        .waitFor({ timeout: 45000 });
    }
    console.log("PASS current trade delta and order book depth in LIVE");
    await visit("/today");
    let frame = p.frameLocator("iframe.sig-panel");
    const starred = frame.locator('[data-jump-watch="ETH"]');
    await starred.waitFor({ timeout: 50000 });
    await starred.click();
    await p.waitForURL(/oracle\?market=ETH/);
    frame = p.frameLocator("iframe.sig-panel");
    await frame
      .locator("#oracleMetaLine")
      .filter({ hasText: /ETH · 15m · .*UTC/ })
      .waitFor({ timeout: 50000 });
    await frame.locator('[data-star-sym="ETH"]').first().click();
    await p.waitForFunction(
      () => !JSON.parse(localStorage.getItem("veto-chart-market-favorites-v1") || "[]").includes("ETH"),
    );
    console.log("PASS TERMINAL → TODAY → ORACLE and unstar");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
