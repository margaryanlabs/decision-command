import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const root = process.env.GENESIS_URL ?? "http://127.0.0.1:3000";
const out = process.env.OUT ?? "/tmp/genesis-iii";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch(
  process.env.CHROME ? { executablePath: process.env.CHROME } : {},
);
const issues = [];
const sizes = {
  320: 700,
  344: 882,
  360: 800,
  390: 844,
  430: 932,
  690: 845,
  768: 1024,
  884: 1104,
  1024: 768,
  1280: 800,
  1440: 900,
  1920: 1080,
  2560: 1080,
};
const log = [];
try {
  for (const lang of (process.env.LANGS ?? "en ru").split(" ")) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    page.on("pageerror", (e) => issues.push(e.message.slice(0, 300)));
    page.on("console", (m) => {
      if (m.type() === "error") issues.push(m.text().slice(0, 250));
    });
    const resp = await page.goto(root + "/?lang=" + lang, {
      timeout: 90000,
      waitUntil: "domcontentloaded",
    });
    const ssr = await resp.text();
    assert.equal(resp.status(), 200);
    assert.equal((ssr.match(/data-scene="/g) || []).length, 17);
    await page.waitForSelector(".g-field canvas[width]", { timeout: 60000 });
    await page.evaluate(() => document.fonts.ready);
    const selectors = await page
      .locator("[data-scene],#faq,.g-footer")
      .evaluateAll((els) => els.map((e) => (e.id ? "#" + e.id : ".g-footer")));
    for (const width of (process.env.WIDTHS ?? Object.keys(sizes).join(" "))
      .split(" ")
      .map(Number)) {
      await page.setViewportSize({ width, height: sizes[width] });
      const capture = process.env.ALL || [1440, 390, 320, 768, 690, 344].includes(width);
      for (const [idx, selector] of selectors.entries()) {
        const el = page.locator(selector);
        await el.evaluate((e) => e.scrollIntoView({ behavior: "instant", block: "start" }));
        const chart = el.locator(".g-defer");
        if (await chart.count()) {
          await chart
            .first()
            .evaluate((e) => e.scrollIntoView({ behavior: "instant", block: "center" }));
          await chart.first().locator(".g-plot").waitFor({ timeout: 10000 });
        }
        if (selector === "#core") await el.locator("img").evaluate((el) => el.decode());
        await page.waitForTimeout(capture ? 80 : 25);
        const dims = await el.evaluate((e) => {
          const problems = [
            ...e.querySelectorAll(
              "h1,h2,h3,.g-chart,.g-action,.g-tabs,.g-panel,.g-device,.g-row,.g-plans,.g-list,button,summary",
            ),
          ]
            .filter((k) => k.clientWidth && k.scrollWidth > k.clientWidth + 3)
            .map((k) => k.tagName + "." + k.className + "+" + (k.scrollWidth - k.clientWidth));
          const chapter = e.querySelector(".g-kicker > span");
          if (
            chapter &&
            chapter.clientHeight > parseFloat(getComputedStyle(chapter).lineHeight) + 2
          )
            problems.push("Chapter number wrapped");
          for (const item of e.querySelectorAll("h1,h2,h3,p,button,a,summary,.g-chart,.g-nav")) {
            const box = item.getBoundingClientRect();
            if (box.width && (box.left < -1 || box.right > innerWidth + 1))
              problems.push(item.tagName + " offscreen");
          }
          return [
            Math.round(e.getBoundingClientRect().height),
            Math.max(
              0,
              document.documentElement.scrollWidth - document.documentElement.clientWidth,
            ),
            problems,
          ];
        });
        if (dims[1] > 0 || dims[2].length) issues.push([lang, width, selector, dims]);
        log.push([lang, width, selector, ...dims]);
        if (capture) {
          const scene =
            (await el.getAttribute("data-scene")) ?? (idx === 16 ? "16faq" : "18footer");
          await el.screenshot({
            path: out + "/" + lang + "-" + width + "-" + scene + ".png",
            animations: "disabled",
            timeout: 10000,
          });
        }
      }
      console.log(lang, width, issues.length, issues.slice(-2));
    }
    await page.close();
  }
} finally {
  writeFileSync(out + "/layout.json", JSON.stringify({ log, issues }, null, 2));
  console.log("issues", issues.length, issues.slice(0, 8));
  await browser.close();
}
assert.equal(issues.length, 0);
