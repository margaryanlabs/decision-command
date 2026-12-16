/** Run on the local product build. Uses a disposable browser profile and
 * real public candles. All state changes are made through the terminal UI. */
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const origin = process.env.GENESIS_URL ?? "http://127.0.0.1:3000";
const out = process.env.OUT ?? "/tmp/terminal-experience";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch(
  process.env.CHROME ? { executablePath: process.env.CHROME } : {},
);
const report = {
  sha: process.env.VITE_GIT_SHA,
  engine: browser.version(),
  errors: [],
  screens: [],
  sizes: [],
  checks: [],
  console: [],
  performance: {},
};
const plot = ".vcd-workspace-primary svg[data-vcd-perf-snapshot]";
const cut = Number(process.env.REPLAY_CLOSE ?? 1797220799999);
async function run(name, mobile, task) {
  if (process.env.SUITE && !process.env.SUITE.split(",").includes(name)) return;
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    hasTouch: mobile,
    isMobile: mobile,
    deviceScaleFactor: mobile ? 2 : 1,
  });
  const l = (s) => page.locator(s).first();
  const settle = (ms = 320) => page.waitForTimeout(ms);
  const click = async (s) => {
    await l(s).click();
    await settle();
  };
  const box = async (s = plot) => l(s).boundingBox();
  const snapshot = () =>
    l(plot).evaluate((e) => [e.dataset.bars, e.dataset.end, e.dataset.vcdPerfSnapshot]);
  const size = async (width, height = 900) => {
    await page.setViewportSize({ width, height });
    await settle(450);
  };
  const fit = async (label) => {
    const bounds = await page.evaluate(() => {
      const navs = Array.from(
        document.querySelectorAll(".vcd-mobile-dock,.vi-nav .vc-global-nav__links"),
      ).filter((e) => e.offsetWidth && e.getBoundingClientRect().top > innerHeight * 0.55);
      return {
        width: innerWidth,
        height: innerHeight,
        scroll: document.documentElement.scrollWidth,
        navs: navs.length,
      };
    });
    report.sizes.push({
      label,
      ...bounds,
      plot: await box(
        label.startsWith("8H-") ? "[data-vcp-extended-research] svg[data-vcd-perf-snapshot]" : plot,
      ),
    });
    assert.ok(
      bounds.scroll <= bounds.width + 1 && bounds.navs <= 1,
      label + JSON.stringify(bounds),
    );
  };
  const shot = async (label) => {
    await settle();
    await page.mouse.move(0, 0);
    await page.screenshot({
      path: join(out, label + ".png"),
      animations: label === "desktop-light" ? "allow" : "disabled",
      scale: "css",
    });
    report.screens.push(label);
  };
  const open = async (lang = "en", past = false) => {
    await page.goto(
      origin + "/veto-charts?market=BTC&interval=4h&lang=" + lang + (past ? "&at=" + cut : ""),
      { waitUntil: "domcontentloaded", timeout: 65000 },
    );
    await l(plot).waitFor({ timeout: 40000 });
    await settle(850);
    if (past) assert.equal(Number((await snapshot())[2]), cut);
  };
  const type = async (s, text) => {
    await l(s).fill(text);
    await l(s).press("Enter");
    await settle(650);
  };
  const nav = (k) =>
    click(mobile ? "button[data-vcd-section=" + k + "]" : "button[data-terminal-open=" + k + "]");
  const dismiss = async () => {
    await page.keyboard.press("Escape");
    await settle();
  };
  page.setDefaultTimeout(12500);
  page.on("pageerror", (e) => report.errors.push([name, e.message.slice(0, 220)]));
  page.on("console", (m) => {
    if (m.type() === "error" && report.console.length < 30)
      report.console.push([
        name,
        m.text().slice(0, 180),
        m.location().url.split("?")[0].slice(0, 120),
      ]);
  });
  try {
    await task({
      page,
      l,
      settle,
      click,
      snapshot,
      box,
      size,
      fit,
      shot,
      open,
      type,
      nav,
      dismiss,
    });
    report.checks.push(name);
    console.log("PASS", name);
  } catch (e) {
    report.errors.push([name, String(e).slice(0, 700)]);
    console.log("FAIL", name, String(e).slice(0, 400));
    await shot(name + "-failed").catch(() => {});
  } finally {
    await page.context().close();
    writeFileSync(join(out, "experience.json"), JSON.stringify(report, null, 2));
  }
}

await run(
  "desktop",
  false,
  async ({ page, l, click, settle, snapshot, box, shot, open, type, nav, dismiss }) => {
    await open();
    const original = await snapshot();
    await shot("desktop-dark");
    await click(".vi-nav .veto-appearance-toggle");
    assert.equal(await l("[data-terminal]").getAttribute("data-theme"), "light");
    assert.deepEqual(await snapshot(), original);
    // A theme switch must repaint nested labels and the rail, including
    // when system motion is enabled. Check their actual resting contrast.
    await page.waitForFunction(() => {
      const luminance = (css) => {
        const [r, g, b] = css.match(/[\d.]+/g).slice(0, 3).map((channel) => {
          const c = Number(channel) / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      return [[".vt-pivots small", 4.5], [".vcd-rail-toggle svg", 3]].every(([selector, minimum]) => {
        const label = document.querySelector(selector);
        if (!label) return false;
        const ink = luminance(getComputedStyle(label).color);
        const paper = luminance(getComputedStyle(label.closest("button")).backgroundColor);
        return paper > ink && (paper + 0.05) / (ink + 0.05) >= minimum;
      });
    });
    await settle();
    await shot("desktop-light");
    await click(".vi-nav .veto-appearance-toggle");
    await click("#v10-tab-structure");
    await shot("structure");
    await click("#v10-tab-evidence");
    await shot("evidence");
    await nav("decisions");
    await shot("decisions");
    await nav("live");
    await l(".vt-tape").waitFor();
    await shot("live");
    const pause = ".vt-stream-controls button:first-child";
    if (await l(pause).isVisible()) {
      await click(pause);
      assert.equal(await l(pause).getAttribute("aria-pressed"), "true");
      await click(".vt-tape [role=group] button:nth-child(3)");
      assert.equal(await page.locator(".vt-print").count(), 0);
      await click(pause);
      await shot("stream-filter");
    }
    await nav("more");
    await shot("tools");
    await nav("intelligence");
    const start = await box(),
      divider = await box(".vcp-dock-divider");
    await page.mouse.move(divider.x + 4, divider.y + 80);
    await page.mouse.down();
    await page.mouse.move(divider.x - 54, divider.y + 80, { steps: 6 });
    await page.mouse.up();
    await settle();
    assert.ok((await box()).width < start.width - 20, "divider did not resize chart");
    assert.deepEqual(await snapshot(), original);
    await nav("intelligence");
    assert.ok((await box()).width > start.width);
    await shot("full-width");
    await click("[data-v198-desktop-secondary=focus]");
    await shot("focus");
    await dismiss();
    await l("[data-terminal]:not(.is-focused)").waitFor();
    assert.deepEqual(await snapshot(), original);
    await click(".v43-market-picker>summary");
    await shot("asset-search");
    await dismiss();
    await click(".vi-studies");
    await shot("indicators");
    await dismiss();
    await click("[data-ask-veto]");
    await click(".v10-panel .vt-mode button:nth-child(2)");
    await type(".vt-observation input", "Explain market structure");
    await l(".vt-observation article").waitFor();
    await shot("pinned");
    await click(".v10-panel .vt-mode button:first-child");
    await type(".v10-composer input", "Show support");
    await shot("copilot");
    await click("[data-v198-desktop-secondary=history]");
    await shot("time-machine");
  },
);

await run("spaces", false, async ({ page, l, size, settle, open, shot, box, click, type }) => {
  await open();
  const layout = async (value) => {
    await l("[data-vcd-layout-selector]").selectOption(value);
    await settle(800);
  };
  for (const mode of ["2", "stack", "4"]) {
    await layout(mode);
    const count = mode === "4" ? 4 : 2;
    await page
      .locator("[data-vcd-pane-index] svg[data-vcd-perf-snapshot]")
      .nth(count - 1)
      .waitFor({ timeout: 24000 });
    await settle();
    const cells = await page.locator("[data-vcd-pane-index]").evaluateAll((items) =>
      items.map((e) => {
        const chart = e.querySelector("svg[data-vcd-perf-snapshot]").getBoundingClientRect(),
          cell = e.getBoundingClientRect();
        return {
          x: cell.x,
          y: cell.y,
          chartBottom: chart.bottom,
          bottom: cell.bottom,
          height: chart.height,
        };
      }),
    );
    assert.equal(cells.length, count);
    assert.ok(
      cells.every((c) => c.chartBottom <= c.bottom + 1 && c.height >= 130 && c.bottom <= 901),
      JSON.stringify(cells),
    );
    assert.ok(mode === "stack" ? cells[0].y < cells[1].y : cells[0].x < cells[1].x);
    await shot("layout-" + mode);
  }
  await click(".vcd-workspace-tabs button:nth-child(2)");
  await l("[data-terminal-pane='1'] .vt-trace").waitFor();
  await shot("active-pane");
  await click("[data-ask-veto]");
  await type(".vt-secondary input", "What is the trend?");
  await l(".vt-secondary article").waitFor();
  await shot("comparison-copilot");
  await click(".vt-secondary .v10-panel-header button");
  await size(768, 884);
  await shot("fold-quad");
  await size(344, 882);
  await shot("chart-spaces");
  assert.equal(await page.locator("[data-vcd-pane-index]:visible").count(), 1);
  await click(".vcd-workspace-tabs button:nth-child(3)");
  assert.ok(await l("[data-vcd-pane-index='2']").isVisible());
  await size(884, 768);
  assert.ok(await l("[data-vcd-pane-index='2'][data-vcd-pane-active=true]").isVisible());
  await size(1440);
  await layout("2");
  await size(768, 884);
  await shot("fold-dual");
});

await run("widths", false, async ({ page, open, size, box, shot, fit, settle }) => {
  await open("ru");
  for (const width of [320, 360, 390, 430, 600, 768, 1024, 1280, 1440, 1920, 2560]) {
    await size(width, width < 700 ? 844 : width >= 1920 ? 1200 : 900);
    await fit("RU-" + width);
    const b = await box();
    assert.ok(b.height > 300 && b.x >= 0 && b.x + b.width <= width + 1, JSON.stringify(b));
    if ([320, 600, 768, 1024, 1280, 1920, 2560].includes(width)) await shot("ru-" + width);
  }
  await size(1440);
  await settle(500);
  const b = await box();
  const cdp = await page.context().newCDPSession(page);
  const before = await cdp.send("Runtime.getHeapUsage");
  const start = performance.now();
  await page.mouse.move(b.x + b.width * 0.45, b.y + b.height * 0.5);
  await page.mouse.down();
  const cadence = page.evaluate(
    () =>
      new Promise((resolve) => {
        const samples = [];
        let last = performance.now();
        function frame(now) {
          if (now > last) samples.push(now - last);
          last = now;
          if (samples.length < 40) requestAnimationFrame(frame);
          else resolve(samples.sort((a, b) => a - b));
        }
        requestAnimationFrame(frame);
      }),
  );
  await page.mouse.move(b.x + b.width * 0.63, b.y + b.height * 0.5, { steps: 24 });
  await page.mouse.up();
  const dragMs = performance.now() - start;
  const samples = await cadence;
  const after = await cdp.send("Runtime.getHeapUsage");
  report.performance = {
    width: 1440,
    height: 900,
    frames: samples.length,
    medianFrameMs: samples[19],
    p95FrameMs: samples[37],
    drag24StepsMs: dragMs,
    heapBytesBefore: before.usedSize,
    heapBytesAfter: after.usedSize,
  };
});

await run(
  "phone",
  true,
  async ({ page, l, open, shot, size, box, nav, click, settle, snapshot, fit }) => {
    await open("ru");
    await shot("mobile-dark");
    const viewport = await snapshot();
    const touch = await page.context().newCDPSession(page);
    // The child initially has implicit touch capture. Dragging across a real
    // evidence object transfers it to the SVG; loss on the child must not abort.
    const origin = await l(plot).evaluate((svg) => {
      const box = svg.getBoundingClientRect();
      for (const node of svg.querySelectorAll("[data-object-id] :is(rect,line,circle)")) {
        const r = node.getBoundingClientRect();
        const x = Math.round(r.x + r.width / 2), y = Math.round(r.y + r.height / 2);
        if (x < box.x + 15 || x > box.right - 110 || y <= box.y + 10 || y > box.bottom - 40) continue;
        if (document.elementFromPoint(x, y)?.closest("[data-object-id]")) return { x, y };
      }
      return null;
    });
    assert.ok(origin, "need a visible chart object for pointer capture transfer");
    const move = (type, dx) =>
      touch.send("Input.dispatchTouchEvent", {
        type,
        touchPoints:
          dx === null
            ? []
            : [{ x: origin.x + dx, y: origin.y, id: 1 }],
      });
    await move("touchStart", 0);
    for (let n = 10; n <= 90; n += 10) await move("touchMove", n);
    await settle();
    assert.notEqual((await snapshot())[1], viewport[1], "drag paints while held");
    await move("touchCancel", null);
    await settle();
    assert.deepEqual(await snapshot(), viewport, "interrupted drag cannot commit a delayed pan");
    for (const section of ["intelligence", "decisions", "live", "more"]) {
      await nav(section);
      await fit("mobile-" + section);
      await shot("mobile-" + section);
    }
    await page.goBack();
    await settle();
    await l("[data-terminal=chart]").waitFor();
    await click(".v43-market-picker>summary");
    await shot("mobile-search");
    await page.goBack();
    await settle();
    assert.ok(!(await l(".v43-market-popover").isVisible()));
    await size(344, 882);
    await shot("fold-cover");
    await click("[data-ask-veto]");
    const draft = "Проверь этот диапазон",
      field = l(".v10-composer input");
    await field.fill(draft);
    await settle();
    await shot("quick-ask");
    const original = await snapshot();
    await size(768, 884);
    assert.equal(await field.inputValue(), draft);
    await shot("fold-copilot");
    await size(344, 882);
    assert.equal(await field.inputValue(), draft);
    assert.equal((await snapshot())[1], original[1]);
    await field.blur();
    await size(768, 884);
    for (const section of ["intelligence", "decisions", "live"]) {
      await nav(section);
      await shot("fold-" + section);
    }
    await nav("chart");
    await size(844, 390);
    await fit("landscape");
    await shot("landscape");
    await size(390, 844);
    await click(".vi-nav .vi-nav-menu");
    await click("#veto-platform-menu .veto-appearance-toggle");
    assert.equal(await l("[data-terminal]").getAttribute("data-theme"), "light");
    if (await l(".veto-appearance-toggle:visible").isVisible()) await page.keyboard.press("Escape");
    await settle();
    await shot("mobile-light");
  },
);

await run(
  "inspector",
  true,
  async ({ page, l, open, shot, size, box, click, settle, snapshot }) => {
    await open("ru", true);
    await shot("mobile-replay");
    const b = await box(),
      cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: b.x + b.width * 0.35, y: b.y + b.height * 0.4, id: 1 }],
    });
    await settle(720);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await settle();
    const ribbon = l("[data-v21-candle-ribbon]");
    const close = await ribbon.getAttribute("data-close-time");
    assert.ok(Number(close) <= cut);
    await click(".v21-ribbon-expand");
    await shot("inspector");
    await size(320, 760);
    const clipped = await ribbon.evaluate((r) => {
      const bounds = r.getBoundingClientRect();
      return Array.from(r.querySelectorAll("button")).filter((node) => {
        const b = node.getBoundingClientRect();
        return b.left < bounds.left - 1 || b.right > bounds.right + 1 || node.scrollWidth > node.clientWidth + 1;
      }).map((node) => node.getAttribute("aria-label") || node.textContent);
    });
    assert.deepEqual(clipped, [], "All candle actions fit the narrow cover");
    await shot("inspector-320");
    await size(768, 884);
    assert.equal(await ribbon.getAttribute("data-close-time"), close);
    await shot("fold-inspector");
    await page.goBack();
    await settle();
    assert.equal(await l("[data-v20-candle-inspector]").isVisible(), false);
    assert.equal(await ribbon.getAttribute("data-close-time"), close);
    await click(".v21-ribbon-expand");
    await click(".v20-candle-heading button");
    await click(".vt-transport button:nth-child(2)");
    assert.equal(Number((await snapshot())[2]), cut + 14400000);
    await shot("fold-replay-step");
  },
);

await run("extended", false, async ({ l, open, shot, size, fit, click, type, settle }) => {
  await open("ru");
  await click("[data-ask-veto]");
  await type(".v10-composer input", "Переключи на 8H");
  await l('[data-vcp-extended-research="8h"] [data-vcp-extended-state=ready]').waitFor({
    timeout: 22000,
  });
  await settle();
  await shot("eight-hour");
  for (const width of [390, 320]) {
    await size(width, 844);
    await fit("8H-" + width);
    await shot("eight-hour-" + width);
    const overlap = await l("[data-vcd-research-command]").evaluate((e) => {
      const rects = Array.from(e.children, (c) => c.getBoundingClientRect());
      return rects.some((r, i) =>
        rects
          .slice(i + 1)
          .some(
            (s) =>
              Math.min(r.right, s.right) > Math.max(r.left, s.left) + 1 &&
              Math.min(r.bottom, s.bottom) > Math.max(r.top, s.top) + 1,
          ),
      );
    });
    assert.ok(!overlap, "8H controls overlap at " + width);
  }
});
await browser.close();
if (report.errors.length) process.exitCode = 1;
