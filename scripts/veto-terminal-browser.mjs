/** Run against a local product build with an accessible public candle feed.
 * REPLAY_CLOSE must be the inclusive close of a verified BTC 4H bar with
 * confirmed zones, a swing, a trendline and 200+ bars before the cutoff.
 * No data interception or application state injection.
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { join } from "node:path";

const root = process.env.GENESIS_URL ?? "http://127.0.0.1:3000";
const out = process.env.OUT ?? "/tmp/veto-browser";
const cut = Number(process.env.REPLAY_CLOSE ?? 1797220799999);
const browser = await chromium.launch(
  process.env.CHROME ? { executablePath: process.env.CHROME } : {},
);
mkdirSync(out, { recursive: true });
const results = {
  revision: process.env.VITE_GIT_SHA,
  engine: browser.version(),
  cut,
  passed: [],
  errors: [],
  screens: [],
};
const widths = [
  320, 321, 322, 323, 324, 325, 326, 327, 328, 344, 390, 784, 820, 1024, 1280, 1440, 2560,
];
const terminal = "/veto-charts?market=BTC&interval=4h&lang=ru";
const plot = ".vcd-workspace-primary svg[data-vcd-perf-snapshot]";
const AI = "[data-veto-ai-id]";
const check = async (name, run) => {
  const p = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
    hasTouch: name === "touch",
    isMobile: name === "touch",
  });
  p.setDefaultTimeout(9500);
  p.on("pageerror", (e) => results.errors.push(name + " · " + e.message.slice(0, 200)));
  const l = (s) => p.locator(s).first();
  const rest = (ms) => p.waitForTimeout(ms);
  const resize = async (width, height = width <= 390 ? 844 : width === 2560 ? 1280 : 900) => {
    await p.setViewportSize({ width, height });
    await rest(190);
  };
  const shot = async (n) => {
    await rest(270);
    await p.screenshot({ path: join(out, n + ".png"), animations: "disabled" });
    results.screens.push(n);
  };
  const go = async (path = terminal) => {
    await p.goto(root + path, { waitUntil: "domcontentloaded", timeout: 40000 });
    if (path.startsWith("/veto-charts")) await l(plot).waitFor({ timeout: 21000 });
    else await l(".vi-studio").waitFor();
    await rest(450);
  };
  const ask = async (q, receipt = true) => {
    const input = l(".v10-composer input");
    await input.fill(q);
    await input.press("Enter");
    if (!receipt) return;
    await p.waitForFunction((q) => {
      const e = document.querySelector("[data-receipt]");
      return e?.textContent.includes(q) && e.dataset.receipt !== "preview";
    }, q);
    const r = l("[data-receipt]");
    return [await r.getAttribute("data-receipt"), await r.textContent()];
  };
  const runAction = async (q) => {
    const [status, text] = await ask(q);
    assert.equal(status, "applied", text);
  };
  const box = async () => {
    await l(plot).scrollIntoViewIfNeeded();
    return await l(plot).boundingBox();
  };
  const clickPlot = async (x, y) => {
    const b = await box();
    await p.mouse.click(b.x + b.width * x, b.y + b.height * y);
    await rest(180);
  };
  const fit = async (name) => {
    const dims = await p.evaluate(() => {
      const c = document.querySelector(".vi-compose button[type=submit]");
      const navs = Array.from(
        document.querySelectorAll(".vi-nav .vc-global-nav__links,.vcd-mobile-dock"),
      )
        .map((n) => n.getBoundingClientRect())
        .filter((r) => r.width && r.height && r.y > innerHeight * 0.65);
      const r = c?.getBoundingClientRect();
      return [
        innerWidth,
        document.documentElement.scrollWidth,
        navs.length,
        !r || r.bottom <= Math.min(innerHeight, ...navs.map((n) => n.top)) + 1,
        r?.bottom,
      ];
    });
    assert.ok(dims[1] <= dims[0] + 1 && dims[2] <= 1 && dims[3], name + JSON.stringify(dims));
  };
  try {
    await run({ p, l, rest, resize, shot, go, ask, runAction, box, clickPlot, fit });
    results.passed.push(name);
    console.log("PASS", name);
  } catch (e) {
    const detail = String(e).slice(0, 400);
    console.log("FAIL", name, detail);
    results.errors.push(name + " · " + detail);
    await shot(name + "-failure").catch(() => {});
  } finally {
    await p.context().close();
  }
};
const selected = (process.env.CHECKS ?? "").split(",").filter(Boolean);
const test = (name, fn) => (selected.length && !selected.includes(name) ? null : check(name, fn));
try {
  await test("journey", async ({ p, l, rest, resize, shot, go, ask, runAction, clickPlot }) => {
    await go();
    await l("[data-v198-desktop-secondary=history]").click();
    const select = l("[data-replay-date]");
    await select.selectOption(String(cut));
    await l("[data-select-range]").click();
    assert.equal(await l(plot).getAttribute("data-vcd-perf-snapshot"), String(cut));
    await clickPlot(0.4, 0.37);
    await clickPlot(0.75, 0.37);
    await l("[data-veto-selected-range]").waitFor();
    await l("[data-ask-veto]").click();
    await runAction("Проанализируй выбранный диапазон");
    await runAction("Покажи мне зону поддержки непосредственно на графике");
    assert.equal(await p.locator(AI).count(), 1);
    await l(".vi-command details summary").click();
    await p.evaluate(() => window.scrollTo(0, 0));
    await shot("btc-support");
    await l("[data-continue-study]").click();
    await l(".vi-studio").waitFor();
    await p.locator(".vi-mode-row button").nth(1).click();
    await l(".vi-compose textarea").fill("Проанализируй выбранный диапазон");
    await l(".vi-compose button[type=submit]").click();
    await l("[data-study-evidence]").waitFor();
    assert.ok((await p.locator(".vi-proof .vi-candle").count()) >= 2);
    await shot("research");
    await resize(784, 880);
    await shot("fold-research");
    await resize(390);
    await shot("mobile-evidence");
    await resize(1440);
    await l("[data-new-study=research]").click();
    await l("[data-study-entry] button[type=submit]").click();
    await l("[data-open-library]").waitFor();
    await l("[data-return-study]").click();
    await l("[data-new-study=hypothesis]").waitFor();
    assert.equal(await l(plot).getAttribute("data-vcd-perf-snapshot"), String(cut));
    assert.equal(await p.locator(AI).count(), 1);
    await l("[data-veto-selected-range]").waitFor();
    await runAction("Теперь сопротивление");
    await runAction("Добавь EMA 200");
    await runAction("Нанеси Fibonacci");
    await runAction("Нарисуй трендовую линию");
    await runAction("Покажи RSI");
    assert.equal(await p.locator(AI).count(), 4);
    await shot("studies");
    await runAction("Убери свои рисунки");
    assert.equal(await p.locator(AI).count(), 0);
    await runAction("Отмени последнее действие");
    assert.equal(await p.locator(AI).count(), 4);
    assert.equal((await ask("Переключи на 8H"))[0], "unavailable");
    await l("[data-new-study=hypothesis]").click();
    for (const [key, v] of Object.entries({
      title: "BTC · 4H",
      condition: "Возврат к нижней границе",
      confirm: "Закрытие над зоной",
      invalidate: "Закрытие ниже зоны",
      horizon: "3 свечи",
    }))
      await l("[data-study-entry] [name=" + key + "]").fill(v);
    await l("[data-study-entry] button[type=submit]").click();
    await l("[data-open-library]").click();
    await l("[data-library] details summary").click();
    assert.equal(await p.locator("[data-library] details").count(), 2);
    assert.match(await l("[data-library] details").innerText(), /3 свечи/);
    await shot("library");
    const [download] = await Promise.all([
      p.waitForEvent("download"),
      l("[data-library] details button:nth-of-type(2)").click(),
    ]);
    assert.equal(await download.failure(), null);
    await p.reload();
    await l(".vi-studio").waitFor();
    assert.equal(await p.locator("[data-library] details").count(), 0);
  });
  await test("terminal", async ({ p, l, rest, resize, shot, go, ask, fit }) => {
    await go(terminal.replace("ru", "en"));
    for (const rail of await p.locator("[data-v13-scenario-rail]").all()) {
      assert.equal(await rail.getAttribute("role"), "group");
      assert.ok(await rail.getAttribute("aria-label"));
    }
    const summaries = p.locator(
      ".v10-panel details:is([data-vcd-volatility-evidence],[data-vcd-volume-evidence],[data-vcd-price-volume]) > summary:visible",
    );
    for (const summary of await summaries.all()) {
      assert.ok((await summary.boundingBox()).height >= 24, "Evidence control is too small");
    }
    await shot("desktop");
    for (const style of ["line", "area", "bars", "candles"]) {
      await l(".vi-chart-actions select").selectOption(style);
      await l(
        style === "candles" ? "[data-candle-geometry]" : "[data-price-style=" + style + "] path[d]",
      ).waitFor({ state: "attached" });
    }
    await l(".vi-nav .veto-appearance-toggle[data-appearance=dark]").click();
    await l("html[data-veto-appearance=light]").waitFor();
    await shot("desktop-light");
    await l(".vi-nav .veto-appearance-toggle[data-appearance=light]").click();
    for (const width of widths) {
      await resize(width);
      await fit("Terminal");
      if ([320, 390, 784, 2560].includes(width)) await shot("terminal-" + width);
    }
    await resize(1440);
    await l("[data-ask-veto]").click();
    await ask("Открой второй график ETH", false);
    await l('[data-vcd-workspace-grid="2"]').waitFor();
    await rest(1100);
    assert.match(await l("[data-vcd-workspace-grid]").textContent(), /ETH/);
    await shot("comparison");
    await l("[data-vcd-layout-selector]").selectOption("4");
    await l('[data-vcd-workspace-grid="4"]').waitFor();
    await shot("four");
    await l("[data-vcd-layout-selector]").selectOption("1");
    await l("[data-ask-veto]").click();
    await ask("Переключи на 8H", false);
    await l('[data-vcp-extended-research="8h"] [data-vcp-extended-state=ready]').waitFor({
      timeout: 17000,
    });
    await shot("eight-hour");
  });
  await test("geometry", async ({ p, l, rest, go, box, clickPlot, shot, runAction }) => {
    await go();
    const b = await box(),
      x = b.x + b.width * 0.55,
      y = b.y + b.height * 0.4;
    const attr = (k) => l(plot).getAttribute(k);
    const bars = await attr("data-bars");
    // A pointer-anchored zoom can itself end before the most recent bar.
    const latest = await attr("data-end");
    await p.mouse.move(x, y);
    await p.mouse.wheel(0, -220);
    await rest(400);
    assert.notEqual(await attr("data-bars"), bars, "wheel zoom");
    const drag = async (x, y, dx, dy) => {
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x + dx, y + dy, { steps: 10 });
      await p.mouse.up();
      await rest(350);
    };
    const prior = await attr("data-end");
    await drag(x, y, 121, 0);
    assert.notEqual(await attr("data-end"), prior, "pan");
    const history = l("[data-viewport-provenance=current-snapshot]");
    await history.waitFor();
    // Read the actual SVG box without scrolling, refocusing, or retrying the drag.
    assert.deepEqual(await l(plot).boundingBox(), b, "history must not displace the plot");
    await drag(b.x + b.width - 20, y, 0, 42);
    assert.equal(await attr("data-vcd-price-scale"), "manual");
    assert.deepEqual(await l(plot).boundingBox(), b, "first scale drag keeps the plot stable");
    await shot("panned-scale");
    await p.mouse.dblclick(b.x + b.width - 20, y);
    await rest(350);
    assert.equal(await attr("data-vcd-price-scale"), "auto");
    await l(".vi-history-info").click();
    await l(".vi-history-explanation:popover-open").waitFor();
    await p.keyboard.press("Escape");
    const zoomed = await attr("data-bars");
    await l(".v10-integrity-return").click();
    await history.waitFor({ state: "detached" });
    assert.equal(await attr("data-end"), latest);
    assert.equal(await attr("data-bars"), zoomed);
    const rail = p.locator("#vcd-drawing-rail-tools button");
    await rail.nth(4).click();
    await rail.nth(2).click();
    await clickPlot(0.45, 0.32);
    const id = await l("[data-drawing-id]").getAttribute("data-drawing-id");
    await rail.nth(5).click();
    await l("[data-drawing-id]").waitFor({ state: "detached" });
    await rail.nth(6).click();
    // A horizontal SVG line has zero bounding box height. Verify its stroke
    // and projected length instead of the DOM visible-box heuristic.
    const line = l("[data-drawing-id] [data-manual-visible-line]");
    await line.waitFor({ state: "attached" });
    assert.ok(
      await line.evaluate(
        (el) => el.getTotalLength() > 100 && getComputedStyle(el).stroke !== "none",
      ),
    );
    await rail.nth(1).click();
    await l("[data-ask-veto]").click();
    await runAction("Hide AI drawings");
    assert.equal(await l("[data-drawing-id]").getAttribute("data-drawing-id"), id);
    await l("[data-v198-desktop-secondary=focus]").click();
    await rest(400);
    await shot("focus");
    await p.keyboard.press("Escape");
  });
  await test("touch", async ({ p, l, go, resize, fit, shot, box, rest }) => {
    await resize(344, 882);
    await go();
    await fit("Outer");
    await shot("outer");
    const cdp = await p.context().newCDPSession(p);
    const b = await box();
    const x = b.x + b.width * 0.42,
      y = b.y + b.height * 0.4;
    const touch = (type, points) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: points.map((dx, id) => ({ x: x + dx, y, id })),
      });
    const before = await l(plot).getAttribute("data-bars");
    await touch("touchStart", [0]);
    for (let n = 10; n <= 80; n += 10) await touch("touchMove", [n]);
    await touch("touchEnd", []);
    await l(".vi-history-info").waitFor();
    await rest(350);
    assert.deepEqual(await l(plot).boundingBox(), b, "history must not displace the touch plot");
    await fit("Mobile history");
    await shot("mobile-history");
    for (const w of [320, 321, 322, 323, 324, 325, 326, 327, 328, 344]) {
      await resize(w, 882);
      const gap = await l(".vcd-workspace-primary .v10-canvas-foot").evaluate((foot) => {
        const latest = foot.querySelector(".v10-integrity-return").getBoundingClientRect();
        const group = foot.querySelector("[data-v85-zoom-controls]").getBoundingClientRect();
        return group.left - latest.right;
      });
      assert.ok(gap >= 0, "Return and scale buttons overlap at " + w + "px");
    }
    await l(".vi-history-info").tap();
    await l(".vi-history-explanation:popover-open").waitFor();
    await p.keyboard.press("Escape");
    await l(".v10-integrity-return").tap();
    await l(".vi-history-info").waitFor({ state: "detached" });
    assert.equal(await l(plot).getAttribute("data-bars"), before);
    await touch("touchStart", [-32, 32]);
    for (let n = 38; n <= 80; n += 7) await touch("touchMove", [-n, n]);
    await touch("touchEnd", []);
    await rest(460);
    assert.notEqual(await l(plot).getAttribute("data-bars"), before, "pinch");
    await touch("touchStart", [0]);
    await rest(610);
    await touch("touchEnd", []);
    await rest(300);
    await shot("long-press");
    await touch("touchStart", [0]);
    await touch("touchCancel", []);
    assert.equal(await p.locator("[data-drawing-id]").count(), 0);
    await l("[data-ask-veto]").click();
    await l(".v10-composer input").fill("Покажи поддержку");
    await shot("quick-ask");
    const last = await l(plot).getAttribute("data-end");
    for (const [w, h] of [
      [784, 880],
      [880, 420],
      [344, 882],
    ]) {
      await resize(w, h);
      await fit("Fold");
      assert.equal(await l(plot).getAttribute("data-end"), last);
      assert.equal(await l(".v10-composer input").inputValue(), "Покажи поддержку");
      await shot("fold-" + w);
    }
    await go(terminal + "&at=" + cut);
    await l('[data-vcd-perf-snapshot="' + cut + '"]').waitFor();
    await l("[data-ask-veto]").tap();
    await l(".v10-composer input").fill("Show support zones");
    await l(".v10-composer button[type=submit]").tap();
    await l("[data-plot-receipt]").waitFor();
    await rest(300);
    assert.equal(await p.locator(AI).count(), 1);
    assert.ok(
      await l(AI).evaluate((mark) => {
        const b = mark.getBoundingClientRect();
        const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
        return !!hit?.closest(".vcd-workspace-primary svg[data-vcd-perf-snapshot]");
      }),
    );
    await shot("mobile-support");
    await l("[data-plot-receipt]").tap();
    await l("[data-receipt=applied]").waitFor();
    await l(".vi-command details summary").tap();
    await l(".vi-command details[open]").waitFor();
    assert.equal(await l(plot).getAttribute("data-vcd-perf-snapshot"), String(cut));
  });
  await test("ai", async ({ p, l, rest, go, resize, shot, fit }) => {
    await go("/veto-ai");
    await shot("intelligence");
    await l(".vi-nav .veto-appearance-toggle[data-appearance=dark]").click();
    await shot("intelligence-light");
    await l(".vi-nav .veto-appearance-toggle[data-appearance=light]").click();
    await go("/veto-ai?lang=ru");
    for (const width of widths) {
      await resize(width);
      await fit("AI");
      if ([320, 390, 784].includes(width)) await shot("ai-" + width);
    }
    await resize(390);
    await l(".vi-compose textarea").fill("7% от 2500");
    await l(".vi-compose button[type=submit]").click();
    assert.match(await l(".vi-scroll article").textContent(), /175/);
    await l("[data-connected]").click();
    await l(".vai").waitFor();
  });
  await test("pwa", async ({ p, l, go, shot }) => {
    await go();
    assert.ok(await p.evaluate(async () => !!(await navigator.serviceWorker.ready).active));
    const manifest = await p.evaluate(async () =>
      (await fetch(document.querySelector("[rel=manifest]").href)).json(),
    );
    assert.equal(manifest.display, "standalone");
    assert.deepEqual(await p.evaluate(() => caches.keys()), []);
    await p.context().setOffline(true);
    await l(".vi-offline").waitFor();
    const r = await p.reload();
    assert.equal(r.status(), 503);
    assert.match(await p.locator("body").innerText(), /Нет подключения/);
    await shot("offline");
    await p.context().setOffline(false);
  });
} finally {
  await browser.close();
  writeFileSync(join(out, "terminal-results.json"), JSON.stringify(results, null, 2));
}
assert.deepEqual(results.errors, []);
