import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("../", import.meta.url));
const url = "http://127.0.0.1:4339";
const server = spawn(process.execPath, [root + "node_modules/vite/bin/vite.js", "preview",
  "--config", "review/charts/vite.config.ts", "--host", "127.0.0.1",
  "--port", "4339", "--strictPort"], {
  cwd: root, stdio: ["ignore", "pipe", "pipe"],
});
const errors = [];
server.stderr.on("data", value => errors.push(String(value)));
let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 80; attempt++) {
    try { ready = (await fetch(url)).ok; } catch { /* waiting for Vite preview */ }
    if (ready) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(ready, "Legal QA requires a REAL built review bundle: " + errors.join(""));
  browser = await chromium.launch({
    executablePath: process.env.VETO_CHROMIUM_EXECUTABLE || undefined,
    headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  for (const width of [390, 1440]) {
    const context = await browser.newContext({
      viewport: {width, height: 860}, isMobile: width < 700,
      hasTouch: width < 700, reducedMotion: "reduce",
    });
    await context.addInitScript(() => {
      localStorage.setItem("veto-locale", "en");
    });
    let marketFetches = 0;
    await context.route("https://api.hyperliquid.xyz/info", route => {
      marketFetches++;
      return route.abort("blockedbyclient");
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));

    await page.goto(url + "/terms");
    await page.getByRole("heading", {name: "Terms of use", exact: true}).waitFor();
    assert.equal(await page.locator(".v10-chart").count(), 0,
      "Legal routes must not mount a background chart or fetch user market data");
    assert.match(await page.locator("main").innerText(), /not personalized investment/);
    assert.ok(await page.locator("a[href='/support']").count() >= 1);

    await page.goto(url + "/privacy");
    await page.getByRole("heading", {name: "Privacy policy", exact: true}).waitFor();
    await page.getByRole("button", {name: "Allow optional analytics"}).click();
    await page.getByText("Current: enabled").waitFor();
    assert.equal(await page.evaluate(() =>
      localStorage.getItem("veto:optional-analytics-consent:v1")), "yes");
    await page.reload();
    await page.getByText("Current: enabled").waitFor();
    await page.getByRole("button", {name: "Disable & clear local history"}).click();
    await page.getByText("Current: disabled").waitFor();
    assert.equal(await page.evaluate(() =>
      localStorage.getItem("veto:analytics-events:v1")), null);

    await page.evaluate(() => {
      localStorage.setItem("veto-charts-user-drawings-v10", '{"version":"raw-user-data"}');
      localStorage.setItem("unrelated-veto-data", "keep-me");
    });
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", {name: "Export JSON"}).click();
    const download = await downloadPromise;
    assert.equal(download.suggestedFilename(), "veto-charts-local-backup.json");
    await page.getByRole("button", {name: "Erase browser-only Charts data"}).click();
    assert.ok(await page.getByRole("button", {name: /Confirm removal of all browser Charts data/}).count());
    assert.equal(await page.evaluate(() =>
      localStorage.getItem("veto-charts-user-drawings-v10")), '{"version":"raw-user-data"}',
      "First click must request confirmation, not delete anything");
    await page.getByRole("button", {name: /Confirm removal of all browser Charts data/}).click();
    assert.equal(await page.evaluate(() =>
      localStorage.getItem("veto-charts-user-drawings-v10")), null);
    assert.equal(await page.evaluate(() =>
      localStorage.getItem("unrelated-veto-data")), "keep-me",
      "Chart deletion must not clear other app/site storage");

    await page.goto(url + "/risk-disclosure");
    await page.getByRole("heading", {name: "Financial risk disclosure"}).waitFor();
    await page.goto(url + "/support");
    await page.getByRole("heading", {name: "Help and contact"}).waitFor();
    assert.ok(await page.locator('a[href="mailto:margaryanlabs@gmail.com"]').count() > 0);
    assert.equal(marketFetches, 0, "Reading terms must not trigger a data-source fetch");
    assert.deepEqual(pageErrors, [], "All legal routes render without React errors");
    if (width < 700) {
      assert.ok(await page.evaluate(() =>
        document.documentElement.scrollWidth <= window.innerWidth + 1),
        "Legal pages should fit small viewport without horizontal overflow");
    }
    await context.close();
    console.log("PASS VETO Charts V45 legal/analytics " + width + "px");
  }
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
