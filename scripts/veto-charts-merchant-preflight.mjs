import { chartsProviderPaymentId, isChartsPaymentState, verifyChartsProviderReceipt }
  from "../src/domain/veto-charts-payment-protocol.ts";
import { chartsApprovedSaleCountries, readPublishedChartsSeller } from "../src/lib/veto-charts-seller.server.ts";

// Check only the explicitly configured owner-control order. No invoice,
// wallet, customer identifier or provider payload is written or logged.
async function readControlReceipt(env, apiKey, secret) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const owner = env.VETO_CHARTS_CONTROL_OWNER_ID ?? "";
  const orderUuid = env.VETO_CHARTS_CONTROL_ORDER_UUID ?? "";
  const plan = env.VETO_CHARTS_CONTROL_PLAN;
  const cycle = env.VETO_CHARTS_CONTROL_CYCLE;
  if (!uuid.test(owner) || !uuid.test(orderUuid) ||
      (plan !== "PLUS" && plan !== "PRO") || (cycle !== "monthly" && cycle !== "annual")) {
    return "CONTROL_ORDER_NOT_CONFIGURED";
  }
  const orderId = "vc_" + plan.toLowerCase() + "_" + cycle + "_" + orderUuid;
  const query = new URLSearchParams({
    select: "provider_payment_id,price_usd_cents,price_currency,pay_currency,pay_amount,status",
    order_id: "eq." + orderId, user_id: "eq." + owner, plan_code: "eq." + plan,
    billing_cycle: "eq." + cycle, limit: "1",
  });
  const settings = { method: "GET", redirect: "error", signal: AbortSignal.timeout(10000) };
  const orderResponse = await fetch(env.VETO_CHARTS_SUPABASE_URL + "/rest/v1/vc_billing_orders?" + query, {
    ...settings, headers: { apikey: secret, ...(secret.startsWith("eyJ") ? { Authorization: "Bearer " + secret } : {}) },
  });
  if (!orderResponse.ok) {
    await orderResponse.body?.cancel();
    return "CONTROL_ORDER_READ_UNAVAILABLE";
  }
  const [order] = await orderResponse.json();
  if (!order) return "CONTROL_ORDER_NOT_FOUND";
  const paymentId = chartsProviderPaymentId(order.provider_payment_id);
  if (!paymentId || !isChartsPaymentState(order.status)) return "CONTROL_ORDER_NOT_BOUND";
  const paymentResponse = await fetch("https://api.nowpayments.io/v1/payment/" + paymentId, {
    ...settings, headers: { "x-api-key": apiKey, Accept: "application/json" },
  });
  if (!paymentResponse.ok) {
    await paymentResponse.body?.cancel();
    return "PROVIDER_HTTP_" + paymentResponse.status;
  }
  const result = verifyChartsProviderReceipt({
    orderId, providerPaymentId: paymentId, plan, cycle,
    priceUsdCents: order.price_usd_cents, priceCurrency: order.price_currency,
    payCurrency: order.pay_currency, payAmount: order.pay_amount, state: order.status,
  }, await paymentResponse.json());
  return result.ok ? "PROVIDER_" + result.state.toUpperCase() : "PROVIDER_RECEIPT_REJECTED";
}

// Print only readiness indicators in the production Render build log.
// The provider request is read-only and never creates an invoice.
if (process.env.RENDER_SERVICE_ID === "srv-dbqctpl6e07s73eri20g") {
  const env = process.env;
  const apiKey = env.VETO_CHARTS_NOWPAYMENTS_API_KEY ?? "";
  const report = {
    correctChartsProject: env.VETO_CHARTS_SUPABASE_URL === "https://zomtqhwbkzvgbaxfzxvs.supabase.co",
    chartsServiceCredentialPresent: (env.VETO_CHARTS_SUPABASE_SECRET_KEY || env.VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY || "").length >= 24,
    chartsMerchantKeyPresent: apiKey.length >= 12,
    chartsIpnSecretPresent: (env.VETO_CHARTS_NOWPAYMENTS_IPN_SECRET ?? "").length >= 16,
    chartsPaymentsEnabled: env.VETO_CHARTS_PAYMENTS_ENABLED === "true",
    helixPaymentApproved: env.VETO_CHARTS_HELIX_PAYMENT_RELEASE_APPROVED === "true",
    helixDeliveryCertified: env.VETO_CHARTS_HELIX_DELIVERY_CERTIFIED === "true",
    sellerDisclosureReady: readPublishedChartsSeller(env) !== null,
    approvedBuyerMarkets: chartsApprovedSaleCountries(env).length,
    merchantRead: "SKIPPED",
  };

  if (report.chartsMerchantKeyPresent) {
    try {
      const response = await fetch("https://api.nowpayments.io/v1/merchant/coins", {
        method: "GET",
        headers: { "x-api-key": apiKey, Accept: "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(6000),
      });
      report.merchantRead = response.ok ? "OK" : "HTTP_" + response.status;
      await response.body?.cancel();
    } catch {
      report.merchantRead = "UNAVAILABLE";
    }
  }

  console.log("VETO_CHARTS_MERCHANT_PREFLIGHT " + JSON.stringify(report));
  if (report.correctChartsProject && report.chartsServiceCredentialPresent && report.merchantRead === "OK") {
    const secret = env.VETO_CHARTS_SUPABASE_SECRET_KEY || env.VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY;
    const outcome = await readControlReceipt(env, apiKey, secret).catch(() => "CONTROL_RECEIPT_UNAVAILABLE");
    console.log("VETO_CHARTS_CONTROL_RECEIPT_PREFLIGHT " + outcome);
  }

  if (report.correctChartsProject && report.chartsServiceCredentialPresent) {
    const secret = env.VETO_CHARTS_SUPABASE_SECRET_KEY || env.VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY;
    const publicKey = env.VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY || env.VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY;
    const url = env.VETO_CHARTS_SUPABASE_URL + "/rest/v1/veto_chart_prospective_receipts?select=receipt_id&limit=0";
    const status = async key => {
      try {
        const response = await fetch(url, {
          headers: { apikey: key, ...(key.startsWith("eyJ") ? { Authorization: "Bearer " + key } : {}) },
          redirect: "error", signal: AbortSignal.timeout(7000),
        });
        await response.body?.cancel();
        return response.status;
      } catch { return null; }
    };
    const [service, anonymous] = await Promise.all([status(secret), status(publicKey)]);
    console.log("VETO_CHARTS_MEMORY_STORE_PREFLIGHT " + JSON.stringify({ service, anonymous }));
  }

  const venues = [
    ["Binance", "Spot", "https://api.binance.com/api/v3/time"],
    ["Binance", "USD-M", "https://fapi.binance.com/fapi/v1/time"],
    ["Bybit", "Spot", "https://api.bybit.com/v5/market/instruments-info?category=spot&symbol=BTCUSDT"],
    ["Bybit", "Linear", "https://api.bybit.com/v5/market/instruments-info?category=linear&symbol=BTCUSDT"],
    ["OKX", "Spot", "https://www.okx.com/api/v5/public/instruments?instType=SPOT&instId=BTC-USDT"],
    ["OKX", "Swap", "https://www.okx.com/api/v5/public/instruments?instType=SWAP&instId=BTC-USDT-SWAP"],
    ["Hyperliquid", "Spot", "https://api.hyperliquid.xyz/info", {type:"spotMeta"}],
    ["Hyperliquid", "Perpetual", "https://api.hyperliquid.xyz/info", {type:"meta"}],
  ];
  const results = await Promise.all(venues.map(async ([venue, market, url, query]) => {
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json", ...(query ? {"Content-Type":"application/json"} : {}) },
        ...(query ? {method:"POST", body:JSON.stringify(query)} : {}),
        redirect: "error", signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        await response.body?.cancel();
        return { venue, market, http: response.status, verified: false };
      }
      const data = await response.json();
      const verified = venue === "Binance" ? Number.isSafeInteger(data?.serverTime) :
        venue === "Bybit" ? data?.retCode === 0 && data.result?.list?.length > 0 :
        venue === "OKX" ? data?.code === "0" && data.data?.length > 0 :
        Array.isArray(data?.universe) && data.universe.length > 0;
      return { venue, market, http: response.status, verified };
    } catch { return { venue, market, http: null, verified: false }; }
  }));
  console.log("VETO_CHARTS_RENDER_PUBLIC_VENUE_PROBE " + JSON.stringify(results));

  const hour = 3_600_000;
  const klines = new URLSearchParams({symbol:"BTCUSDT", interval:"1h", limit:"3"});
  const endpoints = [
    ["Binance Spot", "https://data-api.binance.vision/api/v3/klines?" + klines],
    ["Binance USD-M", "https://fapi.binance.com/fapi/v1/klines?" + klines],
  ];
  const candles = await Promise.all(endpoints.map(async ([venue, url]) => {
    try {
      const response = await fetch(url, {
        headers:{Accept:"application/json"}, redirect:"error", signal:AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        await response.body?.cancel();
        return {venue, http:response.status, verified:false};
      }
      const rows = await response.json();
      const currentOpen = Math.floor(Date.now() / hour) * hour;
      const verified = Array.isArray(rows) && rows.length === 3 && rows.every((row, index) => {
        if (!Array.isArray(row) || row.length < 7 ||
            !Number.isSafeInteger(row[0]) || row[0] % hour !== 0 ||
            row[6] !== row[0] + hour - 1) return false;
        const [open, high, low, close, volume] = row.slice(1, 6).map(Number);
        return [open, high, low, close, volume].every(Number.isFinite) &&
          low > 0 && high >= Math.max(open, close) && low <= Math.min(open, close) &&
          volume >= 0 && (index === 0 || row[0] === rows[index - 1][0] + hour);
      }) && [currentOpen - hour, currentOpen].includes(rows.at(-1)[0]);
      return {venue, http:response.status, verified};
    } catch {
      return {venue, http:null, verified:false};
    }
  }));
  console.log("VETO_CHARTS_RENDER_PUBLIC_CANDLE_PROBE " + JSON.stringify(candles));
}
