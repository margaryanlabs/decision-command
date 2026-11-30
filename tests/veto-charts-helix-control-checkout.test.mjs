import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import test from "node:test";
import { CHARTS_PLANS } from "../src/domain/veto-charts-commerce.ts";
import {
  beginChartsPayment, chartsBillingEnabled, chartsControlCheckoutAvailable, chartsOwnerOrder,
  chartsReconciliationEnabled, CHARTS_SUPABASE_URL, verifiedChartsIpn,
} from "../src/lib/veto-charts-billing.server.ts";

const owner = randomUUID();
const other = randomUUID();
const orderUuid = randomUUID();
const ipnSecret = "fixture-merchant-ipn-not-a-real-secret";
const certDelivery = "VETO_CHARTS_HELIX_DELIVERY_CERTIFIED";

const aliases = registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) specifier = new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href;
    return next(specifier, context);
  },
});
const [{ Route: availabilityRoute }, { Route: checkoutRoute }, { Route: ipnRoute }] = await Promise.all([
  import("../src/routes/api.vc-billing.availability.ts"), import("../src/routes/api.vc-billing.checkout.ts"),
  import("../src/routes/api.vc-billing.nowpayments.ipn.ts"),
]).finally(() => aliases.deregister());

const cases = [
  ["PLUS", "monthly", 19], ["PLUS", "annual", 190],
  ["PRO", "monthly", 49], ["PRO", "annual", 490], ["HELIX", "monthly", 149],
];
for (const [plan, cycle, price] of cases) test(`${plan} ${cycle}: private $${price} checkout is owner-bound and single-use`, async (t) => {
  const helix = plan === "HELIX";
  const orderId = `vc_${plan.toLowerCase()}_${cycle}_${orderUuid}`;
  const request = { userId: owner, plan, cycle, payCurrency: "usdttrc20" };
  const enableControl = helix ? "VETO_CHARTS_HELIX_CONTROL_CHECKOUT_ENABLED" : "VETO_CHARTS_CONTROL_CHECKOUT_ENABLED";
  const env = {
    VETO_CHARTS_SUPABASE_URL: CHARTS_SUPABASE_URL,
    VETO_CHARTS_PRODUCT_SITE: "true",
    VETO_CHARTS_SUPABASE_SECRET_KEY: "fixture-db-secret-do-not-use-live",
    VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY: "fixture-db-publishable-do-not-use-live",
    VETO_CHARTS_NOWPAYMENTS_API_KEY: "fixture-merchant-key-not-real",
    VETO_CHARTS_NOWPAYMENTS_IPN_SECRET: ipnSecret,
    VETO_CHARTS_PAYMENTS_ENABLED: "false",
    VETO_CHARTS_HELIX_PAYMENT_RELEASE_APPROVED: "false",
    VETO_CHARTS_HELIX_CONTROL_CHECKOUT_ENABLED: "false",
    VETO_CHARTS_SELLER_POLICY_APPROVED: "",
    VETO_CHARTS_SELLER_LEGAL_NAME: "",
    VETO_CHARTS_SELLER_COUNTRY: "",
    VETO_CHARTS_SELLER_TYPE: "",
    VETO_CHARTS_SELLER_ADDRESS_DISCLOSURE: "",
    VETO_CHARTS_SELLER_APPROVED_PUBLIC_ADDRESS: "",
    VETO_CHARTS_APPROVED_SALE_COUNTRIES: "",
    VETO_CHARTS_GLOBAL_CHECKOUT_ENABLED: "false",
    VETO_CHARTS_PUBLIC_SALE_PLANS: "",
    VETO_CHARTS_CHECKOUT_INVITES: "",
    VETO_CHARTS_VERIFIED_CONTROL_ORDER_ID: "",
    VETO_CHARTS_FIRST_CUSTOMER_LAUNCH_APPROVED: "false",
    VETO_CHARTS_HELIX_CONTROL_OWNER_ID: owner,
    VETO_CHARTS_HELIX_CONTROL_ORDER_UUID: orderUuid,
    VETO_CHARTS_CONTROL_PLAN: helix ? "" : plan,
    VETO_CHARTS_CONTROL_CYCLE: helix ? "" : cycle,
    VETO_CHARTS_CONTROL_OWNER_ID: helix ? "" : owner,
    VETO_CHARTS_CONTROL_ORDER_UUID: helix ? "" : orderUuid,
    [enableControl]: "false",
    [certDelivery]: "false",
  };
  const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  Object.assign(process.env, env);

  const orders = new Map();
  const memberships = new Map();
  const settled = [];
  const invoiceRequests = [];
  let providerReads = 0;
  let paperReady = true;
  let providerAmount = price;
  let verifiedEvent = false;
  const deposit = String(price + 0.2);
  let paidInCrypto = deposit;
  const paymentId = "14900001";
  const ownerAuthorization = "Bearer " + "a".repeat(48);
  const otherAuthorization = "Bearer " + "b".repeat(48);
  const unverifiedAuthorization = "Bearer " + "c".repeat(48);
  const site = "https://vetointelligence.com";
  const receipt = {
    order_id: orderId, payment_id: paymentId, pay_currency: "usdttrc20",
    price_currency: "usd", payment_status: "finished", pay_amount: deposit,
  };
  t.mock.method(globalThis, "fetch", async (input, init = {}) => {
    const url = new URL(input);
    const method = init.method ?? "GET";
    if (url.origin === "https://api.nowpayments.io") {
      if (method === "GET") {
        assert.equal(url.pathname, `/v1/payment/${paymentId}`);
        providerReads++;
        return Response.json({ ...receipt, price_amount: providerAmount, actually_paid: paidInCrypto });
      }
      assert.equal(method, "POST");
      assert.equal(url.pathname, "/v1/payment");
      const invoice = JSON.parse(init.body);
      invoiceRequests.push(invoice);
      return Response.json({ ...receipt, order_id: invoice.order_id, payment_id: invoice.order_id === orderId ? paymentId : "14900002", payment_status: "waiting",
        price_amount: invoice.price_amount, pay_amount: String(invoice.price_amount + 0.2),
        pay_address: "fixture-never-a-real-wallet" });
    }
    assert.equal(url.origin, CHARTS_SUPABASE_URL);
    const headers = new Headers(init.headers);
    const object = headers.get("Accept") === "application/vnd.pgrst.object+json";
    if (url.pathname === "/auth/v1/user") {
      const authorization = headers.get("Authorization");
      assert.ok([ownerAuthorization, otherAuthorization, unverifiedAuthorization].includes(authorization));
      if (authorization === unverifiedAuthorization) return Response.json({ id: owner, email_confirmed_at: null });
      return Response.json({ id: authorization === ownerAuthorization ? owner : other, email_confirmed_at: "2026-11-20" });
    }
    if (url.pathname === "/rest/v1/rpc/vc_billing_helix_checkout_ready") return Response.json(true);
    if (url.pathname === "/rest/v1/rpc/vc_billing_commit_verified_payment") {
      const payload = JSON.parse(init.body);
      settled.push(payload);
      // Simulate the real SQL transaction: invoice + HELIX membership are
      // both committed before webhook success, never separately.
      if(payload.p_state==="finished"){
       const row=orders.get(payload.p_order_id);
       assert.ok(row,"settled invoice must exist");
       const from=new Date();
       const until=new Date(from.getTime()+32*86400_000);
       Object.assign(row,{status:"finished",completed_at:from.toISOString(),
        paid_period_from:from.toISOString(),paid_period_until:until.toISOString()});
       memberships.set(row.user_id,{user_id:row.user_id,plan_code:row.plan_code,
        billing_cycle:row.billing_cycle,status:"active",
        active_from:from.toISOString(),active_until:until.toISOString()});
      }
      return Response.json({ status: payload.p_state, activated: true, revoked: false });
    }
    if (url.pathname === "/rest/v1/vc_billing_events") {
      assert.equal(url.searchParams.get("order_id"), `eq.${orderId}`);
      assert.equal(url.searchParams.get("provider_payment_id"), `eq.${paymentId}`);
      return Response.json(verifiedEvent ? [{ state: "finished" }] : []);
    }
    if (url.pathname === "/rest/v1/vc_helix_paper_runs") {
      return paperReady ? Response.json([]) : Response.json({ code: "42P01" }, { status: 404 });
    }
    if(url.pathname==="/rest/v1/vc_billing_memberships"){
      const userId=url.searchParams.get("user_id")?.slice(3);
      const rows=[...memberships.values()].filter(row=>!userId||row.user_id===userId);
      return Response.json(object?rows[0]??null:rows);
    }
    if(url.pathname==="/rest/v1/vc_entitlements")return Response.json([]);
    assert.equal(url.pathname, "/rest/v1/vc_billing_orders");
    const id = url.searchParams.get("order_id")?.slice(3);
    if (method === "POST") {
      const row = JSON.parse(init.body);
      if (orders.has(row.order_id)) return Response.json({ code: "23505" }, { status: 409 });
      orders.set(row.order_id, row);
      return Response.json(object ? row : [row]);
    }
    if (method === "PATCH") {
      if (!id || !orders.has(id)) return Response.json([]);
      const patch = JSON.parse(init.body);
      if (patch.status !== "waiting") return Response.json([]);
      const row = Object.assign(orders.get(id), patch);
      return Response.json(object ? row : [row]);
    }
    assert.equal(method, "GET");
    const userId = url.searchParams.get("user_id")?.slice(3);
    const status = url.searchParams.get("status");
    const rows = [...orders.values()].filter((row) =>
      (!id || row.order_id === id) && (!userId || row.user_id === userId) &&
      (!status?.startsWith("eq.") || row.status===status.slice(3)));
    return Response.json(object ? rows[0] ?? null : rows);
  });

  // The production catalogue intentionally blocks every new HELIX sale,
  // including owner-only checkout, even with delivery certification.
  assert.equal(CHARTS_PLANS.HELIX.available,false);
  if(helix){
    process.env[enableControl]="true";
    process.env[certDelivery]="true";
    assert.equal(await chartsControlCheckoutAvailable(owner),null);
    await assert.rejects(beginChartsPayment(request),/HELIX_NOT_LAUNCHED/);
    assert.equal(invoiceRequests.length,0);
    process.env[enableControl]="false";
    process.env[certDelivery]="false";
  }
  // Existing end-to-end mock checks still exercise the future certified
  // catalogue state, in this test process only. Restore it after each case.
  const previousCatalogueAvailability=CHARTS_PLANS.HELIX.available;
  t.after(()=>{CHARTS_PLANS.HELIX.available=previousCatalogueAvailability;});
  CHARTS_PLANS.HELIX.available=true;
  assert.equal(chartsBillingEnabled(), false);
  assert.equal(await chartsControlCheckoutAvailable(owner), null);
  process.env[enableControl] = "true";
  if (helix) {
    assert.equal(await chartsControlCheckoutAvailable(owner), null);
    process.env[certDelivery] = "true";
    paperReady = false;
    assert.equal(await chartsControlCheckoutAvailable(owner), null);
    paperReady = true;
  }
  assert.deepEqual(await chartsControlCheckoutAvailable(owner), { plan, cycle });
  assert.equal(await chartsControlCheckoutAvailable(other), null);

  const getAvailability = (authorization) => availabilityRoute.options.server.handlers.GET({
    request: new Request(`${site}/api/vc-billing/availability`, { headers: authorization ? { authorization } : {} }),
  });
  assert.deepEqual((await (await getAvailability()).json()).plans, []);
  assert.deepEqual((await (await getAvailability(otherAuthorization)).json()).plans, []);
  const privateAvailability = await getAvailability(ownerAuthorization);
  assert.equal(privateAvailability.headers.get("Vary"), "Authorization");
  assert.match(privateAvailability.headers.get("Cache-Control"), /no-store/);
  const offer = await privateAvailability.json();
  assert.deepEqual(offer.plans, [plan]);
  assert.equal(offer.controlCycle, cycle);

  await assert.rejects(beginChartsPayment({ ...request, userId: other }), /CHARTS_BILLING_DISABLED/);
  await assert.rejects(beginChartsPayment({ ...request, plan: plan === "PRO" ? "PLUS" : "PRO" }), /CHARTS_BILLING_DISABLED/);
  await assert.rejects(beginChartsPayment({ ...request, cycle: cycle === "annual" ? "monthly" : "annual" }), /CHARTS_BILLING_DISABLED/);
  assert.equal(invoiceRequests.length, 0);

  const checkout = (authorization) => checkoutRoute.options.server.handlers.POST({
    request: new Request(`${site}/api/vc-billing/checkout`, { method: "POST",
      headers: { Authorization: authorization, Origin: site, "Content-Type": "application/json" },
      body: JSON.stringify(request) }),
  });
  const unverified = await checkout(unverifiedAuthorization);
  assert.equal(unverified.status, 401);
  assert.equal((await unverified.json()).code, "EMAIL_VERIFICATION_REQUIRED");
  assert.equal((await checkout(otherAuthorization)).status, 503);
  assert.equal(invoiceRequests.length, 0);
  const launched = await checkout(ownerAuthorization);
  assert.equal(launched.status, 200);
  const { order: created } = await launched.json();
  assert.equal(created.orderId, orderId);
  assert.equal(created.amountUsdCents, price * 100);
  assert.equal(invoiceRequests[0].price_amount, price);
  assert.equal(invoiceRequests[0].ipn_callback_url, "https://vetointelligence.com/api/vc-billing/nowpayments/ipn");
  assert.equal((await beginChartsPayment(request)).reused, true);
  assert.equal(invoiceRequests.length, 1);
  orders.get(orderId).status = "confirming";
  assert.equal((await chartsOwnerOrder(owner, orderId)).payAddress, null);
  assert.equal((await chartsOwnerOrder(owner, orderId)).payAmount, null);
  assert.equal(await chartsOwnerOrder(other, orderId), null);
  orders.get(orderId).status = "waiting";

  process.env[enableControl] = "false";
  process.env[certDelivery] = "false";
  assert.equal(await chartsControlCheckoutAvailable(owner), null);
  assert.equal(chartsReconciliationEnabled(), true);
  const payload = { order_id: orderId, payment_id: paymentId, payment_status: "finished" };
  const signature = (value) => createHmac("sha512", ipnSecret).update(JSON.stringify(value)).digest("hex");
  await assert.rejects(verifiedChartsIpn(payload, "0".repeat(128)), /INVALID_IPN_SIGNATURE/);
  const foreignOrder = { ...payload, order_id: `vc_${plan.toLowerCase()}_${cycle}_${randomUUID()}` };
  await assert.rejects(verifiedChartsIpn(foreignOrder, signature(foreignOrder)), /ORDER_NOT_FOUND/);
  assert.equal(providerReads, 0);
  providerAmount = price - 1;
  await assert.rejects(verifiedChartsIpn(payload, signature(payload)), /PROVIDER_VERIFICATION_PROVIDER_PRICE_MISMATCH/);
  assert.equal(settled.length, 0);
  providerAmount = price;
  paidInCrypto = String(price);
  await assert.rejects(verifiedChartsIpn(payload, signature(payload)), /PROVIDER_VERIFICATION_PROVIDER_AMOUNT_NOT_PAID/);
  assert.equal(settled.length, 0);
  paidInCrypto = deposit;
  const callback = await ipnRoute.options.server.handlers.POST({
    request: new Request(`${site}/api/vc-billing/nowpayments/ipn`, { method: "POST",
      headers: { "x-nowpayments-sig": signature(payload), "Content-Type": "application/json" },
      body: JSON.stringify(payload) }),
  });
  assert.equal(callback.status, 200);
  assert.equal((await callback.json()).status, "finished");
  assert.equal(settled[0].p_order_id, orderId);
  assert.equal(settled[0].p_payment_id, paymentId);

  orders.get(orderId).status = "finished";
  process.env[enableControl] = "true";
  process.env[certDelivery] = "true";
  assert.equal(await chartsControlCheckoutAvailable(owner), null);
  await assert.rejects(beginChartsPayment(request), /CHARTS_BILLING_DISABLED/);
  assert.equal(invoiceRequests.length, 1);
  if (!helix) {
    process.env.VETO_CHARTS_PAYMENTS_ENABLED = "true";
    process.env.VETO_CHARTS_PUBLIC_SALE_PLANS = "PLUS,PRO,HELIX";
    process.env.VETO_CHARTS_VERIFIED_CONTROL_ORDER_ID = orderId;
    assert.deepEqual((await (await getAvailability()).json()).plans, []);
    process.env.VETO_CHARTS_SELLER_POLICY_APPROVED = "charts-billing-v1";
    process.env.VETO_CHARTS_SELLER_TYPE = "individual";
    process.env.VETO_CHARTS_SELLER_COUNTRY = "AM";
    process.env.VETO_CHARTS_SELLER_LEGAL_NAME = "Sandbox Owner";
    process.env.VETO_CHARTS_SELLER_ADDRESS_DISCLOSURE = "no-address-required";
    process.env.VETO_CHARTS_APPROVED_SALE_COUNTRIES = "AM";
    assert.deepEqual((await (await getAvailability()).json()).plans, []);
    process.env.VETO_CHARTS_FIRST_CUSTOMER_LAUNCH_APPROVED = "true";
    assert.deepEqual((await (await getAvailability()).json()).plans, ["PLUS", "PRO"]);
    process.env.VETO_CHARTS_FIRST_CUSTOMER_LAUNCH_APPROVED = "false";
    assert.deepEqual((await (await getAvailability()).json()).plans, []);
    orders.get(orderId).completed_at = "2026-11-20T00:00:00Z";
    orders.get(orderId).paid_period_from = "2026-11-20T00:00:00Z";
    orders.get(orderId).paid_period_until = "2026-12-20T00:00:00Z";
    assert.deepEqual((await (await getAvailability()).json()).plans, []);
    verifiedEvent = true;
    const publicOffer = await (await getAvailability()).json();
    assert.deepEqual(publicOffer.plans, ["PLUS", "PRO"]);
    assert.deepEqual(publicOffer.buyerCountries, ["AM"]);
    assert.equal(publicOffer.policyRevision, "charts-billing-v1");
    assert.equal(publicOffer.seller.address, null);
    process.env.VETO_CHARTS_HELIX_PAYMENT_RELEASE_APPROVED = "true";
    process.env[certDelivery] = "false";
    assert.deepEqual((await (await getAvailability()).json()).plans, ["PLUS", "PRO"]);
    process.env[certDelivery] = "true";
    paperReady = false;
    assert.deepEqual((await (await getAvailability()).json()).plans, ["PLUS", "PRO"]);
    paperReady = true;
    assert.deepEqual((await (await getAvailability()).json()).plans, ["PLUS", "PRO", "HELIX"]);
    process.env.VETO_CHARTS_HELIX_CONTROL_CHECKOUT_ENABLED = "true";
    const pilotOffer = await (await getAvailability(ownerAuthorization)).json();
    assert.deepEqual(pilotOffer.plans, ["HELIX"], "retained Plus/Pro settings cannot hide the owner HELIX pilot");
    assert.equal(pilotOffer.controlCycle, "monthly");
    assert.equal(pilotOffer.policyRevision, undefined);
    process.env.VETO_CHARTS_HELIX_CONTROL_CHECKOUT_ENABLED = "false";
    await assert.rejects(beginChartsPayment({...request,userId:other}), /BILLING_POLICY_ACCEPTANCE_REQUIRED/);
    await assert.rejects(beginChartsPayment({...request,userId:other,policyRevision:"charts-billing-v1",buyerCountry:"US"}), /BUYER_COUNTRY_NOT_AVAILABLE/);
    assert.equal(invoiceRequests.length, 1);
    const paidOrder = await beginChartsPayment({...request,userId:other,policyRevision:"charts-billing-v1",buyerCountry:"AM"});
    assert.equal(orders.get(paidOrder.orderId).buyer_country, "AM");
    assert.equal(orders.get(paidOrder.orderId).billing_policy_revision, "charts-billing-v1");
    const newHelixBuyer={userId:randomUUID(),plan:"HELIX",payCurrency:"usdttrc20",
      policyRevision:"charts-billing-v1",buyerCountry:"AM"};
    await assert.rejects(beginChartsPayment({...newHelixBuyer,cycle:"annual"}), /HELIX_NOT_LAUNCHED/);
    const helixOrder=await beginChartsPayment({...newHelixBuyer,cycle:"monthly"});
    assert.equal(helixOrder.amountUsdCents,14900);
    assert.equal(invoiceRequests.at(-1).order_description,"HELIX Private monthly");
    process.env.VETO_CHARTS_PUBLIC_SALE_PLANS = "PLUS,RESEARCH";
    assert.deepEqual((await (await getAvailability()).json()).plans, []);
    process.env.VETO_CHARTS_PUBLIC_SALE_PLANS = "";
    process.env.VETO_CHARTS_VERIFIED_CONTROL_ORDER_ID = "";
    process.env.VETO_CHARTS_CHECKOUT_INVITES = other + ":PRO," + owner + ":HELIX";
    process.env[certDelivery] = "false";
    assert.deepEqual((await (await getAvailability()).json()).plans, []);
    assert.deepEqual((await (await getAvailability(ownerAuthorization)).json()).plans, []);
    const invited = await (await getAvailability(otherAuthorization)).json();
    assert.deepEqual(invited.plans, ["PRO"]);
    assert.equal(invited.inviteOnly, true);
    assert.equal(invited.controlCycle, "monthly");
    assert.equal(invited.policyRevision, "charts-billing-v1");
    assert.deepEqual(invited.buyerCountries, ["AM"]);
    orders.clear();
    process.env[enableControl] = "false";
    const selected = {...request,userId:other,plan:"PRO",cycle:"monthly",policyRevision:"charts-billing-v1",buyerCountry:"AM"};
    await assert.rejects(beginChartsPayment({...selected,userId:owner}), /CHARTS_BILLING_DISABLED/);
    await assert.rejects(beginChartsPayment({...selected,cycle:"annual"}), /CHARTS_BILLING_DISABLED/);
    await assert.rejects(beginChartsPayment({...selected,policyRevision:null}), /BILLING_POLICY_ACCEPTANCE_REQUIRED/);
    await assert.rejects(beginChartsPayment({...selected,buyerCountry:"US"}), /BUYER_COUNTRY_NOT_AVAILABLE/);
    const firstCustomer = await beginChartsPayment(selected);
    assert.equal(firstCustomer.amountUsdCents,4900);
    assert.equal((await beginChartsPayment(selected)).reused,true);
    process.env.VETO_CHARTS_CHECKOUT_INVITES += ",invalid";
    assert.deepEqual((await (await getAvailability(otherAuthorization)).json()).plans, []);
  }
});
