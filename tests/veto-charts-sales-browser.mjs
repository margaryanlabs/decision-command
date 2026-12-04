/** Exercise the built Charts app with in-browser payment and identity fixtures.
 * External hosts are intercepted. This script cannot issue an actual invoice.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";

const bind = createServer();
bind.listen(0, "127.0.0.1");
await once(bind, "listening");
const { port } = bind.address();
await new Promise(resolve => bind.close(resolve));
const base = "http://127.0.0.1:" + port;
const server = spawn(process.execPath, [".output/server/index.mjs"], {
  env: { ...process.env, PORT: String(port), HOST: "127.0.0.1",
    NITRO_PORT: String(port), NITRO_HOST: "127.0.0.1", VETO_CHARTS_PAYMENTS_ENABLED: "false",
    VETO_CHARTS_NOWPAYMENTS_API_KEY: "", VETO_CHARTS_NOWPAYMENTS_IPN_SECRET: "" },
  stdio: "ignore",
});
let browser;
try {
  for (let i = 0; i < 80; i++) {
    const ready = await fetch(base + "/billing").catch(() => null);
    if (ready?.ok) break;
    if (server.exitCode !== null || i === 79) throw Error("Charts SSR did not start");
    await delay(250);
  }
  browser = await chromium.launch({
    ...(process.env.VETO_QA_CHROMIUM ? { executablePath: process.env.VETO_QA_CHROMIUM } : {}),
    args: ["--no-sandbox"],
  });
  const user = { id: "11111111-1111-4111-8111-111111111111", email: "buyer@example.invalid",
    email_confirmed_at: "2025-01-01T00:00:00Z", app_metadata: {}, user_metadata: {},
    aud: "authenticated", role: "authenticated", created_at: "2025-01-01T00:00:00Z" };
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const token = "eyJhbGciOiJIUzI1NiJ9." + Buffer.from(JSON.stringify({ sub: user.id, exp: expiresAt })).toString("base64url") + ".fixture";
  const activePeriod = { from: new Date(Date.now() - 86400_000).toISOString(), until: new Date(Date.now() + 3 * 86400_000).toISOString() };
  const id = "vc_pro_annual_22222222-2222-4222-8222-222222222222";
  const foreign = "vc_pro_annual_33333333-3333-4333-8333-333333333333";
  const receipt = { orderId: id, plan: "PRO", cycle: "annual", amountUsdCents: 49000,
    payCurrency: "usdttrc20", payAddress: "fixture-address-never-a-wallet", payAmount: "490.50",
    payExtraId: null, createdAt: new Date().toISOString(), paidAt: null };
  const names = [320, 1440];
  for (const width of names) {
    const context = await browser.newContext({ viewport: { width, height: 860 }, locale: "en-US" });
    let invoice = null;
    let open = true;
    let cancel = false;
    let invoicesCreated = 0;
    await context.route("**/*", async route => {
      const request = route.request();
      const url = new URL(request.url());
      const path = url.pathname;
      if (url.hostname === "zomtqhwbkzvgbaxfzxvs.supabase.co") {
        const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*",
          "access-control-allow-methods": "GET,POST,OPTIONS" };
        if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
        if (path === "/auth/v1/user") return route.fulfill({ json: { user }, headers });
        if (path.endsWith("/vc_profiles")) return route.fulfill({
          json: request.method() === "POST" ? null : { display_name: "Billing QA", locale: "en" }, headers,
        });
        if (path.endsWith("/vc_watchlist")) return route.fulfill({ json: [], headers });
        if (path.endsWith("/vc_entitlements")) return route.fulfill({ json: { user_id: user.id, tier: "FREE", active_until: null }, headers });
        if (path.endsWith("/vc_billing_memberships")) return route.fulfill({ json: {
          user_id: user.id, plan_code: "PRO", status: "active", active_from: activePeriod.from, active_until: activePeriod.until,
        }, headers });
        return route.fulfill({ status: 404, json: {}, headers });
      }
      if (url.origin !== base) return route.abort();
      if (!path.startsWith("/api/vc-billing/")) return route.continue();
      if (path.endsWith("/availability")) return route.fulfill({ json: {
        ok: true, ready: open, plans: open ? ["PLUS", "PRO"] : [], recurring: false,
        ...(open ? { policyRevision: "charts-billing-v1", buyerCountries: ["AM"] } : {}),
      } });
      if (request.headers().authorization !== "Bearer " + token) return route.fulfill({ status: 401, json: { ok: false } });
      if (path.endsWith("/membership")) {
        if (request.method() === "POST") {
          const body = request.postDataJSON();
          assert.equal(body.action, cancel ? "resume_manual_renewal" : "cancel_at_period_end");
          cancel = !cancel;
          return route.fulfill({ json: { ok: true, recurring: false } });
        }
        const paid = invoice?.status === "finished";
        return route.fulfill({ json: {
          ok: true, ready: true, active: paid, tier: paid ? "PRO" : "FREE",
          recurring: false, paymentsReady: open, notifications: [],
          orders: invoice ? [{ order_id: id, plan_code: "PRO", billing_cycle: "annual", price_usd_cents: 49000,
            status: invoice.status, created_at: receipt.createdAt, completed_at: invoice.paidAt }] : [],
          pendingPayableOrderId: invoice && !paid ? id : null,
          membership: paid ? { tier: "PRO", cycle: "annual", status: cancel ? "cancel_at_period_end" : "active",
            activeFrom: activePeriod.from, activeUntil: activePeriod.until, cancelAtPeriodEnd: cancel } : null,
        } });
      }
      if (path.endsWith("/checkout")) {
        invoicesCreated++;
        assert.deepEqual(request.postDataJSON(), { plan: "PRO", cycle: "annual", payCurrency: "usdttrc20",
          buyerCountry: "AM", policyRevision: "charts-billing-v1" });
        invoice = { ...receipt, status: "waiting" };
        return route.fulfill({ json: { ok: true, order: invoice } });
      }
      if (path.endsWith("/status")) return route.fulfill(url.searchParams.get("orderId") === id && invoice
        ? { json: { ok: true, order: invoice } }
        : { status: 404, json: { ok: false, code: "ORDER_NOT_FOUND" } });
      if (path.endsWith("/reconcile")) {
        assert.equal(request.postDataJSON().orderId, id);
        invoice = invoice.status === "waiting" ? { ...invoice, status: "confirming" } :
          { ...invoice, status: "finished", paidAt: new Date().toISOString() };
        return route.fulfill({ json: { ok: true } });
      }
      return route.fulfill({ status: 404 });
    });

    const page = await context.newPage();
    await page.goto(base + "/billing?plan=PRO&cycle=annual");
    await page.getByRole("link", { name: "Sign in to Charts to check your orders" }).waitFor();
    assert.ok(await page.getByRole("button", { name: "Create secure payment" }).isDisabled());
    await context.addInitScript(({ user, expiresAt, token }) => {
      localStorage.setItem("sb-zomtqhwbkzvgbaxfzxvs-auth-token", JSON.stringify({
        access_token: token, refresh_token: "local-qa", token_type: "bearer",
        expires_in: 3600, expires_at: expiresAt, user,
      }));
    }, { user, expiresAt, token });
    await page.reload();
    await page.getByLabel("Country of residence").selectOption("AM");
    assert.ok(await page.getByRole("button", { name: "Create secure payment" }).isDisabled());
    await page.getByRole("checkbox", { name: "I accept the terms of sale" }).check();
    await page.getByRole("button", { name: "Create secure payment" }).click();
    await page.getByRole("button", { name: "Copy amount" }).waitFor();
    assert.ok(await page.getByText(receipt.payAddress, { exact: true }).isVisible());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));

    invoice = { ...invoice, createdAt: new Date(Date.now() - 25 * 3600_000).toISOString() };
    await page.reload();
    await page.getByText("This invoice needs a status check before you transfer funds.").waitFor();
    assert.equal(await page.getByText(receipt.payAddress, { exact: true }).count(), 0);
    invoice = { ...invoice, createdAt: receipt.createdAt };

    // The stored invoice, rather than the URL's proposed SKU, controls recovery.
    await page.goto(base + "/billing?plan=HELIX");
    await page.getByRole("button", { name: "Copy address" }).waitFor();
    await page.getByRole("button", { name: "Verify payment" }).click();
    await page.getByRole("heading", { name: "Confirming on-chain" }).waitFor();
    assert.equal(await page.getByText(receipt.payAddress, { exact: true }).count(), 0);
    open = false;
    await page.reload();
    await page.getByRole("heading", { name: "Confirming on-chain" }).waitFor();
    await page.getByRole("button", { name: "Verify payment" }).click();
    const center = page.getByRole("link", { name: "Manage membership" });
    await center.waitFor();
    assert.equal(await center.getAttribute("href"), "/account?view=membership");
    assert.equal(invoicesCreated, 1);

    await center.click();
    const invoiceLink = page.getByRole("link", { name: "VETO PRO · annual" });
    await invoiceLink.waitFor();
    await page.getByRole("button", { name: "End at the paid-through date" }).click();
    await page.getByRole("button", { name: "Resume manual renewal" }).click();
    await page.getByRole("button", { name: "End at the paid-through date" }).waitFor();
    await invoiceLink.click();
    await page.getByRole("heading", { name: "Payment verified", exact: true }).waitFor();
    assert.equal(await page.getByText(receipt.payAddress, { exact: true }).count(), 0);

    await page.goto(base + "/billing?orderId=" + foreign);
    await page.getByRole("link", { name: "Return to your invoices" }).waitFor();
    assert.equal(await page.getByText(receipt.payAddress, { exact: true }).count(), 0);
    assert.equal(invoicesCreated, 1);
    console.log("PASS built Chrome", width, "px: login gate, terms, annual checkout, recovery, double-payment guard, pause, activation, renewal preference and private invoices");
    await context.close();
  }
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const exited = once(server, "exit");
    server.kill("SIGTERM");
    await exited;
  }
}
