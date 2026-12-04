import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = process.env.VETO_QA_ORIGIN ?? "http://127.0.0.1:4184";
const project = "zomtqhwbkzvgbaxfzxvs";
const storageKey = `sb-${project}-auth-token`;
const user = { id: "11111111-1111-4111-8111-111111111111", email: "owner@helix.test", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-10-01T00:00:00Z" };
const session = { user, access_token: "browser-fixture-only", refresh_token: "browser-fixture-only", expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer" };
const run = { id: "qa-run", owner_user_id: user.id, symbol: "ETH", status: "PAUSED", sequence: 1,
  state_jsonb: { runId: "qa-run", ownerId: user.id, symbol: "ETH", status: "PAUSED", sequence: 1, initialUsd: 1_000, balanceUsd: 1_100 } };

const browser = await chromium.launch({
  executablePath: process.env.VETO_CHROMIUM_PATH,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const errors = [];

try {
  const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block" });
  let holdMandate = false;
  let releaseMandate;
  let loadedMandate;
  const requests = [];
  let switchOnMandate = false;
  let wrongOwnerForConfirmation = false;
  const waitingForMandate = new Promise((resolve) => { loadedMandate = resolve; });
  const pendingMandate = new Promise((resolve) => { releaseMandate = resolve; });

  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin && !url.pathname.startsWith("/api/")) return route.continue();
    if (url.hostname !== `${project}.supabase.co`) return route.abort();
    const json = (body, status = 200) => route.fulfill({
      status, json: body, headers: { "Access-Control-Allow-Origin": "*" },
    });
    if (url.pathname === "/auth/v1/user") {
      requests.push("auth");
      if (wrongOwnerForConfirmation) {
        wrongOwnerForConfirmation = false;
        return json({ ...user, id: "22222222-2222-4222-8222-222222222222" });
      }
      return json(user);
    }
    if (url.pathname.endsWith("vc_helix_paper_runs")) {
      requests.push("runs");
      return json([run]);
    }
    if (url.pathname.endsWith("vc_helix_paper_risk_snapshots")) {
      requests.push("mandate");
      if (switchOnMandate) wrongOwnerForConfirmation = true;
      if (holdMandate) {
        loadedMandate();
        await pendingMandate;
      }
      return json(null);
    }
    if (url.pathname.includes("/vc_helix_")) return json([]);
    return json({}, 503);
  });

  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${origin}/charts-bots`);
  for (const [width, height] of [[320, 700], [375, 800], [690, 360], [770, 700], [1440, 900]]) {
    for (const [locale, appearance] of [["en", "dark"], ["ru", "light"]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(([lang, theme]) => {
        localStorage.setItem("veto-locale", lang);
        localStorage.setItem("veto-intelligence-appearance", theme);
      }, [locale, appearance]);
      await page.goto(`${origin}/charts-bots`);
      await page.waitForFunction((lang) => document.documentElement.lang === lang, locale);
      await page.waitForFunction((theme) => document.documentElement.dataset.vetoAppearance === theme, appearance);
      await page.getByRole("button", { name: /HELIX Private/ }).click();
      await page.waitForURL(/engine=helix/);
      await page.getByRole("button", { name: /Live Trading/ }).click();
      await page.waitForURL(/mode=live/);
      const workspace = page.locator("[data-veto-live-workspace]");
      await workspace.getByText(/Execution disabled|Исполнение отключено/).waitFor();
      assert.match(await workspace.getByRole("link").getAttribute("href"), /^\/helix-private\?/);
      await page.reload();
      await workspace.getByText(/Execution disabled|Исполнение отключено/).waitFor();
      assert.equal(await page.getByRole("button", { name: /HELIX Private/ }).getAttribute("aria-pressed"), "true");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.getByRole("button", { name: /VETO strategies|Стратегии VETO/ }).click();
      assert.equal(await workspace.getByRole("link").getAttribute("href"), "/account?view=exchange");
      await page.getByRole("button", { name: /Paper Trading/ }).click();
      assert.match(await page.getByRole("link", { name: /Open Paper Trading|Открыть Paper Trading/ }).getAttribute("href"), /\/account\?view=bots$/);
    }
  }

  await page.evaluate(([key, value]) => {
    localStorage.setItem(key, JSON.stringify(value));
    localStorage.setItem("veto-locale", "en");
  }, [storageKey, session]);
  await page.goto(`${origin}/helix-private`);
  const ledger = page.locator("[data-helix-command-center]");
  await ledger.getByText("ETH / PAUSED", { exact: true }).waitFor();
  assert.ok(requests.indexOf("auth") < requests.indexOf("runs"));
  assert.ok(requests.lastIndexOf("auth") > requests.lastIndexOf("mandate"));
  const showSignIn = () => ledger.getByText(/Sign in to Charts by email/).waitFor();
  switchOnMandate = true;
  await ledger.getByRole("button", { name: "Refresh" }).click();
  await showSignIn();
  assert.equal(await ledger.locator(".vhc-main").count(), 0);
  switchOnMandate = false;
  await ledger.getByRole("button", { name: "Refresh" }).click();
  await ledger.getByText("ETH / PAUSED", { exact: true }).waitFor();

  holdMandate = true;
  await ledger.getByRole("button", { name: "Refresh" }).click();
  await waitingForMandate;
  await page.evaluate((key) => {
    localStorage.removeItem(key);
    const channel = new BroadcastChannel(key);
    channel.postMessage({ event: "SIGNED_OUT", session: null });
    channel.close();
  }, storageKey);
  await showSignIn();
  const response = page.waitForResponse((response) => response.url().includes("vc_helix_paper_risk_snapshots"));
  releaseMandate();
  await response;
  assert.equal(await ledger.locator(".vhc-main").count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS: 10 route/viewport configurations, owner recheck, late response after sign-out");
} finally {
  await browser.close();
}
