import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
const root = process.env.GENESIS_URL ?? "http://127.0.0.1:3000";
const out = process.env.OUT ?? "/tmp/genesis-iii";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch(
  process.env.CHROME ? { executablePath: process.env.CHROME } : {},
);
const errors = [],
  paths = new Set(),
  results = [];
try {
  for (const width of (process.env.WIDTHS ?? "1440 390").split(" ").map(Number)) {
    const mobile = width < 720;
    const page = await browser.newPage({
      viewport: { width, height: mobile ? 844 : 900 },
      hasTouch: mobile,
      isMobile: mobile,
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(8000);
    const see = async (name) => {
      await page.waitForTimeout(120);
      if (name === "fold") {
        const device = page.locator("#everywhere .g-device").first();
        await device.scrollIntoViewIfNeeded();
        await device.locator(".g-plot").first().waitFor();
        await device.screenshot({ path: out + "/" + width + "-fold.png", animations: "disabled" });
        return;
      }
      await page.screenshot({
        path: out + "/" + width + "-" + name + ".png",
        animations: "disabled",
      });
    };
    page.on("pageerror", (e) => errors.push(e.message.slice(0, 120)));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 120));
    });
    const l = (sel) => page.locator(sel);
    const btn = (sel, name) => l(sel).getByRole("button", { name, exact: true });
    const click = async (selector) => {
      const loc = typeof selector === "string" ? l(selector) : selector;
      await loc.scrollIntoViewIfNeeded();
      await (mobile ? loc.tap() : loc.click());
    };
    const inspect = async () => {
      for (const href of await page
        .locator(".g3 a")
        .evaluateAll((a) => a.map((n) => n.getAttribute("href")))) {
        if (href.startsWith("#")) assert.ok(await l(href).count(), href);
        if (href.startsWith("/")) paths.add(href);
      }
    };
    await page.goto(root + "/?lang=en", { timeout: 90000 });
    await page.waitForSelector(".g-field canvas[width]", { timeout: 60000 });
    assert.equal(await l("[data-scene]").count(), 17);
    await inspect();
    if (mobile) await click(".g-burger");
    await click(btn(".g-nav", "Products"));
    await inspect();
    await see("menu");
    assert.equal(await l(".g-drop a").count(), 4);
    await page.keyboard.press("Escape");
    if (mobile) {
      assert.equal(await l("dialog").count(), 0);
      await page.waitForSelector(".g-burger:focus");
      await click(".g-burger");
    }
    await click(btn(".g-nav", "Technology"));
    await inspect();
    await click(btn(".g-nav", "Research"));
    await inspect();
    await page.keyboard.press("Escape");
    const heroLink = l(".g-hero a[href='#capabilities']").first();
    await click(heroLink);
    await page.waitForURL("**#capabilities");
    const chart = "#capabilities",
      plot = l(chart + " .g-plot");
    await plot.waitFor();
    await click(btn(chart, "1D"));
    assert.equal(await l(chart + " .g-chart").getAttribute("data-frame"), "1D");
    await click(btn(chart, "4H"));
    await click(btn(chart, "Price"));
    await click(btn(chart, "Structure"));
    await click(btn(chart, "Research"));
    await click(btn(chart, "Layers"));
    for (const box of await l(chart + " input").all()) {
      await box.uncheck();
      await box.check();
    }
    await click(btn(chart, "Layers"));
    await click(btn(chart, "Zoom in"));
    await click(btn(chart, "Earlier"));
    await click(btn(chart, "Later"));
    await click(btn(chart, "Zoom out"));
    await click(btn(chart, "Fit range"));
    assert.equal(await plot.getAttribute("aria-valuemin"), "1");
    await click(btn(chart, "Select Range"));
    await click(btn(chart, "Cancel selection"));
    await click(btn(chart, "Expand chart"));
    await click(btn(chart, "Exit expanded view"));
    await click(btn(chart, "Expand chart"));
    await l(".g-expanded").waitFor();
    await see("expanded");
    await page.keyboard.press("Escape");
    await plot.focus();
    await page.keyboard.press("Home");
    const before = await plot.getAttribute("aria-valuetext");
    await page.keyboard.press("ArrowRight");
    assert.notEqual(await plot.getAttribute("aria-valuetext"), before);
    await click(btn(chart, "Select Range"));
    await plot.focus();
    await page.keyboard.press("Home");
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await click(btn(chart, "Explore Features"));
    await inspect();
    await page.keyboard.press("Escape");
    await click(l(chart + ' a[href="#copilot"]'));
    await l("#copilot .g-plot").waitFor();
    await click("#copilot .g-ask");
    await click(btn("#copilot", "View Evidence"));
    await l("#copilot .g-facts").waitFor();
    await see("copilot");
    await inspect();
    await click(btn("#copilot", "Return to candle"));
    await click(btn("#copilot", "Explain Candle"));
    if (mobile) await page.keyboard.press("Escape");
    await click(btn("#copilot", "Select Range"));
    const graph = l("#copilot .g-plot");
    await graph.scrollIntoViewIfNeeded();
    if (!mobile) {
      const b = await graph.boundingBox();
      await page.mouse.move(b.x + 45, b.y + 110);
      await page.mouse.down();
      await page.mouse.move(b.x + 222, b.y + 112, { steps: 8 });
      await page.mouse.up();
    } else {
      await graph.tap({ position: { x: 65, y: 105 } });
      await graph.tap({ position: { x: 175, y: 103 } });
    }
    await click("#copilot .g-ask");
    if (mobile) await page.keyboard.press("Escape");
    for (const prompt of await l(".g-prompts button").all()) {
      await click(prompt);
      await click(btn("#veto-ai", "View Evidence"));
      await inspect();
    }
    await l("#veto-ai input").fill("Apple");
    await click(btn("#veto-ai", "Ask VETO"));
    assert.match(await l(".g-reply").innerText(), /Apple/i);
    await click(btn("#veto-ai", "Try Deep Research"));
    await see("research");
    await l("#veto-ai input").fill("abcdef");
    await page.keyboard.press("Enter");
    assert.match(await l(".g-reply").innerText(), /No matching/);
    for (const claim of await l(".g-evidence button[aria-pressed]").all()) {
      await click(claim);
      await click(btn("#evidence", "Inspect Calculation"));
      await click(btn("#evidence", "Locate on Chart"));
      await l("#evidence dialog .g-plot").waitFor();
      await inspect();
      await page.keyboard.press("Escape");
    }
    for (const scenario of await l("#decisions .g-tabs button").all()) await click(scenario);
    const status = () => l("#decisions .g-answer").innerText();
    assert.match(await status(), /Unresolved/);
    assert.doesNotMatch(await status(), /80,535|81,579/);
    await click(btn("#decisions", "Reveal Next Candle"));
    assert.match(await status(), /80,535/);
    assert.doesNotMatch(await status(), /81,579/);
    await click(btn("#decisions", "Check Evidence"));
    await click(btn("#decisions", "Save Decision"));
    await inspect();
    const download = page.waitForEvent("download");
    await click("a[download]");
    assert.equal((await download).suggestedFilename(), "veto-btc-decision.json");
    await page.keyboard.press("Escape");
    await click(btn("#decisions", "Reveal Next Candle"));
    assert.match(await status(), /Invalidation/);
    await click(btn("#decisions", "Replay"));
    for (const tab of await l(
      ".g-network button,#markets .g-tabs button,#foundry .g-tabs button,#validation .g-stages button,#core .g-list button,#labs .g-tabs button,#next .g-list button",
    ).all()) {
      await click(tab);
      assert.equal(await tab.getAttribute("aria-pressed"), "true");
      await inspect();
    }
    await click(btn("#atlas", "Explore Connections"));
    await click('#atlas a[href="#atlas-discussion"]');
    assert.ok(await l("#atlas-discussion").evaluate((e) => e.open));
    await click("#atlas-discussion summary");
    await click('#veto-helix a[href="#private-access"]');
    await page.waitForURL("**#private-access");
    await page.waitForTimeout(280);
    assert.ok(
      await l("#private-access").evaluate((e) => {
        const b = e.getBoundingClientRect();
        return b.top < innerHeight && b.bottom > 0;
      }),
    );
    await click(btn("#foundry", "Inspect Passport"));
    await see("passport");
    await click(btn("#foundry", "Close"));
    await click('#core a[href="#sentinel"]');
    assert.match(await l("#core [aria-pressed=true]").innerText(), /SENTINEL/);
    await click('#core a[href="#core"]');
    assert.match(await l("#core [aria-pressed=true]").innerText(), /CORE/);
    for (const a of await l("#validation .g-actions button").all()) {
      await click(a);
      if (await l("dialog").count()) await page.keyboard.press("Escape");
    }
    for (const device of await l("#everywhere .g-tabs").first().locator("button").all()) {
      await click(device);
      if ((await l("#everywhere .g-tabs").count()) > 1)
        for (const surface of await l("#everywhere .g-tabs").last().locator("button").all()) {
          await click(surface);
          await page.waitForTimeout(120);
          await inspect();
        }
    }
    await click(btn("#everywhere", "Explore Mobile"));
    await click(btn("#everywhere", "Try Fold Experience"));
    await see("fold");
    for (let i = 0; i < 4; i++) {
      if (mobile) await click(l("#veto-pricing .g-tabs button").nth(i));
      if (i) {
        await click(l(".g-plans article").nth(i).locator("button"));
        await inspect();
        await page.keyboard.press("Escape");
      }
    }
    for (const s of await l(".g3 details summary").all()) {
      await click(s);
      await inspect();
      await click(s);
    }
    await page.evaluate(() => scrollTo(0, 0));
    if (mobile) await click(".g-burger");
    await click(l(".g-lang:visible button[lang=ru]"));
    await page.waitForSelector(".g3[lang=ru]");
    await inspect();
    if (mobile) await page.keyboard.press("Escape");
    if (mobile) {
      await click(".g-burger");
      await click(btn(".g-menu", "Закрыть"));
      assert.equal(await l("dialog").count(), 0);
    }
    if (process.env.AXE) {
      await page.addScriptTag({ path: process.env.AXE });
      const violations = await page.evaluate(async () =>
        (
          await window.axe.run(".g3", {
            runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] },
          })
        ).violations.map((v) => [v.id, v.nodes.map((n) => n.target), v.nodes[0].failureSummary]),
      );
      writeFileSync(out + "/axe" + width + ".json", JSON.stringify(violations, null, 2));
      console.log(
        "axe",
        width,
        violations.map((v) => v[0]),
      );
    }
    results.push(width);
    console.log("interactions", width, "OK");
    await page.close();
  }
  const session = await browser.newContext();
  for (const path of paths) {
    const response = await session.request.get(root + path, { timeout: 25000 });
    if (!response.ok()) errors.push([path, response.status()]);
  }
  console.log(paths.size, "internal links");
} finally {
  writeFileSync(
    out + "/interactions.json",
    JSON.stringify({ errors, paths: [...paths], results }, null, 2),
  );
  console.log(errors.slice(0, 8));
  await browser.close();
}
assert.equal(errors.length, 0);
