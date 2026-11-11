import assert from "node:assert/strict";

/** Actual public journey: landing -> terminal. Never mounts a test-only chart. */
export async function openChartsFromLanding(page, origin) {
  await page.goto(origin + "/");
  await page.locator('[data-v86-landing="true"]').waitFor();
  assert.equal(await page.locator("svg.v10-chart").count(), 0, "landing does not start a hidden chart");
  await page.locator('a[href="/veto-charts"]').first().click();
  assert.equal(new URL(page.url()).pathname.replace(/\/$/, ""), "/veto-charts");
  await page.locator("svg.v10-chart").waitFor();
}

/** V79 paints one real observed candle per M...Z body subpath, in two batches. */
export async function observedCandlePaints(chart) {
  return chart.locator('[data-candle-geometry][data-v79-batched="true"] path').evaluateAll(paths => {
    const bodies = paths.filter(p => p.getAttribute("fill") !== "none" && p.getAttribute("d"));
    return {colors: bodies.map(p => getComputedStyle(p).fill),
      candles: bodies.reduce((sum, p) => sum + (p.getAttribute("d").match(/M/g) || []).length, 0)};
  });
}

/** Click an actual visible filled candle body using current DOM geometry.
 * Batched marks intentionally have pointer-events:none; the SVG owns hit testing.
 */
export async function clickObservedCandle(page, chart) {
  const point = await chart.evaluate(svg => {
    const matrix = svg.getScreenCTM();
    if (!matrix) return null;
    for (const path of svg.querySelectorAll('[data-candle-geometry][data-v79-batched="true"] path')) {
      if (path.getAttribute("fill") === "none") continue;
      for (const body of (path.getAttribute("d") || "").split("Z")) {
        const m = body.match(/M([\d.e+-]+) ([\d.e+-]+)H([\d.e+-]+)A[^V]+V([\d.e+-]+)/);
        if (!m) continue;
        const local = new DOMPoint((Number(m[1]) + Number(m[3])) / 2, (Number(m[2]) + Number(m[4])) / 2);
        if (!path.isPointInFill(local)) continue;
        const screen = local.matrixTransform(matrix), target = document.elementFromPoint(screen.x, screen.y);
        if (target?.closest("svg.v10-chart") !== svg || target.closest("[data-object-id],[data-drawing-id],[data-v13-scenario-hit]")) continue;
        return {x: screen.x, y: screen.y};
      }
    }
    return null;
  });
  assert.ok(point, "a visible observed candle body must remain reachable by actual hit testing");
  await page.mouse.click(point.x, point.y);
}
