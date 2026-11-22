import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const base = process.env.VETO_QA_BASE ?? "http://127.0.0.1:4812";
const baseline = process.env.VETO_QA_BASELINE;
const screens = process.env.VETO_QA_SCREEN_DIR;
const axe = process.env.VETO_QA_AXE_PATH;
const storageKey = "sb-zomtqhwbkzvgbaxfzxvs-auth-token";
const expiresAt = Math.floor(Date.now() / 1_000) + 3_600;
const member = {
  id: "00000000-0000-4000-8000-000000000001", email: "archive-qa@example.invalid",
  email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {},
  aud: "authenticated", role: "authenticated", created_at: "2026-01-01T00:00:00Z",
};
const authToken = "eyJhbGciOiJIUzI1NiJ9." +
  Buffer.from(JSON.stringify({ sub: member.id, exp: expiresAt })).toString("base64url") + ".fixture";
const reason = "Integration test ledger reason.";
const helixReason = "QA rationale to verify that the complete stored reason can be read from the timeline. ".repeat(4).trim();
const fixtureDay = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
const observed = fixtureDay + "T14:00:00Z";
const recorded = fixtureDay + "T14:01:00Z";
// These isolated fixtures exercise parsing and interaction. Screenshots use only the empty ledger.
const ledger = {
  mode: "FORWARD_PAPER", runs: [{
    id: "qa-run", public_observer: false, symbol: "BTC", strategy: "MOMENTUM",
    risk_mode: "conservative", status: "RISK_HALTED", last_decision: "HALT", last_reason: reason,
    created_at: observed, initial: "1000", cash: "985", qty: "0", equity: "985",
    realized: "-15", fees: "1", high_water: "1000", last_price: "60000",
    last_observed_at: observed, fills: [], ticks: [
      { slot: "latest", observed_at: observed, recorded_at: recorded, decision: "HALT", reason, market_price: "60000", equity_usd: "985" },
      { slot: "earlier", observed_at: fixtureDay + "T13:00:00Z", recorded_at: fixtureDay + "T13:01:00Z", decision: "WAIT", reason, market_price: "60100", equity_usd: "998" },
    ],
  }],
};
const noLedger = { mode: "FORWARD_PAPER", runs: [] };
const helixRun = {
  id: "helix-qa", owner_user_id: member.id, symbol: "BTC", status: "RUNNING", sequence: 2,
  last_exchange_at: observed, updated_at: recorded,
  state_jsonb: { runId: "helix-qa", ownerId: member.id, symbol: "BTC", status: "RUNNING", sequence: 2 },
};
const helixTick = {
  run_id: helixRun.id, ordinal: 2, captured_at: recorded, exchange_at: observed, chain_hash: "a".repeat(64),
  event_jsonb: { mode: "FORWARD_PAPER_ONLY", action: "WAIT", reason: helixReason },
};
const sizes = [
  [320, 700], [360, 820], [375, 812], [390, 844], [430, 932], [600, 900],
  [700, 900], [720, 748], [748, 720], [820, 900], [1024, 768], [1440, 900],
];

const browser = await chromium.launch({
  executablePath: process.env.VETO_QA_CHROMIUM,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const headers = {
  "access-control-allow-origin": "*", "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,OPTIONS",
};

async function visit(origin, width, height, { locale, theme, motion, withData = false, withMarket = true, isBaseline = false, savedSymbols = [] }) {
  const context = await browser.newContext({
    locale: locale === "ru" ? "ru-RU" : "en-US", viewport: { width, height },
    hasTouch: width < 900, reducedMotion: motion,
  });
  let privateReads = 0;
  let foreignPaper = false;
  let unavailablePaper = false;
  let unexpectedOwner = false;
  let unauthorizedWrites = 0;
  let marketReads = 0;
  let snapshotUnavailable = true;
  await context.addInitScript(({ member, authToken, expiresAt, storageKey, locale, theme, withMarket }) => {
    localStorage.setItem(storageKey, JSON.stringify({
      access_token: authToken, refresh_token: "qa", token_type: "bearer", expires_at: expiresAt, user: member,
    }));
    localStorage.setItem("veto-locale", locale);
    localStorage.setItem("veto-intelligence-appearance", theme);
    if (withMarket) localStorage.setItem("veto-charts-workspace-v10", JSON.stringify({ symbol: "BTC", interval: "4h" }));
  }, { member, authToken, expiresAt, storageKey, locale, theme, withMarket });
  await context.addInitScript(() => {
    window.qaLargestPaint = null;
    window.qaLayoutShift = 0;
    new PerformanceObserver(list => { window.qaLargestPaint = list.getEntries().at(-1)?.startTime ?? null; })
      .observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.qaLayoutShift += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await context.routeWebSocket("**/*", socket => socket.close());
  await context.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin) {
      if (url.pathname === "/api/vc-billing/membership") return route.fulfill({ status: 503 });
      if (url.pathname === "/api/eye-lite-market") {
        assert.equal(url.search, "", "saved markets stay in the browser");
        assert.equal(request.method(), "GET");
        marketReads++;
        if (snapshotUnavailable) return route.fulfill({ status: 503 });
        const observedAt = Date.now();
        return route.fulfill({ json: { source: "Hyperliquid", status: "READY", upstreamStatus: "CURRENT", observedAt,
          disclosure: "mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive",
          markets: ["BTC", "ETH"].map(symbol => ({symbol, markPx: 2000, change24hPct: 1.25,
            volume24hUsd: 1000, openInterestUsd: 300, fundingRate: 0,
            priceObservedAt: observedAt, realizedVol24hPct: null, volObservedAt: null})) } });
      }
      if (request.method() !== "GET" && request.method() !== "HEAD") {
        unauthorizedWrites++;
        return route.abort();
      }
      return route.continue();
    }
    if (url.origin === "https://api.hyperliquid.xyz" && savedSymbols.includes("ETH")) {
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      const data = request.postDataJSON();
      if (data?.type === "meta") return route.fulfill({ json: { universe: [{ name: "ETH" }] }, headers });
      if (data?.type === "spotMeta") return route.fulfill({ json: { tokens: [], universe: [] }, headers });
      if (data?.type === "perpDexs") return route.fulfill({ json: [], headers });
      if (data?.type === "candleSnapshot" && data.req.coin === "ETH" && data.req.interval === "1h") {
        const span = 3_600_000;
        const first = Math.ceil(data.req.startTime / span) * span;
        const last = Math.floor(data.req.endTime / span) * span;
        const json = [];
        for (let t = first; t <= last; t += span) {
          const c = 2000 + (t / span) % 500;
          json.push({ s: "ETH", i: "1h", t, T: t + span - 1, o: String(c),
            c: String(c), h: String(c + 1), l: String(c - 1), v: "10", n: 5 });
        }
        return route.fulfill({ json, headers });
      }
    }
    if (url.hostname !== "zomtqhwbkzvgbaxfzxvs.supabase.co") return route.abort();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const json = payload => route.fulfill({ json: payload, headers });
    const path = url.pathname;
    if (path === "/auth/v1/user") {
      return json(unexpectedOwner ? { ...member, id: "00000000-0000-4000-8000-000000000002" } : member);
    }
    if (path.endsWith("/vc_profiles")) return json(request.method() === "POST" ? null : { display_name: "QA", locale });
    if (path.endsWith("/vc_watchlist")) return json(savedSymbols.map(symbol => ({symbol})));
    if (path.endsWith("/vc_entitlements")) return json({ user_id: member.id, tier: "FREE", active_until: null });
    if (path.endsWith("/vc_billing_memberships")) return json(null);
    if (path.endsWith("/veto_chart_paper_dashboard")) {
      privateReads++;
      if (unavailablePaper) return route.fulfill({ status: 503, json: { message: "internal QA detail" }, headers });
      if (foreignPaper) return json({ ...ledger, runs: [{ ...ledger.runs[0], public_observer: true }] });
      return json(withData ? ledger : noLedger);
    }
    if (request.method() !== "GET") {
      unauthorizedWrites++;
      return route.abort();
    }
    if (path.endsWith("/vc_helix_paper_runs")) return json([helixRun]);
    if (path.endsWith("/vc_helix_paper_ticks")) return json([helixTick]);
    if (path.endsWith("/vc_helix_paper_risk_snapshots")) return json([]);
    if (/vc_helix_(operator_actions|paper_funding_events)$/.test(path)) return json([]);
    return route.fulfill({ status: 404, headers });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(origin + "/account");
  const pulse = page.locator("[data-v125-pulse]");
  await page.locator('[data-v125-pulse="' + (withData ? "ready" : "empty") + '"]').waitFor();
  assert.equal(await pulse.getAttribute("data-v125-pulse"), withData ? "ready" : "empty");
  assert.equal(await page.locator("html").getAttribute("data-veto-appearance"), theme);
  const overview = page.locator("[data-veto-member-command]");
  if (!isBaseline) {
    assert.equal(await overview.getByRole("heading", { level: 1 }).innerText(),
      locale === "ru" ? "С возвращением, QA" : "Welcome back, QA");
    assert.equal(await overview.getByText(member.email, { exact: true }).count(), 0);
    const link = overview.getByRole("link", { name: /Resume chart|Вернуться к графику|Open Charts|Открыть графики/ });
    const linkUrl = new URL(await link.getAttribute("href"), origin);
    assert.match(linkUrl.pathname, /^\/veto-charts\/?$/);
    assert.equal(linkUrl.searchParams.get("market"), withMarket ? "BTC" : null);
    assert.equal(linkUrl.searchParams.get("interval"), withMarket ? "4h" : null);
    const duration = await overview.locator(".ve-mark").evaluate(mark => getComputedStyle(mark).animationDuration);
    assert.equal(duration, motion === "reduce" ? "0s" : "0.18s");
    const sized = await overview.locator("a, button").evaluateAll(elements =>
      elements.every(element => element.getBoundingClientRect().height >= 44));
    assert.equal(sized, true);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  assert.deepEqual(errors, []);
  return {
    context, page, pulse, overview, errors,
    privateReads: () => privateReads, writes: () => unauthorizedWrites,
    marketReads: () => marketReads, restoreMarketSnapshot: () => { snapshotUnavailable = false; },
    setForeign: () => { foreignPaper = true; }, setUnavailable: () => { unavailablePaper = true; },
    setUnexpectedOwner: () => { unexpectedOwner = true; },
  };
}

async function metrics(page) {
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(() => {
    const local = performance.getEntriesByType("resource").filter(entry => {
      const url = new URL(entry.name);
      return url.origin === location.origin && /\.(js|css)$/.test(url.pathname);
    });
    return {
      lcpMs: Math.round(window.qaLargestPaint ?? 0), cls: Number(window.qaLayoutShift.toFixed(3)),
      resourceCount: local.length, encodedBytes: local.reduce((total, entry) => total + entry.encodedBodySize, 0),
      paperTopPx: Math.round(document.querySelector("[data-v125-pulse]").getBoundingClientRect().top),
    };
  });
}

try {
  if (screens) await mkdir(screens, { recursive: true });
  let combinations = 0;
  const receipts = [];
  for (const [width, height] of sizes) {
    for (const theme of ["dark", "light"]) {
      for (const locale of ["en", "ru"]) {
        const motion = locale === "ru" ? "reduce" : "no-preference";
        const result = await visit(base, width, height, { locale, theme, motion });
        const { page, overview, context } = result;
        if (screens && ((width === 1440 && theme === "dark" && locale === "en") ||
          (width === 360 && theme === "light" && locale === "ru"))) {
          await page.screenshot({ path: screens + "/after-" + width + ".png", animations: "disabled" });
        }
        if (theme === "dark" && locale === "en" && (width === 1440 || width === 360)) {
          receipts.push({ build: "candidate", width, ...(await metrics(page)), privateReads: result.privateReads() });
          if (axe) {
            await page.addScriptTag({ path: axe });
            const violations = await page.evaluate(async () =>
              (await window.axe.run("[data-veto-member-command]", {
                runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
              })).violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) })),
            );
            assert.deepEqual(violations, []);
          }
        }
        if (width === 360 && theme === "dark" && locale === "en") {
          const chooser = page.locator(".vi-member-select summary");
          await chooser.focus();
          await chooser.press("Enter");
          assert.equal(await chooser.locator("..").getAttribute("open"), "");
          await chooser.press("Escape");
          assert.equal(await chooser.locator("..").getAttribute("open"), null);
          assert.equal(await chooser.evaluate(el => document.activeElement === el), true);
          await overview.getByRole("button", { name: /Saved markets/ }).click();
          assert.match(page.url(), /view=watchlist/);
          await page.goBack();
          await overview.getByRole("heading", { name: "Welcome back, QA" }).waitFor();
        }
        assert.equal(result.writes(), 0);
        await context.close();
        combinations++;
      }
    }
  }
  if (baseline) {
    for (const [width, height, theme, locale] of [[1440, 900, "dark", "en"], [360, 820, "light", "ru"], [360, 820, "dark", "en"]]) {
      const before = await visit(baseline, width, height, { locale, theme, motion: "reduce", isBaseline: true });
      if (screens && (width === 1440 || locale === "ru")) {
        await before.page.screenshot({ path: screens + "/before-" + width + ".png", animations: "disabled" });
      }
      if (locale === "en") receipts.push({ build: "baseline", width, ...(await metrics(before.page)), privateReads: before.privateReads() });
      await before.context.close();
    }
  }
  const fallback = await visit(base, 390, 844, { locale: "en", theme: "dark", motion: "reduce", withMarket: false });
  await fallback.context.close();
  const saved = await visit(base, 344, 842, { locale: "en", theme: "light", motion: "reduce", savedSymbols: ["ETH", "UNLISTED"] });
  const brief = saved.page.locator(".ve-market-brief");
  assert.equal(saved.marketReads(), 0);
  await brief.locator("summary").press("Enter");
  await brief.getByText("Source unavailable", {exact: true}).waitFor();
  saved.restoreMarketSnapshot();
  await brief.getByRole("button", {name: "Refresh snapshot"}).click();
  const quote = brief.getByRole("list", {name: "Saved Hyperliquid markets"});
  await quote.waitFor();
  assert.equal(await quote.getByRole("link").count(), 1);
  assert.equal(await quote.getByRole("link").getAttribute("href"), "/veto-charts?market=ETH&interval=1h&view=changes");
  await quote.getByText("+1.25% · 24 h", {exact: true}).waitFor();
  assert.equal(await brief.locator("time").count(), 1);
  assert.equal(await saved.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  assert.equal(saved.marketReads(), 2);
  assert.equal(saved.writes(), 0);
  await brief.getByLabel("Compare closed candles").selectOption("ETH");
  const asset = saved.page.getByRole("region", {name: "Asset intelligence"});
  await asset.getByText("Comparable closes", {exact: true}).waitFor();
  const dailyReplay = await asset.getByRole("link", {name: "Replay comparison candle"}).getAttribute("href");
  await asset.getByRole("button", {name: "7d"}).click();
  const replay = asset.getByRole("link", {name: "Replay comparison candle"});
  const weeklyReplay = await replay.getAttribute("href");
  assert.notEqual(weeklyReplay, dailyReplay);
  assert.match(weeklyReplay, /^\/veto-charts\?market=ETH&interval=1h&at=\d+$/);
  if (screens) await asset.screenshot({path: screens + "/market-comparison-7d.png", animations: "disabled"});
  await replay.click();
  await saved.page.getByText("Historical replay", {exact: true}).first().waitFor();
  const expected = new URL(weeklyReplay, base).searchParams.get("at");
  assert.equal(await saved.page.locator("svg[data-bars][data-end]").getAttribute("data-end"), expected);
  assert.equal(await saved.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  await saved.page.getByRole("button", {name: "Return to current chart"}).click();
  await saved.page.locator(".v10-mobile-dock").getByRole("button", {name: "More", exact: true}).click();
  const navAsset = saved.page.getByRole("link", {name: "Asset intelligence"});
  assert.equal(await navAsset.getAttribute("href"), "/account?view=asset&market=ETH&interval=1h");
  await navAsset.click();
  await saved.page.getByRole("region", {name: "Asset intelligence"}).getByText("Comparable closes").waitFor();
  assert.equal(await saved.page.getByRole("link", {name: "Open chart", exact: true}).getAttribute("href"), "/veto-charts?market=ETH&interval=1h");
  await saved.context.close();

  const scenario = await visit(base, 360, 820, { locale: "en", theme: "light", motion: "reduce", withData: true });
  const { page, pulse, context } = scenario;
  const changes = page.getByRole("region", { name: "What changed in Paper?" });
  await changes.getByText("The available records show no decision changes or simulated fills in this window.").waitFor();
  await changes.getByRole("button", { name: "7 days" }).press("Enter");
  const eventLink = changes.getByRole("link", { name: /WAIT → HALT/ });
  assert.match(await eventLink.getAttribute("href"), /view=bots&run=qa-run$/);
  assert.equal(await eventLink.locator("time").getAttribute("datetime"), new Date(recorded).toISOString());
  assert.equal(await changes.locator("li").count(), 1);
  if (screens) await changes.screenshot({ path: screens + "/paper-window-fixture.png", animations: "disabled" });
  await eventLink.click();
  await page.locator('[data-vc210-bot-mode="paper"]').waitFor();
  assert.match(page.url(), /view=bots&run=qa-run$/);
  await page.goto(base + "/account");
  const disclosure = pulse.locator("summary", { hasText: "Why this decision?" });
  await disclosure.press("Enter");
  assert.equal(await pulse.getByText(reason, { exact: true }).isVisible(), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);

  await page.goto(base + "/account?view=portfolio");
  const slider = page.getByRole("slider", { name: "Ledger observation" });
  await slider.waitFor();
  assert.match(await slider.getAttribute("aria-valuetext"), /2:00 PM UTC · \$985\.00/);
  await slider.press("ArrowLeft");
  assert.match(await slider.getAttribute("aria-valuetext"), /1:00 PM UTC · \$998\.00/);
  assert.equal(await page.locator(".ve-equity-reading time").getAttribute("datetime"), fixtureDay + "T13:00:00Z");
  assert.equal(await pulse.getByText("1.50%", { exact: true }).isVisible(), true);
  if (axe) {
    await page.addScriptTag({ path: axe });
    const violations = await page.evaluate(async () =>
      (await window.axe.run(".ve-paper", {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
      })).violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) })),
    );
    assert.deepEqual(violations, []);
  }

  await page.goto(base + "/account?view=risk");
  const paperRisk = page.locator("[data-paper-risk-snapshot]");
  await paperRisk.getByText("Hypothetical scenario", {exact: true}).waitFor();
  await paperRisk.getByText("1.50%", {exact: true}).waitFor();
  await paperRisk.getByText(reason, {exact: false}).waitFor();
  await paperRisk.getByRole("spinbutton", {name: "Price change, %"}).fill("10");
  assert.match(await paperRisk.getByText("Change in simulated PnL", {exact: false}).innerText(), /\$0\.00/);
  assert.match(await paperRisk.getByRole("link", {name: "Open Paper run"}).getAttribute("href"), /view=bots&run=qa-run$/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);

  await page.goto(base + "/helix-private?view=intelligence");
  const helixDisclosure = page.locator(".vhc-event-reason summary", { hasText: "Show rationale" });
  await helixDisclosure.waitFor({ timeout: 8_000 }).catch(async error => {
    throw new Error(await page.locator("[data-helix-command-center]").innerText(), { cause: error });
  });
  await helixDisclosure.press("Enter");
  assert.equal(await page.getByText(helixReason, { exact: true }).isVisible(), true);
  assert.deepEqual(await page.locator(".vhc-event time").evaluateAll(times =>
    times.map(time => time.getAttribute("datetime"))), [recorded, observed]);
  const timelineFilter = page.getByRole("group", {name: "HELIX decision filter"});
  await timelineFilter.getByRole("button", {name: "Risk halts"}).click();
  await page.getByText("The loaded records contain no events of this type.").waitFor();
  assert.equal(await helixDisclosure.count(), 0);
  await timelineFilter.getByRole("button", {name: "WAIT", exact: true}).click();
  await helixDisclosure.waitFor();
  if (screens) {
    await page.locator(".vhc-panels").screenshot({path: screens + "/after-helix-fixture.png", animations: "disabled"});
  }
  if (axe) {
    await page.addScriptTag({path: axe});
    const violations = await page.evaluate(async () =>
      (await window.axe.run(".vhc-timeline-filter", {
        runOnly: {type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]},
      })).violations.map(({id}) => id),
    );
    assert.deepEqual(violations, []);
  }
  if (screens && baseline) {
    const beforeHelix = await visit(baseline, 360, 820, {
      locale: "en", theme: "light", motion: "reduce", isBaseline: true, withData: true,
    });
    await beforeHelix.page.goto(baseline + "/helix-private?view=intelligence");
    await beforeHelix.page.locator(".vhc-event").waitFor();
    await beforeHelix.page.locator(".vhc-panels").screenshot({
      path: screens + "/before-helix-fixture.png", animations: "disabled",
    });
    await beforeHelix.context.close();
  }

  scenario.setForeign();
  await page.goto(base + "/account");
  await pulse.getByRole("alert").waitFor();
  assert.equal(await disclosure.count(), 0);
  assert.equal(await pulse.getByText("$985.00", { exact: true }).count(), 0);
  scenario.setUnavailable();
  const retry = pulse.getByRole("button", { name: "Retry" });
  await Promise.all([
    page.waitForResponse(response => response.url().endsWith("/veto_chart_paper_dashboard") && response.status() === 503),
    retry.click(),
  ]);
  await pulse.getByRole("alert").waitFor();
  assert.doesNotMatch(await pulse.innerText(), /internal QA detail/);
  scenario.setUnexpectedOwner();
  await Promise.all([
    page.waitForResponse(response => response.url().endsWith("/auth/v1/user")),
    retry.click(),
  ]);
  await pulse.getByRole("alert").filter({ hasText: "Your session changed. Sign in again." }).waitFor();
  assert.deepEqual(scenario.errors, []);
  assert.equal(scenario.writes(), 0);
  await context.close();
  console.log(JSON.stringify({ combinations, axe: Boolean(axe), scenarios: [
    "empty account", "generic chart link", "exact chart resume", "keyboard disclosure", "back navigation",
    "Paper windows and run link", "recorded equity and timestamp", "HELIX filters and timestamps",
    "public observer rejection", "generic error and retry", "owner mismatch", "recorded Paper risk and hypothetical shock", "saved ETH → 7D → exact Replay → More → Asset",
  ], receipts }, null, 2));
} finally {
  await browser.close();
}
