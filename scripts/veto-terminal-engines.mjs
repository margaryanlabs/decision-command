import { firefox, webkit, devices } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const out = process.env.OUT ?? "/tmp/veto-browser";
mkdirSync(out, { recursive: true });
const origin = process.env.GENESIS_URL ?? "http://127.0.0.1:3000";
const results = [];
const cutoff = process.env.REPLAY_CLOSE ?? "1797220799999";
for (const [engine, options] of [
  [firefox, { viewport: { width: 1440, height: 900 } }],
  [webkit, devices["iPhone 13"]],
]) {
  const item = { engine: engine.name(), events: [] };
  results.push(item);
  let browser, page;
  try {
    const context = { ...options, reducedMotion: "reduce" };
    // A disposable QA profile can use the same system trust roots as Chromium.
    // Never disable HTTPS verification or reuse a personal browser profile.
    if (engine === firefox && process.env.FIREFOX_QA_PROFILE) {
      browser = await firefox.launchPersistentContext(process.env.FIREFOX_QA_PROFILE, context);
      item.version = browser.browser().version();
      page = await browser.newPage();
    } else {
      browser = await engine.launch(
        engine === webkit && process.env.WEBKIT_PATH
          ? { executablePath: process.env.WEBKIT_PATH }
          : {},
      );
      item.version = browser.version();
      page = await browser.newPage(context);
    }
    page.on("pageerror", (e) => item.events.push(e.message.slice(0, 140)));
    page.on("requestfailed", (req) => {
      if (new URL(req.url()).hostname === "api.hyperliquid.xyz")
        item.lastIncompleteExchangeRequest = req.failure()?.errorText;
    });
    page.setDefaultTimeout(18000);
    const shot = (name) =>
      page.screenshot({
        path: join(out, item.engine + "-" + name + ".png"),
        animations: "disabled",
      });
    await page.goto(origin + "/veto-ai?lang=ru", { waitUntil: "domcontentloaded" });
    const field = page.locator(".vi-compose textarea");
    await field.fill("7% от 2500");
    await page.locator(".vi-compose button[type=submit]").click();
    await page.getByText(/≈ 175/).first().waitFor();
    await shot("ai");
    item.calculation = true;
    await page.goto(origin + "/veto-charts?market=BTC&interval=4h&at=" + cutoff + "&lang=ru", {
      waitUntil: "domcontentloaded",
    });
    const checkPlot = async (selector) => {
      await page.locator(selector).waitFor();
      await page.waitForFunction((query) => {
        const node = document.querySelector(query);
        if (!node) return false;
        const box = node.getBoundingClientRect();
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return !!hit?.closest(".vcd-workspace-primary svg[data-vcd-perf-snapshot]");
      }, selector);
    };
    await checkPlot('.vcd-workspace-primary svg[data-vcd-perf-snapshot="' + cutoff + '"]');
    item.replay = true;
    await shot("terminal");
    await page.locator("[data-ask-veto]").click();
    const input = page.locator(".v10-composer input");
    await input.fill("Покажи мне зону поддержки непосредственно на графике");
    await input.press("Enter");
    const acknowledgment = page.locator("[data-plot-receipt]");
    if (engine === webkit) await acknowledgment.waitFor();
    else await page.locator("[data-receipt=applied]").first().waitFor();
    assert.equal(await page.locator("[data-veto-ai-id]").count(), 1);
    await checkPlot("[data-veto-ai-id]");
    item.support = true;
    await shot("support");
    if (engine === webkit) {
      await acknowledgment.tap();
      await page.locator("[data-receipt=applied]").first().waitFor();
      await page.locator(".vi-command details summary").first().tap();
      await page.locator(".vi-command details[open]").first().waitFor();
      item.reopenedEvidence = true;
    }
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      true,
    );
    assert.deepEqual(item.events, []);
  } catch (e) {
    item.error = String(e).slice(0, 455);
    if (page) {
      item.noFalseMark = (await page.locator("[data-veto-ai-id]").count()) === 0;
      await page.screenshot({ path: join(out, item.engine + "-unavailable.png") }).catch(() => {});
    }
  } finally {
    await browser?.close();
    console.log(item);
  }
}
writeFileSync(join(out, "engines.json"), JSON.stringify(results, null, 2));
assert.equal(
  results.every((result) => result.support && !result.error),
  true,
);
