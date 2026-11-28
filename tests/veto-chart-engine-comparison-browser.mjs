import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const origin = "http://127.0.0.1:4310";
const dist = new URL("../dist/charts-review/", import.meta.url).pathname;
const output = new URL("../dist/chart-engine-comparison-evidence/", import.meta.url).pathname;
const barLimit = Number(process.env.VETO_CHART_QA_BARS ?? (process.env.VETO_DEEP_CHART_QA === "1" ? 3000 : 240));
assert.ok([240,1000,3000].includes(barLimit),"Real-provider QA permits only 240, 1000 or 3000 bars");
const historyQuery=barLimit===3000?"&history=deep":barLimit===1000?"&history=medium":"";
const source = "https://api.hyperliquid.xyz/info";
const endTime = Date.now();
const requestBody = JSON.stringify({
  type: "candleSnapshot",
  req: { coin: "BTC", interval: "1h", startTime: endTime - barLimit * 3_600_000, endTime },
});
const response = await fetch(source, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  signal: AbortSignal.timeout(20_000),
  body: requestBody,
});
assert.equal(response.status, 200, "Historical source is required for this QA run");
const raw = await response.json();
assert.ok(Array.isArray(raw) && raw.length >= barLimit && raw.every(row => row.s === "BTC" && row.i === "1h"));
const sourceDigest = createHash("sha256").update(JSON.stringify(raw)).digest("hex");

await mkdir(output, { recursive: true });
const executablePath = process.env.VETO_BROWSER_EXECUTABLE;
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
});
const outcomes = [];

async function measureFrames(page, action) {
  await page.evaluate(() => {
    const probe = { frames: [], inputSamples: [], pendingInput: null, start: performance.now(), id: 0, onInput: null };
    probe.onInput = () => { if (probe.pendingInput === null) probe.pendingInput = performance.now(); };
    window.addEventListener("pointermove", probe.onInput, {capture:true,passive:true});
    window.addEventListener("wheel", probe.onInput, {capture:true,passive:true});
    const tick = (now) => {
      probe.frames.push(now);
      if (probe.pendingInput !== null) {
        probe.inputSamples.push(Math.max(0,performance.now()-probe.pendingInput));
        probe.pendingInput=null;
      }
      probe.id = requestAnimationFrame(tick);
    };
    window.vetoEngineFrameProbe = probe;
    probe.id = requestAnimationFrame(tick);
  });
  await action();
  return page.evaluate(() => {
    const { frames, inputSamples, start, id, onInput } = window.vetoEngineFrameProbe;
    cancelAnimationFrame(id);
    window.removeEventListener("pointermove",onInput,true);
    window.removeEventListener("wheel",onInput,true);
    delete window.vetoEngineFrameProbe;
    const elapsedMs=performance.now()-start;
    const intervals=frames.slice(1).map((stamp,index)=>stamp-frames[index]).sort((a,b)=>a-b);
    const percentile=(values,p)=>values.length?Math.round(values[Math.ceil(values.length*p)-1]*10)/10:null;
    inputSamples.sort((a,b)=>a-b);
    return {fps:elapsedMs>0?Math.round(frames.length*10000/elapsedMs)/10:null,
      frameCount:frames.length,elapsedMs:Math.round(elapsedMs),frameP95Ms:percentile(intervals,.95),
      inputToNextRafP95Ms:percentile(inputSamples,.95),inputSampleCount:inputSamples.length,
      longFrameRatioPct:intervals.length?Math.round(1000*intervals.filter(ms=>ms>33.34).length/intervals.length)/10:null};
  });
}

try {
  for (const [width, height] of [[1440, 900], [820, 900], [700, 850], [390, 844], [320, 720]]) {
    const ctx = await browser.newContext({
      viewport: { width, height }, isMobile: width < 500, hasTouch: width <= 820,
    });
    let requests = 0;
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin === origin) {
        const path = url.pathname.startsWith("/assets/") ? url.pathname : "/index.html";
        return route.fulfill({ path: dist + path });
      }
      if (url.href !== source) return route.abort();
      if (route.request().method() === "OPTIONS") {
        return route.fulfill({
          status: 204,
          headers: {
            "access-control-allow-origin": origin,
            "access-control-allow-headers": "content-type",
            "access-control-allow-methods": "POST, OPTIONS",
          },
        });
      }
      const posted = route.request().postDataJSON();
      assert.equal(posted.type, "candleSnapshot");
      assert.equal(posted.req.coin, "BTC");
      assert.equal(posted.req.interval, "1h");
      requests++;
      return route.fulfill({ json: raw, headers: { "access-control-allow-origin": origin } });
    });

    const page = await ctx.newPage();
    const errors = [];
    const telemetry = await ctx.newCDPSession(page);
    await telemetry.send("Performance.enable");
    page.on("pageerror", error => errors.push(error.message));
    const start = performance.now();
    await page.goto(origin + "/veto-chart-engine-comparison?lang=ru" + historyQuery);
    const receipt = page.getByTestId("engine-receipt");
    await receipt.waitFor();
    const receiptText = await receipt.innerText();
    assert.ok(receiptText.startsWith(barLimit + " свечей"), receiptText);
    const objects = page.locator(".veto-engine-evidence button");
    assert.ok(await objects.count() > 0);
    await objects.first().click();
    const selectedObjectId = await objects.first().getAttribute("data-object-id");
    const evidence = page.getByTestId("engine-evidence");
    assert.match(await evidence.innerText(), /Hyperliquid\/candleSnapshot/);

    for (const [engine, name] of [
      ["svg", "VETO SVG"], ["lightweight", "Lightweight Charts"], ["kline", "KLineChart"],
    ]) {
      const switchStart = engine === "svg" ? start : performance.now();
      await page.getByRole("button", { name, exact: true }).click();
      const plot = page.locator(`[data-engine="${engine}"]`);
      const render = engine === "svg" ? plot.locator("svg[data-bars]") : plot.locator('[data-engine-status="ready"] canvas').first();
      await render.waitFor();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const readyMs = Math.round(performance.now() - switchStart);
      assert.equal(await receipt.innerText(), receiptText);
      const original = page.locator('.veto-engine-evidence button[data-object-id="' + selectedObjectId + '" ]');
      if (await original.count()) {
        assert.equal(await original.getAttribute("aria-pressed"), "true");
        assert.equal(await evidence.isVisible(), true);
      } else assert.equal(await evidence.count(), 0, "Evidence inspector cannot expose hidden future object");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.equal(await plot.evaluate(el => {
        const bounds = el.getBoundingClientRect();
        return bounds.left >= -1 && bounds.right <= innerWidth + 1;
      }), true, engine + " plot must fit viewport");
      if (engine === "svg") {
        const shell = plot.locator(".veto-engine-svg-shell");
        assert.equal(await shell.getAttribute("data-theme"), "dark");
        const axis = plot.locator(".v10-axis").first();
        assert.equal(await axis.evaluate(el => getComputedStyle(el).fill), "rgb(184, 184, 188)");
        assert.equal(await plot.locator(".v85-mobile-tools").isVisible(), false);
        for (const control of await plot.locator("[data-v85-zoom-controls] button").all()) {
          const rect = await control.boundingBox();
          assert.ok(rect && rect.x >= -1 && rect.x + rect.width <= width + 1, "Zoom controls fit");
        }
      }
      if (await evidence.count()) assert.equal(await evidence.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true, "Evidence must wrap");

      if (engine === "lightweight") {
        const native = plot.locator(".veto-engine-canvas");
        // A reset is an explicit 120-observed-bar request, independent of CSS
        // width, asynchronous native layout or manual-series initialization.
        await plot.getByRole("button", {name:"Сбросить положение",exact:true}).click();
        await page.waitForFunction(() => document.querySelector('.veto-engine-plot .veto-engine-canvas')?.getAttribute("data-engine-observed-count")==="120");
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        assert.equal(await native.getAttribute("data-engine-observed-count"),"120");
        const end = await native.getAttribute("data-engine-observed-end");
        const alternate = width === 1440 ? 390 : 1440;
        await page.setViewportSize({width:alternate,height});
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
        assert.equal(await native.getAttribute("data-engine-observed-count"),"120","Native resize retains the requested count");
        assert.equal(await native.getAttribute("data-engine-observed-end"),end,"Native resize retains the last observed candle");
        await page.setViewportSize({width,height});
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
        assert.equal(await native.getAttribute("data-engine-observed-count"),"120");
        assert.equal(await native.getAttribute("data-engine-observed-end"),end);
        const toolbar = plot.locator(".veto-engine-native-toolbar");
        assert.equal(await toolbar.getByRole("button").count(), 4);
        for (const control of await toolbar.getByRole("button").all()) {
          const rect = await control.boundingBox();
          assert.ok(rect && rect.width >= 44 && rect.height >= 44 && rect.x >= 0 && rect.x+rect.width <= width+1);
        }
      }
      const counts = await plot.evaluate(el => ({
        dom: el.querySelectorAll("*").length,
        canvases: el.querySelectorAll("canvas").length,
        svgObjects: el.querySelectorAll("[data-object-id]").length,
      }));
      const box = await (engine === "svg" ? render : plot.locator(".veto-engine-canvas")).boundingBox();
      assert.ok(box && box.width > 160 && box.height > 120);
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: output + engine + "-" + width + ".png" });

      const beforeTelemetry = Object.fromEntries((await telemetry.send("Performance.getMetrics")).metrics.map(metric => [metric.name, metric.value]));
      let panFrames = null;
      let zoomFrames = null;
      if (width === 1440) {
        const x = box.x + box.width * 0.4;
        const y = Math.min(box.y + box.height * 0.4, height - 30);
        const range = async () => engine === "svg"
          ? (await render.getAttribute("data-end")) + ":" + (await render.getAttribute("data-bars"))
          : plot.locator(".veto-engine-canvas").getAttribute("data-engine-range");
        const before = await range();
        await page.mouse.move(x, y);
        panFrames = await measureFrames(page, async () => {
          await page.mouse.down();
          await page.mouse.move(x + 180, y, { steps: 30 });
          await page.mouse.up();
        });
        const afterPan = await range();
        assert.notEqual(afterPan, before, engine + " must pan to a new window");
        const observedEnd = Number(await (engine === "svg" ? render.getAttribute("data-end") : plot.locator(".veto-engine-canvas").getAttribute("data-engine-observed-end")));
        assert.ok(Number.isFinite(observedEnd) && observedEnd > 0);
        for (const object of await objects.all()) assert.ok(Number(await object.getAttribute("data-confirmed-at")) <= observedEnd, "Historical inspector must not list future confirmation");
        if (engine === "svg") await page.keyboard.down("Control");
        zoomFrames = await measureFrames(page, async () => {
          for (let step = 0; step < 15; step++) {
            await page.mouse.wheel(0, -40);
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
          }
        });
        if (engine === "svg") await page.keyboard.up("Control");
        assert.notEqual(await range(), afterPan, engine + " must zoom to a new window");
        if (engine === "kline" || engine === "lightweight") {
          const beforeResize = (await range()).split(":").map(Number);
          await page.setViewportSize({ width: 390, height: 844 });
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          const afterResize = (await range()).split(":").map(Number);
          assert.ok(Math.abs(afterResize[1] - beforeResize[1]) <= 1, engine + " right edge after resize");
          assert.ok(Math.abs((afterResize[1] - afterResize[0]) - (beforeResize[1] - beforeResize[0])) <= 2,
            engine + " visible span after resize");
          await page.setViewportSize({ width, height });
        }
      }
      const afterTelemetry = Object.fromEntries((await telemetry.send("Performance.getMetrics")).metrics.map(metric => [metric.name, metric.value]));
      outcomes.push({
        engine, width, height, readyMs, ...counts, panFps:panFrames?.fps??null, zoomFps:zoomFrames?.fps??null, panFrames, zoomFrames,
        browserTaskMs: Math.round(1000 * (afterTelemetry.TaskDuration - beforeTelemetry.TaskDuration)),
        layoutTaskMs: Math.round(1000 * (afterTelemetry.LayoutDuration - beforeTelemetry.LayoutDuration)),
        scriptTaskMs: Math.round(1000 * (afterTelemetry.ScriptDuration - beforeTelemetry.ScriptDuration)),
        jsHeapBytes: Math.round(afterTelemetry.JSHeapUsedSize),
      });
    }
    // Use the latest captured window, rather than a panned historical slice.
    await page.getByRole("button", { name: "VETO SVG", exact: true }).click();
    await page.getByRole("button", { name: "Сбросить положение", exact: true }).click();
    const scenarioButtons = page.getByTestId("engine-scenario");
    if (await scenarioButtons.count()) {
      await scenarioButtons.first().click();
      const details = page.getByTestId("engine-scenario-detail");
      await details.waitFor();
      const expected = await details.innerText();
      assert.match(expected, /Два будущих последовательных закрытия/);
      for (const name of ["Lightweight Charts", "KLineChart"]) {
        await page.getByRole("button", { name, exact: true }).click();
        await page.locator('[data-engine-status="ready"]').waitFor();
        assert.equal(await details.innerText(), expected, "Scenario identity survives renderer change");
        assert.equal(await scenarioButtons.first().getAttribute("aria-pressed"), "true");
      }
      outcomes.push({ width, scenarioFocus: "verified" });
    } else outcomes.push({ width, scenarioFocus: "not available on captured snapshot" });
    await page.getByRole("button", {name:"VETO SVG", exact:true}).click();
    await page.getByRole("button", {name:"Сбросить положение", exact:true}).click();
    await page.getByTestId("review-add-level").click();
    await page.getByTestId("review-add-trend").click();
    const manual = page.getByTestId("review-drawing");
    assert.equal(await manual.count(), 2);
    const priceField = manual.first().locator('input[name="price"]');
    const previousPrice = await priceField.inputValue();
    const editedPrice = String(Number(previousPrice) + 1);
    await priceField.fill(editedPrice);
    await manual.first().getByRole("button", {name:"Применить",exact:true}).click();
    assert.equal(await priceField.inputValue(), editedPrice);
    for (const name of ["Lightweight Charts","KLineChart"]) {
      await page.getByRole("button",{name,exact:true}).click();
      await page.locator('[data-engine-status="ready"][data-engine-manual-count="2"]').waitFor();
      assert.equal(await priceField.inputValue(), editedPrice);
    }
    await page.getByTestId("review-undo").click();
    assert.equal(await priceField.inputValue(), previousPrice);
    await page.getByTestId("review-redo").click();
    assert.equal(await priceField.inputValue(), editedPrice);
    // Explicit on-chart editing: native click on desktop, native touch on Fold-sized viewports.
    for (const name of ["Lightweight Charts","KLineChart"]) {
      await page.getByRole("button",{name,exact:true}).click();
      const primary = page.locator(".veto-engine-plot .veto-engine-canvas");
      await primary.waitFor();
      await page.locator('.veto-engine-plot [data-engine-status="ready"]').waitFor();
      const firstAnchor = manual.first().getByTestId("review-arm-anchor").first();
      await firstAnchor.click();
      await page.getByTestId("review-anchor-armed").waitFor();
      await page.keyboard.press("Escape");
      assert.equal(await page.getByTestId("review-anchor-armed").count(), 0);
      await firstAnchor.click();
      await primary.scrollIntoViewIfNeeded();
      const bounds = await primary.boundingBox();
      assert.ok(bounds);
      const x = bounds.x + bounds.width * .48;
      const y = bounds.y + bounds.height * .32;
      const beforePrice = await priceField.inputValue();
      if (width <= 820) await page.touchscreen.tap(x,y);
      else await page.mouse.click(x,y);
      await page.getByTestId("review-anchor-applied").waitFor();
      assert.notEqual(await priceField.inputValue(), beforePrice);
      await page.getByTestId("review-undo").click();
      assert.equal(await priceField.inputValue(), beforePrice);
      // Actual pointer-captured handle move: one history commit and no viewport pan.
      await manual.first().getByRole("button",{name:"Уровень",exact:true}).click();
      const handle = primary.locator('[data-review-anchor-handle="0"]:visible');
      await handle.waitFor();
      await handle.scrollIntoViewIfNeeded();
      const hb = await handle.boundingBox();
      assert.ok(hb);
      const hx = hb.x + hb.width/2, hy = hb.y + hb.height/2;
      const dragBefore = await priceField.inputValue();
      const rangeBefore = await primary.getAttribute("data-engine-range");
      const moveY = hy > 100 ? hy-28 : hy+28;
      if (width <= 820) {
        await telemetry.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:hx,y:hy,id:0}]});
        await telemetry.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:hx,y:moveY,id:0}]});
        await telemetry.send("Input.dispatchTouchEvent",{type:"touchCancel",touchPoints:[]});
        assert.equal(await priceField.inputValue(),dragBefore,"Cancelled touch must not edit");
        await telemetry.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:hx,y:hy,id:0}]});
        await telemetry.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:hx,y:moveY,id:0}]});
        await telemetry.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      } else {
        await page.mouse.move(hx,hy);
        await page.mouse.down();
        await page.mouse.move(hx,moveY,{steps:8});
        await page.mouse.up();
      }
      await page.waitForFunction(before=>document.querySelector('[data-testid="review-drawing"] input[name="price"]')?.value!==before,dragBefore);
      assert.equal(await primary.getAttribute("data-engine-range"),rangeBefore,"Anchor drag must not pan");
      await page.getByTestId("review-undo").click();
      assert.equal(await priceField.inputValue(),dragBefore,"One drag produces one undo");
      outcomes.push({width, nativeAnchorEdit:name, input:width <= 820 ? "touch" : "mouse",drag:"verified"});
      if (width <= 820) {
        await primary.scrollIntoViewIfNeeded();
        const b = await primary.boundingBox();
        assert.ok(b);
        const cx=b.x+b.width*.38, cy=b.y+b.height*.35;
        const beforePinch=await primary.getAttribute("data-engine-range");
        const points=distance=>[{x:cx-distance,y:cy,id:1},{x:cx+distance,y:cy,id:2}];
        await telemetry.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:points(24)});
        for(let d=30;d<=78;d+=8) await telemetry.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:points(d)});
        await telemetry.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
        await page.waitForFunction(before=>document.querySelector('.veto-engine-plot .veto-engine-canvas')?.getAttribute("data-engine-range")!==before,beforePinch);
        assert.equal(await priceField.inputValue(),dragBefore,"Pinch must not edit manual drawing");
        outcomes.push({width,engine:name,pinch:"verified"});
      }
    }
    // Same-source linked reference follows the observed primary range without a second fetch.
    await page.getByRole("button", {name:"VETO SVG", exact:true}).click();
    await page.getByRole("button", {name:"Сбросить положение", exact:true}).click();
    await page.getByTestId("review-link-toggle").click();
    const reference = page.getByTestId("review-linked-chart").locator('[data-engine-status="ready"]');
    const svgPrimary = page.locator('.veto-engine-plot svg[data-bars]');
    await reference.waitFor();
    const verifyLinked = async () => {
      const end = await svgPrimary.getAttribute("data-end");
      const count = Number(await svgPrimary.getAttribute("data-bars"));
      await page.waitForFunction(({end,count}) => {
        const node = document.querySelector('[data-testid="review-linked-chart"] [data-engine-status="ready"]');
        return node?.getAttribute("data-engine-observed-end") === end &&
          Math.abs(Number(node?.getAttribute("data-engine-observed-count")) - count) <= 1;
      }, {end,count});
    };
    await verifyLinked();
    await page.getByRole("button",{name:"Увеличить масштаб",exact:true}).click();
    await verifyLinked();
    assert.equal(await reference.getAttribute("data-engine-manual-count"), "2");
    await page.getByTestId("review-link-toggle").click();
    assert.equal(await page.getByTestId("review-linked-chart").count(), 0);
    await page.getByRole("button",{name:"KLineChart",exact:true}).click();
    await page.locator('.veto-engine-plot [data-engine-status="ready"]').waitFor();
    await page.getByRole("button", { name: "Replay", exact: true }).click();
    await page.waitForFunction(() => document.querySelector('[data-testid="engine-receipt"]')?.textContent.startsWith("Replay"));
    assert.equal(await page.getByTestId("engine-scenario-detail").count(), 0, "Replay must not show active scenario");
    assert.equal(await page.getByTestId("review-drawing").count(), 0);
    await page.locator('[data-engine-status="ready"][data-engine-manual-count="0"]').waitFor();
    const firstReplay = await receipt.innerText();
    assert.notEqual(firstReplay.split(" · ").at(-1), receiptText.split(" · ").at(-1));
    await page.getByRole("button", { name: "Следующая свеча" }).click();
    assert.notEqual(await receipt.innerText(), firstReplay);
    await page.getByRole("button", { name: "К последней" }).click();
    assert.equal(await receipt.innerText(), receiptText);
    assert.equal(await page.getByTestId("review-drawing").count(), 2);
    await page.locator('[data-engine-status="ready"][data-engine-manual-count="2"]').waitFor();
    assert.equal(requests, 1, "Engine changes reuse the same API snapshot");
    assert.deepEqual(errors, []);
    await ctx.close();
  }
} finally {
  await browser.close();
}
const data = { schema:"veto-engine-benchmark/3",barLimit, source, sourceRows: raw.length, sourceDigest, capturedAt: new Date(endTime).toISOString(),
  measurementScope:"single-run scripted Chromium rAF cadence; input-to-next-rAF is a coalesced main-thread proxy, not presentation latency, GPU FPS or physical-device performance",
  memoryScope:"shared page JavaScript heap; not native memory",longFrameThresholdMs:33.34,outcomes };
await writeFile(output + "benchmark-" + barLimit + ".json", JSON.stringify(data, null, 2) + "\n");
console.log(JSON.stringify(data, null, 2));
