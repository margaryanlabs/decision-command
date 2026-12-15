import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const root = process.env.GENESIS_URL ?? "http://127.0.0.1:3000";
const results = [];
const browser = await chromium.launch(
  process.env.CHROME ? { executablePath: process.env.CHROME } : {},
);
try {
  for (const mobile of [false, true]) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const page = await browser.newPage({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        hasTouch: mobile,
        isMobile: mobile,
      });
      const client = await page.context().newCDPSession(page);
      await client.send("Network.enable");
      await client.send("Network.setCacheDisabled", { cacheDisabled: true });
      if (mobile) {
        await client.send("Network.emulateNetworkConditions", {
          offline: false,
          latency: 150,
          downloadThroughput: 200000,
          uploadThroughput: 100000,
        });
        await client.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      }
      await page.addInitScript(() => {
        const timings = { lcp: 0, element: "", events: [], cls: 0 };
        window.metrics = timings;
        const watch = (type, fn) =>
          new PerformanceObserver((list) => list.getEntries().forEach(fn)).observe({
            type,
            buffered: true,
            ...(type === "event" ? { durationThreshold: 16 } : {}),
          });
        watch("largest-contentful-paint", (e) => {
          timings.lcp = e.startTime;
          timings.element = e.element?.tagName;
        });
        watch("event", (e) => {
          if (e.interactionId) timings.events.push(e.duration);
        });
        watch("layout-shift", (e) => {
          if (!e.hadRecentInput) timings.cls += e.value;
        });
      });
      const response = await page.goto(root, { waitUntil: "domcontentloaded", timeout: 90000 });
      assert.equal(response.status(), 200);
      await page.waitForSelector(".g-field canvas[width]", { timeout: 60000 });
      const ready = await page.evaluate(() => performance.now());
      await page.waitForTimeout(1500);
      await page
        .locator(mobile ? ".g-burger" : ".g-nav nav button")
        .first()
        .click();
      await page.waitForTimeout(450);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(600);
      const metrics = await page.evaluate(() => ({
        ...window.metrics,
        bytes:
          performance.getEntriesByType("resource").reduce((sum, r) => sum + r.transferSize, 0) +
          performance.getEntriesByType("navigation")[0].transferSize,
      }));
      results.push({ mobile, attempt, ready, ...metrics });
      console.log(results.at(-1));
      await page.close();
    }
  }
} finally {
  writeFileSync((process.env.OUT ?? "/tmp") + "/lab.json", JSON.stringify(results, null, 2));
  await browser.close();
}
