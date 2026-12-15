import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const root = process.env.GENESIS_URL ?? "http://127.0.0.1:3000";
const out = process.env.OUT ?? "/tmp/genesis-iii";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch(
  process.env.CHROME ? { executablePath: process.env.CHROME } : {},
);
try {
  const plain = await browser.newPage({ javaScriptEnabled: false });
  for (const lang of ["en", "ru"]) {
    const response = await plain.goto(root + "/?lang=" + lang);
    assert.ok(response.ok());
    assert.equal(await plain.locator("html").getAttribute("lang"), lang);
    assert.equal(await plain.locator("h1").count(), 1);
    assert.equal(await plain.locator("[data-scene]").count(), 17);
    assert.equal(await plain.locator("meta[property='og:title']").count(), 1);
    assert.equal(
      await plain.locator("link[rel=canonical]").getAttribute("href"),
      "https://vetointelligence.com/" + (lang === "ru" ? "?lang=ru" : ""),
    );
    for (const locale of ["en", "ru", "x-default"])
      assert.equal(await plain.locator("link[hreflang=" + locale + "]").count(), 1);
    const ld = JSON.parse(
      await plain.locator("script[type='application/ld+json']").first().innerText(),
    );
    assert.ok(ld["@graph"].some((node) => node["@type"] === "WebSite"));
    assert.equal(await plain.locator("#faq summary").count(), 10);
    console.log(lang, await plain.title(), "SSR", await plain.locator("h1").innerText());
  }
  const sitemap = await (await plain.request.get(root + "/sitemap.xml")).text();
  assert.match(sitemap, /https:\/\/vetointelligence.com\/\?lang=ru/);
  assert.doesNotMatch(sitemap, /\/account/);
  const robots = await (await plain.request.get(root + "/robots.txt")).text();
  assert.match(robots, /Disallow: \/api/);
  await plain.goto(root + "/account");
  assert.match(await plain.locator("meta[name=robots]").first().getAttribute("content"), /noindex/);
  console.log("sitemap, robots, account noindex OK");
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  let intercepted = false;
  await page.route(/\/Plot[-.][^/]*js(\?.*)?$/, async (route) => {
    intercepted = true;
    await new Promise((r) => setTimeout(r, 1500));
    await route.abort();
  });
  await page.goto(root + "/?lang=ru");
  await page.waitForSelector(".g-field canvas[width]");
  await page.locator("#capabilities").evaluate((e) => e.scrollIntoView({ behavior: "instant" }));
  await page.waitForTimeout(220);
  if (intercepted) await page.screenshot({ path: out + "/loading.png" });
  await page.waitForSelector("#capabilities [role=alert]", { timeout: 7000 });
  await page.screenshot({ path: out + "/error.png" });
  await page.unrouteAll({ behavior: "wait" });
  await page.locator("#capabilities [role=alert] button").click();
  await page.waitForSelector(".g-field canvas[width]");
  await page.locator("#capabilities").evaluate((e) => e.scrollIntoView({ behavior: "instant" }));
  await page.waitForSelector("#capabilities .g-plot");
  console.log("lazy loading, unavailable and recovery OK");
  await page.goto(root + "/?case=1&resume=decision-2&lang=ru");
  await page.waitForSelector("#decisions dialog[open]");
  assert.match(await page.locator("#decisions dialog").innerText(), /80,535/);
  console.log("replay return after email verified without a user session");
  await page.keyboard.press("Escape");
  await page.goto(root + "/");
  await page.waitForSelector(".g-field canvas[width]");
  await page.locator(".g-bottom button").tap();
  assert.equal(await page.locator(".g3").getAttribute("data-paused"), "true");
  await page.locator(".g-bottom button").tap();
  assert.equal(await page.locator(".g3").getAttribute("data-paused"), "false");
  await page.locator("#copilot").evaluate((e) => e.scrollIntoView({ behavior: "instant" }));
  await page.waitForFunction(
    () =>
      getComputedStyle(document.querySelector(".g-field canvas")).animationPlayState === "paused",
  );
  console.log("motion pause, resume, offscreen OK");
  if (process.env.AXE) {
    await page.addScriptTag({ path: process.env.AXE });
    const axe = await page.evaluate(async () =>
      (
        await window.axe.run(".g3", {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] },
        })
      ).violations.map((v) => [v.id, v.nodes.map((n) => n.target), v.nodes[0].failureSummary]),
    );
    writeFileSync(out + "/axe-en.json", JSON.stringify(axe, null, 2));
    console.log("axe-en", axe);
  }
} finally {
  await browser.close();
}
