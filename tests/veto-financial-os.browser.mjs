import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const base = process.env.VETO_QA_BASE ?? "http://127.0.0.1:4822";
const baseline = process.env.VETO_QA_BASELINE;
const screens = process.env.VETO_QA_SCREEN_DIR;
const notificationId = "10000000-0000-4000-8000-000000000001";
const notificationClose = Math.floor(Date.now() / 3_600_000) * 3_600_000 - 1;
const browser = await chromium.launch({
  executablePath: process.env.VETO_QA_CHROMIUM,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const sizes = [[320, 740], [344, 842], [360, 820], [375, 812], [390, 844], [430, 932],
  [600, 900], [700, 900], [720, 748], [748, 720], [820, 900], [1024, 768], [1440, 900]];
const now = Date.now();
const hours = { "5m": 300_000, "1h": 3_600_000, "4h": 14_400_000, "1d": 86_400_000 };
const catalog = {
  perp: { universe: [{ name: "BTC" }, { name: "ETH" }, { name: "SOL" }] },
  spot: { tokens: [{ index: 0, name: "USDC" }, { index: 150, name: "HYPE" }],
    universe: [{ index: 107, name: "HYPE/USDC", tokens: [150, 0] }] },
};
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };

// Deterministic transport responses. These exercise the UI in isolation and
// are never shipped, persisted, or represented as observed market evidence.
function candles(interval) {
  const step = hours[interval];
  if (!step) return [];
  const end = Math.floor(now / step) * step;
  return Array.from({ length: 130 }, (_, index) => {
    const t = end - (130 - index) * step;
    const p = 2000 + index / 2 + Math.cos(index / 3) * 3;
    return { t, T: t + step - 1, o: String(p), h: String(p + 12), l: String(p - 9),
      c: String(p + 2), v: "1000", n: 15 };
  });
}

async function open(origin, width, height, locale = "en", theme = "dark", archive = false, account = false) {
  const context = await browser.newContext({
    viewport: { width, height }, locale: locale === "ru" ? "ru-RU" : "en-US",
    hasTouch: width < 900, reducedMotion: "reduce", isMobile: width < 600,
  });
  await context.addInitScript(({locale, theme}) => {
    localStorage.setItem("veto-locale", locale);
    localStorage.setItem("veto-intelligence-appearance", theme);
    localStorage.setItem("veto-terminal-v19-theme", theme);
    localStorage.setItem("veto-charts-workspace-v10", JSON.stringify({ symbol: "BTC", interval: "1d" }));
  }, {locale, theme});
  const owner = {id: "00000000-0000-4000-8000-000000000001", aud: "authenticated",
    role: "authenticated", email: "decision-replay@example.invalid", user_metadata: {}, app_metadata: {}};
  if (archive || account) {
    const exp = Math.floor(now / 1000) + 3600;
    const token = "eyJhbGciOiJIUzI1NiJ9." + Buffer.from(JSON.stringify({sub: owner.id, exp})).toString("base64url") + ".fixture";
    await context.addInitScript(({owner, exp, token}) => {
      localStorage.setItem("sb-zomtqhwbkzvgbaxfzxvs-auth-token", JSON.stringify({
        access_token: token, refresh_token: "qa", token_type: "bearer", expires_at: exp, user: owner,
      }));
    }, {owner, exp, token});
  }
  await context.routeWebSocket("**/*", socket => socket.close({ code: 1000, reason: "Read-only browser QA" }));
  const requests = [];
  let archiveReads = 0;
  let corruptArchive = false;
  let notificationRead = false;
  await context.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const json = data => route.fulfill({ json: data, headers: cors });
    if (url.origin === origin) {
      if (archive && url.pathname === "/api/charts-memory") {
        assert.equal(request.method(), "GET");
        assert.match(request.headers().authorization ?? "", /^Bearer /);
        archiveReads++;
        const anchor_id = "v175-" + "a".repeat(64);
        const close = Date.parse("2026-11-20T08:00:00Z");
        return json({ok: true, v176State: "READY", v176Research: {
          kind: "VETO_CHARTS_OWNER_DECISION_HISTORY_V176", ownerScoped: true,
          sourceTrust: "SERVER_FETCH_NOT_EXCHANGE_ATTESTED", paperLinkEstablished: false, tradePnlAvailable: false,
          decisions: [{anchor_id, instrument_id: "HYPERLIQUID:PERP:BTC", issuer_at_ms: close + 70_000,
            reference_closed_at_ms: close, reference_close: 2000, recorded_at: "2026-11-20T08:01:11Z",
            adaptive_trend_status: "NO_TRADE", adaptive_trend_reason: "CONFIRMATION_REQUIRED",
            confirmed_breakout_status: "NO_TRADE", confirmed_breakout_reason: "CONFIRMATION_REQUIRED"}],
          marks: [{anchor_id, source_closed_at_ms: close + 14_400_000, subsequent_closed_bars: 1,
            source_close: 2080, price_move_pct: 4, observed_at: corruptArchive ? "2026-11-20T11:50:00Z" : "2026-11-20T12:03:00Z"}],
        }});
      }
      if (account && url.pathname === "/api/charts-asset-copilot") {
        assert.equal(request.method(), "POST");
        assert.match(request.headers().authorization ?? "", /^Bearer /);
        assert.deepEqual(request.postDataJSON(), {question:"Summarize the move"});
        return json({intent:"delta"});
      }
      if (url.pathname === "/api/eye-lite-market") {
        const cached = url.searchParams.get("symbol") === "ETH";
        const observedAt = cached ? now - 120_000 : now;
        return json({
          source: "Hyperliquid", observedAt, status: cached ? "PARTIAL" : "READY",
          upstreamStatus: cached ? "LAST_GOOD_UPSTREAM_UNAVAILABLE" : "CURRENT",
          disclosure: "mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive",
          markets: ["BTC", "ETH", "SOL"].map(symbol => ({
            symbol, markPx: 2000, change24hPct: 1, volume24hUsd: 1000, openInterestUsd: 400,
            fundingRate: 0, realizedVol24hPct: cached ? null : 1.1, priceObservedAt: observedAt,
            volObservedAt: cached ? null : now - 600_000,
          })),
        });
      }
      if (url.pathname === "/api/charts-paper-research") {
        return json({ observedAt: now, roundTripCostBps: 10,
          markets: ["BTC", "ETH", "SOL"].map(symbol => ({symbol, state: "PENDING", rows: []})) });
      }
      if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 503, json: {} });
      assert.equal(request.method(), "GET");
      return route.continue();
    }
    if ((archive || account) && url.hostname === "zomtqhwbkzvgbaxfzxvs.supabase.co") {
      if (request.method() === "OPTIONS") return route.fulfill({status: 204, headers: cors});
      if (url.pathname === "/auth/v1/user") return json(owner);
      if (account && url.pathname === "/rest/v1/vc_profiles") return request.method() === "POST"
        ? route.fulfill({ status: 201, headers: cors }) : json({display_name:"QA member",locale:"en"});
      if (account && url.pathname === "/rest/v1/vc_watchlist") return json([]);
      if (account && url.pathname === "/rest/v1/vc_entitlements") return json(null);
      if (account && url.pathname === "/rest/v1/vc_billing_memberships") return json(null);
      if (account && url.pathname === "/rest/v1/rpc/vc_chart_notifications") {
        assert.match(request.headers().authorization ?? "", /^Bearer /);
        const input = request.postDataJSON();
        return json(input.p_unread && notificationRead ? [] : [{
          id: notificationId, market:"ETH", timeframe:"1h", direction:"ABOVE", level:2000, price:2050,
          close_ms:notificationClose, read_at:notificationRead ? new Date(now).toISOString() : null,
          telegram_status:"UNCERTAIN",
        }]);
      }
      if (account && url.pathname === "/rest/v1/rpc/vc_chart_notification_read") {
        assert.match(request.headers().authorization ?? "", /^Bearer /);
        const input = request.postDataJSON();
        assert.equal(input.p_id, notificationId);
        assert.equal(typeof input.p_read, "boolean");
        notificationRead = input.p_read;
        return json(true);
      }
      if (account && url.pathname === "/rest/v1/rpc/veto_chart_paper_dashboard") {
        const time = Math.floor(now / 60_000) * 60_000 - 60_000;
        const runs = ["ETH", "BTC"].map((symbol, i) => ({
          id: "qa-run-" + i, public_observer:false, symbol, strategy:i===0?"MOMENTUM":"BREAKOUT",
          status:"PAUSED", risk_mode:"conservative", created_at:new Date(time-120_000).toISOString(),
          initial:1000,cash:1050,qty:0,equity:1050,high_water:1100,realized:50,fees:3,last_price:2050,
          last_observed_at:new Date(time+2000).toISOString(),last_decision:null,last_reason:null,fills:[],
          ticks:[0, -1].map((minute, n) => ({
            slot:new Date(time+minute*60_000).toISOString(),observed_at:new Date(time+minute*60_000+2000).toISOString(),
            recorded_at:new Date(time+minute*60_000+3000).toISOString(),decision:"WAIT",reason:"qa",
            market_price:2050,equity_usd:n===0?1050:1000,
          })),
        }));
        return json({mode:"FORWARD_PAPER",runs});
      }
    }
    if (url.hostname === "api.hyperliquid.xyz" && url.pathname === "/info") {
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
      const requestBody = request.postDataJSON();
      if (requestBody?.type === "meta") return json(catalog.perp);
      if (requestBody?.type === "spotMeta") return json(catalog.spot);
      if (requestBody?.type === "perpDexs") return json([null]);
      if (requestBody?.type === "allMids") return json({});
      if (requestBody?.type === "metaAndAssetCtxs") return json([catalog.perp,
        catalog.perp.universe.map(() => ({ markPx:"2050",openInterest:"120",funding:"0.0001" }))]);
      if (requestBody?.type === "candleSnapshot") {
        if (archive) return route.fulfill({status: 503, headers: cors});
        const {coin, interval} = requestBody.req;
        requests.push([coin, interval]);
        return json(candles(interval).map(bar => ({...bar, s: coin, i: interval})));
      }
    }
    return route.fulfill({ status: 503, headers: cors });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  return { context, page, requests, errors, archiveReads: () => archiveReads,
    corruptNextArchive: () => { corruptArchive = true; } };
}

async function market(page, symbol, interval) {
  await page.locator("[data-v43-market-picker] summary").filter({hasText: symbol}).waitFor();
  const timeframe = page.getByRole("group", { name: /^(Timeframe|Таймфрейм)$/ });
  await timeframe.getByRole("button", { name: interval.toUpperCase(), exact: true, pressed: true }).waitFor();
}

async function checkWidth(page) {
  assert.equal(await page.evaluate(() => {
    const area = document.querySelector(".v18-market");
    const box = area?.getBoundingClientRect();
    return document.documentElement.scrollWidth <= innerWidth + 1 &&
      (!box || (box.left >= -1 && box.right <= innerWidth + 1));
  }), true);
}

try {
  if (screens) await mkdir(screens, {recursive: true});
  if (baseline) {
    const before = await open(baseline, 1440, 900);
    await before.page.goto(baseline + "/veto-charts?market=ETH&interval=4h");
    await before.page.locator('[data-v27-source-state="ready"]').waitFor();
    await before.page.locator("[data-v43-market-picker] summary").filter({hasText: "BTC"}).waitFor();
    assert.ok(!before.requests.some(([coin]) => coin === "ETH"));
    if (screens) await before.page.screenshot({path: screens + "/before-chart-link.png", animations: "disabled"});
    await before.context.close();
  }
  let combinations = 0;
  for (const [width, height] of sizes) {
    const ru = width === 344 || width === 720 || width === 1024;
    const { context, page, requests, errors } = await open(base, width, height, ru ? "ru" : "en",
      width % 3 === 0 ? "light" : "dark");
    await page.goto(base + "/veto-charts?market=ETH&interval=4h");
    await page.locator('[data-v27-source-state="ready"]').waitFor();
    await market(page, "ETH", "4h");
    assert.ok(requests.some(([coin, interval]) => coin === "ETH" && interval === "4h"));
    assert.ok(!requests.some(([coin]) => coin === "BTC"), "The linked chart must not request the restored BTC default");
    await checkWidth(page);
    if (width === 1440 && screens) {
      await page.screenshot({path: screens + "/after-chart-link.png", animations: "disabled"});
    }
    assert.deepEqual(errors, []);
    await context.close();
    combinations++;
  }

  const discovery = await open(base, 390, 844, "en", "light");
  const page = discovery.page;
  await page.goto(base + "/eye-lite");
  const briefing = page.getByRole("region", {name: "Trader event priorities"});
  const quote = briefing.locator(".vel-trader-quote");
  await quote.getByRole("status").filter({hasText: "Recent snapshot"}).waitFor();
  assert.equal(await quote.locator("time").getAttribute("datetime"), new Date(now).toISOString());
  assert.equal(await briefing.locator(".vel-trader-metric-grid time").getAttribute("datetime"), new Date(now - 600_000).toISOString());
  await briefing.getByRole("button", {name: "ETH", exact: true}).click();
  await quote.getByRole("status").filter({hasText: "Cached observation · source unavailable"}).waitFor();
  assert.equal(await quote.locator("time").getAttribute("datetime"), new Date(now - 120_000).toISOString());
  await briefing.getByText("Requires a full series of 1h closes", {exact: true}).waitFor();
  const compare = briefing.getByRole("link", {name: "Compare in Charts"});
  assert.equal(await compare.getAttribute("href"), "/veto-charts?market=ETH&interval=1h&view=changes");
  assert.equal(await compare.evaluate(link => link.getBoundingClientRect().height >= 44), true);
  if (screens) await compare.locator("..").screenshot({path: screens + "/after-eye-context.png", animations: "disabled"});
  await compare.click();
  const delta = page.locator(".v4-decision-delta");
  await delta.waitFor();
  await market(page, "ETH", "1h");
  await delta.locator(".v4-delta-snapshots").waitFor();
  await delta.getByRole("button", {name: "12 bars"}).press("Enter");
  assert.equal(await delta.getByRole("button", {name: "12 bars"}).getAttribute("aria-pressed"), "true");
  assert.equal(await delta.getByRole("button", {name: "12 bars"})
    .evaluate(button => button.getBoundingClientRect().height >= 44), true);
  assert.equal(await delta.getByRole("button", {name: "12 bars"})
    .evaluate(button => getComputedStyle(button).color), "rgb(245, 245, 246)");
  await checkWidth(page);
  if (screens) await page.screenshot({path: screens + "/after-eye-comparison.png", animations: "disabled"});

  await page.goto(base + "/market-research");
  await page.getByRole("link", {name: "Compare current settled 5M bars · SOL"}).click();
  await delta.waitFor();
  await market(page, "SOL", "5m");

  await page.goto(base + "/");
  const caseStudy = page.locator("#veto-decision");
  const landingReplay = caseStudy.getByRole("link", {name: "See the chart replay"});
  assert.equal(await landingReplay.getAttribute("href"), "#capabilities");
  await landingReplay.click();
  await page.waitForURL(url => url.hash === "#capabilities");
  await page.locator("#capabilities").waitFor();

  await page.goto(base + "/veto-charts?market=%40107&interval=1h");
  await page.locator("[data-v43-market-picker] summary").filter({hasText: "HYPE"}).waitFor();
  await market(page, "HYPE", "1h");
  await page.locator('[data-v27-source-state="ready"]').waitFor();
  assert.ok(discovery.requests.some(([coin]) => coin === "@107"));

  await page.goto(base + "/veto-charts?market=UNKNOWN&interval=4h&view=changes");
  await page.getByText("The exchange catalog could not verify the linked market. Choose a listed instrument.").waitFor();
  assert.equal(await delta.count(), 0);
  assert.ok(!discovery.requests.some(([coin]) => coin === "UNKNOWN"));
  await checkWidth(page);
  assert.deepEqual(discovery.errors, []);
  await discovery.context.close();
  const archive = await open(base, 344, 842, "en", "light", true);
  await archive.page.goto(base + "/veto-charts?market=BTC&interval=4h");
  await market(archive.page, "BTC", "4h");
  await archive.page.getByRole("button", {name: /VETO Strategies/}).click();
  await archive.page.getByText("Data and decision history", {exact: true}).click();
  const memory = archive.page.locator("[data-v176-memory]");
  await memory.locator(":scope > summary").click();
  assert.equal(archive.archiveReads(), 0);
  await memory.getByRole("button", {name: "Load my decision history"}).click();
  await memory.getByText("At the decision", {exact: true}).waitFor();
  await memory.getByText("Reference close (USD)", {exact: true}).waitFor();
  const percentage = memory.getByText("+4.000%", {exact: true});
  assert.equal(await percentage.isVisible(), false);
  await memory.getByText("What happened after the decision", {exact: true}).press("Enter");
  await percentage.waitFor();
  await memory.getByText("Close not recorded yet", {exact: true}).first().waitFor();
  await checkWidth(archive.page);
  if (screens) await memory.screenshot({path: screens + "/decision-replay-fixture.png", animations: "disabled"});
  archive.corruptNextArchive();
  await memory.getByRole("button", {name: "Load my decision history"}).click();
  await memory.getByRole("alert").filter({hasText: "History could not be validated"}).waitFor();
  assert.equal(await percentage.count(), 0);
  assert.equal(archive.archiveReads(), 2);
  assert.deepEqual(archive.errors, []);
  await archive.context.close();
  const account = await open(base, 390, 844, "en", "dark", false, true);
  await account.page.goto(base + "/account?view=asset&market=ETH&interval=4h");
  const evidence = account.page.locator("[data-asset-evidence]");
  await evidence.getByRole("button", {name:"BTC relationship"}).click();
  await evidence.getByText("Correlation of hourly log returns", {exact:true}).waitFor();
  await evidence.getByRole("button", {name:"Funding and positioning"}).click();
  await evidence.getByText(/Hyperliquid\/info:metaAndAssetCtxs/).waitFor();
  const copilot=account.page.locator("[data-asset-copilot]");
  await copilot.getByRole("button", {name:"What changed?"}).click();
  await copilot.getByText(/Hyperliquid \/ candleSnapshot · ETH/).waitFor();
  if (process.env.VETO_QA_REMOTE_INTENT === "1") {
    await copilot.getByLabel("Question").fill("Summarize the move");
    await copilot.getByRole("button", {name:"Identify topic with AI",exact:true}).click();
    await copilot.getByText("AI identified the topic. The answer is computed from candles.",{exact:true}).waitFor();
    await copilot.getByText(/Hyperliquid \/ candleSnapshot · ETH/).waitFor();
  }
  await checkWidth(account.page);
  await account.page.goto(base + "/account?view=portfolio");
  const portfolio=account.page.locator("[data-synchronized-paper-portfolio]");
  await portfolio.getByText("Strategy contribution in this window", {exact:true}).waitFor();
  assert.match(await portfolio.innerText(), /2,100\.00/);
  if (process.env.VETO_QA_NOTIFICATIONS === "1") {
    await account.page.goto(base + "/account?view=watch");
    const inbox = account.page.locator("[data-account-notifications]");
    const chartLink = inbox.getByRole("link", {name:"ETH · 1H",exact:true});
    await chartLink.waitFor();
    assert.equal(await chartLink.getAttribute("href"), "/veto-charts?market=ETH&interval=1h&at=" + notificationClose);
    await inbox.getByText("Telegram · Delivery uncertain", {exact:true}).waitFor();
    await inbox.getByRole("button", {name:"Mark read",exact:true}).click();
    await inbox.getByRole("button", {name:"Mark unread",exact:true}).waitFor();
    await inbox.getByRole("button", {name:"Unread",exact:true}).click();
    await inbox.getByText("No unread notifications.", {exact:true}).waitFor();
    await inbox.getByRole("button", {name:"All",exact:true}).click();
    await inbox.getByRole("button", {name:"Mark unread",exact:true}).click();
    await inbox.getByRole("button", {name:"Mark read",exact:true}).waitFor();
    await checkWidth(account.page);
    if (screens) await inbox.screenshot({path:screens + "/notification-inbox-fixture.png", animations:"disabled"});
    console.log("Notification history, exact replay link, delivery state and read/unread passed.");
  }
  assert.deepEqual(account.errors, []);
  await account.context.close();
  console.log(JSON.stringify({ combinations, scenarios: [
    "no review flag: exact ETH 4H", "fallback blocks unknown market", "Hyperliquid spot preserves @107",
    "Eye Lite timestamps quote and volatility, labels cached data, then opens ETH 1H comparison", "comparison changes to 12 bars",
    "public Paper Research opens SOL 5M comparison", "landing case study links to the interactive replay",
    "decision replay is available with no candle feed, hides later observations, withholds invalid clocks",
    "bounded viewport and touch target",
    "account asset correlation, exact funding, evidence assistant, matched Paper equity and attribution",
  ] }, null, 2));
} finally {
  await browser.close();
}
