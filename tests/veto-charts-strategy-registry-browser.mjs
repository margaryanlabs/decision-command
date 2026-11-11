/** Actual built /account -> Lab. Auth is a SYNTHETIC UI fixture; candles are
 * recorded public exchange responses. Does not certify SMTP, RLS or Android hardware. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
const root = fileURLToPath(new URL("../", import.meta.url));
const captures = Object.fromEntries(
  ["BTC", "ETH"].map((symbol) => [
    symbol,
    JSON.parse(
      readFileSync(
        root +
          `tests/fixtures/strategy-registry/hyperliquid-${symbol.toLowerCase()}-1h-20261111.json`,
        "utf8",
      ),
    ),
  ]),
);
const now = Math.max(...Object.values(captures).map((c) => c.request.req.endTime));
const address = process.env.VETO_STRATEGY_QA_ORIGIN || "http://127.0.0.1:4461",
  screens = process.env.VETO_STRATEGY_SCREENSHOTS || "/tmp/veto-strategy-qa";
const remote=address!=="http://127.0.0.1:4461";
assert.ok(!remote||address==="https://veto-charts-v123-release-qa.onrender.com",
  "UI fixture may run only against local preview or the existing isolated static QA service");
if(remote){
  assert.match(process.env.VETO_EXPECTED_SHA||"",/^[a-f0-9]{40}$/);
  const receipt=await (await fetch(address+"/qa-status.json",{cache:"no-store"})).json();
  assert.equal(receipt.sourceSha,process.env.VETO_EXPECTED_SHA,"staging must serve the exact reviewed commit");
  assert.equal(receipt.browserProbe.verdict,"PASS","remote build must have executed its Chromium gate");
}
mkdirSync(screens, { recursive: true });
const server = remote ? null : spawn(
  process.execPath,
  [
    root + "node_modules/vite/bin/vite.js",
    "preview",
    "--config",
    "review/charts/vite.config.ts",
    "--host",
    "127.0.0.1",
    "--port",
    "4461",
    "--strictPort",
  ],
  { cwd: root, stdio: "pipe" },
);
const serverErrors = [];
server?.stderr.on("data", (b) => serverErrors.push(String(b)));
server?.stdout.on("data", (b) => serverErrors.push(String(b)));
server?.on("error", (e) => serverErrors.push(e.message));
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers":
    "apikey,authorization,content-type,x-client-info,prefer,accept-profile,content-profile",
  "access-control-allow-methods": "GET,POST,OPTIONS",
};
let browser;
const evidence = [];
try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try {
      ready = (await fetch(address)).ok;
    } catch {}
    if (ready) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(ready, "Built Charts preview unavailable: " + serverErrors.join(""));
  browser = await chromium.launch({
    executablePath: process.env.VETO_CHROMIUM_EXECUTABLE || undefined,
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  for (const width of [360, 390, 540, 768, 1440]) {
    const ctx = await browser.newContext({
      viewport: { width, height: 1000 },
      isMobile: width < 700,
      hasTouch: width < 1000,
      reducedMotion: "reduce",
      locale: "ru-RU",
      ...(width < 700
        ? {
            userAgent:
              "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/132.0 Mobile Safari/537.36",
          }
        : {}),
    });
    const user = {
      id: "00000000-0000-4000-a000-000000000125",
      aud: "authenticated",
      role: "authenticated",
      email: "strategy-ui-qa@example.test",
      created_at: "2026-01-01T00:00:00Z",
      app_metadata: {},
      user_metadata: {},
    };
    const exp = Math.floor(now / 1000) + 86400;
    const jwt =
      "eyJhbGciOiJIUzI1NiJ9." +
      Buffer.from(JSON.stringify({ sub: user.id, role: "authenticated", exp })).toString(
        "base64url",
      ) +
      ".ui-fixture";
    await ctx.addInitScript(
      ({ user, jwt, exp, now }) => {
        window.__strategyQaClock = now;
        Date.now = () => window.__strategyQaClock;
        localStorage.setItem("veto-locale", "ru");
        localStorage.setItem(
          "sb-zomtqhwbkzvgbaxfzxvs-auth-token",
          JSON.stringify({
            access_token: jwt,
            refresh_token: "ui-fixture",
            token_type: "bearer",
            expires_in: 86400,
            expires_at: exp,
            user,
          }),
        );
      },
      { user, jwt, exp, now },
    );
    // No real auth, ledger mutation, institutional API or execution leaves this context.
    await ctx.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === address) return route.continue();
      return route.fulfill({ status: 503, headers: cors, body: "Outside explicit UI fixture" });
    });
    await ctx.route("https://zomtqhwbkzvgbaxfzxvs.supabase.co/**", (route) => {
      if (route.request().method() === "OPTIONS")
        return route.fulfill({ status: 204, headers: cors });
      const path = new URL(route.request().url()).pathname;
      let value;
      if (path === "/auth/v1/user") value = user;
      else if (path === "/rest/v1/vc_profiles")
        value =
          route.request().method() === "POST" ? {} : { display_name: "Strategy QA", locale: "ru" };
      else if (path === "/rest/v1/vc_entitlements") value = { tier: "FREE", active_until: null };
      else if (path === "/rest/v1/vc_watchlist") value = [];
      else if (path === "/rest/v1/rpc/veto_chart_paper_public_runs") value = { runs: [] };
      else
        return route.fulfill({ status: 503, headers: cors, body: "Unconfigured UI-only endpoint" });
      return route.fulfill({
        status: 200,
        headers: cors,
        contentType: "application/json",
        body: JSON.stringify(value),
      });
    });
    let requests = 0,
      mode = "valid",
      delay = 0;
    await ctx.route("https://api.hyperliquid.xyz/info", async (route) => {
      const request = route.request().postDataJSON();
      if (
        request.type !== "candleSnapshot" ||
        request.req.interval !== "1h" ||
        !captures[request.req.coin]
      )
        return route.fulfill({ status: 503, body: "Outside captured BTC/ETH 1h history" });
      requests++;
      if (mode === "offline") return route.abort("internetdisconnected");
      if (delay) await new Promise((r) => setTimeout(r, delay));
      const rows = structuredClone(captures[request.req.coin].rows);
      if (mode === "corrupt") rows[30].s = "SOL";
      await route
        .fulfill({
          status: 200,
          headers: cors,
          contentType: "application/json",
          body: JSON.stringify(rows),
        })
        .catch(() => {});
    });
    const page = await ctx.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(address + "/account/");
    await page.locator("[data-v111-member-shell]").waitFor({ timeout: 20000 });
    const mobile = page
      .locator(".vc111-mobile-nav")
      .getByRole("button", { name: "Lab", exact: true });
    if (await mobile.isVisible()) await mobile.click();
    else
      await page
        .locator(".vc111-side-nav")
        .getByRole("button", { name: "Strategy Lab", exact: true })
        .click();
    const panel = page.locator("[data-v113-validation-engine]");
    await panel.waitFor();
    assert.equal(requests, 0, "no history download before explicit Run");
    const checkbox = panel.getByRole("checkbox");
    assert.equal(await checkbox.isDisabled(), true);
    await panel.getByLabel("Период", { exact: true }).selectOption("1h");
    await checkbox.check();
    const run = panel.getByRole("button", { name: "Запустить проверку", exact: true });
    if (width === 390) {
      delay = 500;
      const sent = page.waitForRequest("https://api.hyperliquid.xyz/info");
      await run.click();
      await sent;
      await page.evaluate(
        (clock) => {
          window.__strategyQaClock = clock;
        },
        captures.BTC.rows.at(-1).T + 1,
      );
    } else await run.click();
    const passport = panel.locator('[data-strategy-passport-state="HISTORICAL_DESCRIPTIVE"]');
    await passport.waitFor();
    if (width === 390) {
      assert.match(
        await panel.locator(".vc113-source").innerText(),
        /480 баров/,
        "a bar closing in flight remains excluded",
      );
      delay = 0;
      await page.evaluate((clock) => {
        window.__strategyQaClock = clock;
      }, now);
    }
    assert.match(await passport.innerText(), /-10\.98/);
    assert.match(await passport.innerText(), /Недостаточно закрытых сделок/);
    assert.equal(await panel.locator("[data-v118-proof-status]").count(), 4);
    await passport.getByText("Правила, происхождение и ограничения", { exact: true }).click();
    const rect = await passport.boundingBox();
    assert.ok(
      rect && rect.x >= -2 && rect.x + rect.width <= width + 3,
      "passport must fit " + width + "px",
    );
    assert.equal(await passport.locator('[data-strategy-promotion="BLOCKED"]').count(), 1);
    await passport.screenshot({ path: `${screens}/passport-${width}.png` });
    await panel.getByLabel("Рынок", { exact: true }).selectOption("ETH");
    assert.equal(await passport.count(), 0, "changing market clears prior evidence");
    await run.click();
    await passport.waitFor();
    assert.match(await passport.innerText(), /7\.86/);
    if (width === 390) {
      await panel.getByLabel("Рынок", { exact: true }).selectOption("BTC");
      mode = "corrupt";
      await run.click();
      await panel.getByRole("alert").waitFor();
      assert.equal(await passport.count(), 0);
      mode = "valid";
      delay = 500;
      await run.click();
      await panel.getByLabel("Рынок", { exact: true }).selectOption("ETH");
      await page.waitForTimeout(700);
      assert.equal(await passport.count(), 0, "aborted BTC cannot populate ETH");
      delay = 0;
      mode = "offline";
      await ctx.setOffline(true);
      await run.click();
      await panel.getByRole("alert").waitFor();
      assert.equal(await passport.count(), 0);
    }
    assert.deepEqual(errors, []);
    evidence.push({
      width,
      recordedCandles: true,
      auth: "SYNTHETIC_UI_FIXTURE",
      passportFits: true,
      negativeAndPositiveVisible: true,
      promotion: "BLOCKED",
      errors,
    });
    console.log(
      "PASS Strategy Registry " +
        width +
        "px: recorded BTC loss / ETH gain, passport, blocked promotion",
    );
    await ctx.close();
  }
  writeFileSync(
    `${screens}/results.json`,
    JSON.stringify({ browser: browser.version(),origin:address,
      expectedSha:process.env.VETO_EXPECTED_SHA??null,evidence }, null, 2) + "\n",
  );
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
