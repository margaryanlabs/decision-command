/**
 * HELIX Nexus browser release gate.
 *
 * Run ONLY against an isolated current-branch preview:
 * VETO_HELIX_BROWSER_URL=https://your-qa-preview.example node tests/veto-helix-nexus-browser.mjs
 *
 * Intentionally read-only: no auth, payments, exchange connections or orders.
 * Do not point at production to certify changes not yet deployed there.
 */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const base = process.env.VETO_HELIX_BROWSER_URL;
assert.ok(base && /^https?:\/\//.test(base),
  "Set VETO_HELIX_BROWSER_URL to the deployed QA-preview URL for this PR");
const output = process.env.VETO_HELIX_QA_DIR || "/tmp/veto-helix-nexus-qa";
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const cases = [
  { name: "desktop1440", width: 1440, height: 900 },
  { name: "fold-open820", width: 820, height: 860 },
  { name: "mobile430", width: 430, height: 932, mobile: true },
  { name: "fold-closed390", width: 390, height: 844, mobile: true },
  { name: "minimum320", width: 320, height: 740, mobile: true },
];
const results = [];

async function checkCase({ name, width, height, mobile }) {
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: Boolean(mobile), hasTouch: Boolean(mobile),
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const uncaught = [];
  page.on("pageerror", err => uncaught.push(String(err)));
  try {
    await page.goto(new URL("/#inside-helix", base).toString(), {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    const section = page.locator("#inside-helix");
    await section.waitFor({ state: "visible", timeout: 30000 });
    await section.scrollIntoViewIfNeeded();
    await page.waitForTimeout(650);
    assert.equal(await section.count(), 1, "single HELIX section");
    const order = await page.evaluate(() => {
      const stage = document.querySelector("#inside-helix");
      const hero = document.querySelector(".vl-hero") || document.querySelector(".vn-review-context");
      const next = document.querySelector(".vl-decision");
      return {
        afterHero: Boolean(stage && hero && (hero.compareDocumentPosition(stage) & Node.DOCUMENT_POSITION_FOLLOWING)),
        beforeDecision: !next || Boolean(stage && (stage.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING)),
      };
    });
    assert.ok(order.afterHero, "HELIX must follow existing hero/chart");
    assert.ok(order.beforeDecision, "HELIX must precede Decision section");
    await page.screenshot({ path: output + "/" + name + "-observe.png" });

    // Scene must be visible, not an invisible canvas hiding the fallback.
    const scene = await page.evaluate(() => {
      const root = document.querySelector("#inside-helix");
      const canvas = root?.querySelector(".vn-core-premium");
      const svg = root?.querySelector(".vn-core-fallback");
      if (!canvas || !svg) return null;
      const box = canvas.getBoundingClientRect();
      return {
        canvasReady: canvas.getAttribute("data-webgl") === "ready",
        canvasVisible: box.width > 100 && box.height > 120,
        fallbackVisible: parseFloat(getComputedStyle(svg).opacity) > .1,
        canvasSize: [canvas.width, canvas.height],
        rootOverflow: root.scrollWidth > root.clientWidth + 3,
      };
    });
    assert.ok(scene?.canvasVisible, "nonzero visual canvas dimensions");
    assert.ok(scene.canvasReady || scene.fallbackVisible, "WebGL or fallback must be visible");
    assert.equal(scene.rootOverflow, false, "no section-level horizontal overflow");

    // The five stage buttons change actual semantic output.
    await section.getByRole("button", { name: /03\s*protect|03\s*защита/i }).click();
    assert.equal(await section.getAttribute("data-nexus-stage"), "protect");
    assert.match(await section.locator(".vn-telemetry-right").innerText(), /WAIT \/ NO TRADE/);
    await section.getByRole("button", { name: /05\s*remember|05\s*память/i }).click();
    assert.equal(await section.getAttribute("data-nexus-stage"), "remember");

    // Inspect from the object hotspot: four click-selectable interior levels.
    const core = section.locator(".vn-core-hotspot");
    await core.click();
    assert.equal(await section.getAttribute("data-nexus-xray"), "open");
    assert.equal(await section.locator("#vn-xray-detail").getAttribute("aria-hidden"), "false");
    const tabs = section.locator(".vn-xray-tabs button");
    assert.equal(await tabs.count(), 4);
    await tabs.nth(2).click();
    assert.equal(await tabs.nth(2).getAttribute("aria-pressed"), "true");
    await page.screenshot({ path: output + "/" + name + "-xray-risk.png" });
    await core.click();
    assert.equal(await section.getAttribute("data-nexus-xray"), "closed");

    // Selecting a venue changes pathway and caption, not account state.
    const venues = section.locator(".vn-venue");
    assert.equal(await venues.count(), 4);
    await venues.nth(0).click();
    assert.equal(await section.getAttribute("data-nexus-source"), "0");
    assert.match(await section.locator(".vn-source-feedback").innerText(), /Binance/);
    await venues.nth(0).click();
    assert.equal(await section.getAttribute("data-nexus-source"), "all");

    // Scroll mode may be enabled and disabled, never traps page scrolling.
    const scrollMode = section.locator(".vn-story-toggle");
    await scrollMode.click();
    assert.equal(await scrollMode.getAttribute("aria-pressed"), "true");
    await scrollMode.click();
    assert.equal(await scrollMode.getAttribute("aria-pressed"), "false");

    // Play/pause is explicit and reversible.
    const pause = section.locator(".vn-play");
    await pause.click();
    assert.equal(await pause.getAttribute("aria-pressed"), "false");
    await pause.click();
    assert.equal(await pause.getAttribute("aria-pressed"), "true");

    assert.deepEqual(uncaught, [], "no uncaught browser exceptions");
    results.push({ name, pass: true, scene });
  } finally {
    await context.close();
  }
}

try {
  for (const profile of cases) await checkCase(profile);

  // Reduced-motion must never start the automatic animation.
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  try {
    await page.goto(new URL("/#inside-helix", base).toString(), { waitUntil: "domcontentloaded" });
    const section = page.locator("#inside-helix");
    await section.waitFor({ state: "visible" });
    await page.waitForTimeout(250);
    assert.equal(await section.locator(".vn-play").getAttribute("aria-pressed"), "false");
    await section.locator(".vn-xray-switch").click();
    assert.equal(await section.getAttribute("data-nexus-xray"), "open");
    results.push({ name: "reduced-motion", pass: true });
  } finally {
    await context.close();
  }
  console.log(JSON.stringify({ verdict: "PASS", source: base, cases: results, output }, null, 2));
} catch (error) {
  console.error(JSON.stringify({ verdict: "FAIL", source: base, passed: results, error: String(error), output }, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}
